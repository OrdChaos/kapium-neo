import { useCallback, useEffect, useRef, useState } from 'react';
import { Search, Clock, X } from 'lucide-react';
import { cn } from '@/lib/utils';

interface PagefindSearchResult {
  url: string;
  excerpt: string;
  meta: { title?: string; category?: string; [key: string]: string | undefined };
}

interface PagefindModule {
  options: (opts: Record<string, unknown>) => Promise<void>;
  init?: () => Promise<void>;
  search: (
    query: string,
    opts?: Record<string, unknown>,
  ) => Promise<{ results: Array<{ data: () => Promise<PagefindSearchResult> }> }>;
}

type IndexState = 'idle' | 'loading' | 'ready' | 'unavailable';

const ENTITY_MAP: Record<string, string> = {
  '&lt;': '<',
  '&gt;': '>',
  '&amp;': '&',
  '&quot;': '"',
  '&#39;': "'",
  '&#x27;': "'",
};

const decodeEntities = (text: string) =>
  text.replace(/&(?:lt|gt|amp|quot|#39|#x27);/g, (entity) => ENTITY_MAP[entity] ?? entity);

const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** 最长公共子串（忽略大小写）：用来把高亮范围裁剪到「关键词真正覆盖的部分」 */
function longestOverlap(source: string, query: string): string {
  const a = source.toLowerCase();
  const b = query.toLowerCase();

  let best = '';
  for (let i = 0; i < a.length; i++) {
    for (let j = 0; j < b.length; j++) {
      let k = 0;
      while (i + k < a.length && j + k < b.length && a[i + k] === b[j + k]) k++;
      if (k > best.length) best = source.slice(i, i + k);
    }
  }
  return best;
}

/**
 * Pagefind 的高亮是按「索引里的词」标记的，前缀匹配时会把整个词标亮
 * （搜 print 会把 print_tab 全标上），所以这里把每个 <mark> 裁剪到与查询字符串的交集。
 */
function trimHighlight(html: string, query: string): string {
  const normalized = query.trim();
  if (!normalized) return html;

  return html.replace(/<mark>([\s\S]*?)<\/mark>/g, (_match, inner: string) => {
    const plain = decodeEntities(inner.replace(/<[^>]+>/g, ''));
    const overlap = longestOverlap(plain, normalized);

    // 被标记的词和查询毫无交集：去掉高亮，保留文字
    if (!overlap) return escapeHtml(plain);

    const index = plain.toLowerCase().indexOf(overlap.toLowerCase());
    return (
      escapeHtml(plain.slice(0, index)) +
      '<mark>' +
      escapeHtml(plain.slice(index, index + overlap.length)) +
      '</mark>' +
      escapeHtml(plain.slice(index + overlap.length))
    );
  });
}

/** 标题里完整包含查询（或全部查询词）的结果排在前面，其余保持 Pagefind 的相关性顺序 */
function rankByTitle(hits: PagefindSearchResult[], query: string): PagefindSearchResult[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return hits;

  const words = normalized.split(/\s+/).filter(Boolean);
  const score = (hit: PagefindSearchResult) => {
    const title = (hit.meta?.title ?? '').toLowerCase();
    if (title.includes(normalized)) return 2;
    if (words.length > 1 && words.every((word) => title.includes(word))) return 1;
    return 0;
  };

  // Array.prototype.sort 是稳定排序，同分时保留 Pagefind 的原始顺序
  return [...hits].sort((a, b) => score(b) - score(a));
}

const STORAGE_KEY = 'searchHistory';
const MAX_HISTORY = 10;
const MAX_RESULTS = 12;

export default function SearchDialog() {
  const [open, setOpen] = useState(false);
  const [visible, setVisible] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchHistory, setSearchHistory] = useState<string[]>([]);
  const [pagefind, setPagefind] = useState<PagefindModule | null>(null);
  const [indexState, setIndexState] = useState<IndexState>('idle');
  const [hits, setHits] = useState<PagefindSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const loadedRef = useRef(false);
  const loadingRef = useRef(false);
  const resultsRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ startY: number; startScrollTop: number } | null>(null);
  const [thumb, setThumb] = useState({ top: 0, height: 0, visible: false });

  useEffect(() => {
    const onOpenSearch = () => setOpen(true);
    window.addEventListener('open-search', onOpenSearch);
    return () => window.removeEventListener('open-search', onOpenSearch);
  }, []);

  useEffect(() => {
    if (open) {
      const raf = requestAnimationFrame(() => {
        requestAnimationFrame(() => setVisible(true));
      });
      return () => cancelAnimationFrame(raf);
    } else {
      setVisible(false);
    }
  }, [open]);

  const closeDialog = () => {
    setVisible(false);
    setTimeout(() => setOpen(false), 300);
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeDialog();
    };

    if (open) {
      document.documentElement.style.overflow = 'hidden';
      document.addEventListener('keydown', handleKeyDown);
    } else {
      document.documentElement.style.overflow = '';
    }
    return () => {
      document.documentElement.style.overflow = '';
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  useEffect(() => {
    const history = localStorage.getItem(STORAGE_KEY);
    if (history) setSearchHistory(JSON.parse(history));
  }, []);

  // 索引第一次打开搜索框时才加载，避免每个页面都拉一遍 Pagefind
  useEffect(() => {
    if (!open || loadedRef.current || loadingRef.current) return;

    loadingRef.current = true;
    let cancelled = false;
    setIndexState('loading');

    (async () => {
      try {
        // 运行期拼接路径，避免打包器尝试解析构建产物里的 /pagefind
        const modulePath = `${'/pagefind/pagefind.js'}`;
        const mod = (await import(/* @vite-ignore */ modulePath)) as PagefindModule;

        await mod.options({ excerptLength: 30 });
        await mod.init?.();

        if (cancelled) return;

        loadedRef.current = true;
        setPagefind(mod);
        setIndexState('ready');
      } catch {
        if (cancelled) return;
        setIndexState('unavailable');
      } finally {
        if (!loadedRef.current) loadingRef.current = false;
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open]);

  // 输入防抖后查询 Pagefind
  useEffect(() => {
    const query = searchQuery.trim();

    if (!query || !pagefind) {
      setHits([]);
      setSearching(false);
      return;
    }

    let cancelled = false;
    setSearching(true);

    const timer = setTimeout(async () => {
      try {
        const { results } = await pagefind.search(query);
        const data = await Promise.all(
          results.slice(0, MAX_RESULTS).map((result) => result.data()),
        );
        if (!cancelled) setHits(rankByTitle(data, query));
      } catch {
        if (!cancelled) setHits([]);
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 120);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery, pagefind]);

  // 浮层滚动条：不占布局空间，卡片始终按容器宽度居中
  const syncThumb = useCallback(() => {
    const el = resultsRef.current;
    if (!el) return;

    const { scrollTop, scrollHeight, clientHeight } = el;
    if (scrollHeight <= clientHeight + 1) {
      setThumb((prev) => (prev.visible ? { top: 0, height: 0, visible: false } : prev));
      return;
    }

    const height = Math.max(24, (clientHeight / scrollHeight) * clientHeight);
    const maxTop = clientHeight - height;
    const top = maxTop > 0 ? (scrollTop / (scrollHeight - clientHeight)) * maxTop : 0;
    setThumb({ top, height, visible: true });
  }, []);

  useEffect(() => {
    if (!searchQuery) return;
    const el = resultsRef.current;
    if (!el) return;

    const raf = requestAnimationFrame(syncThumb);
    const observer = new ResizeObserver(syncThumb);
    observer.observe(el);

    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, [searchQuery, hits, indexState, syncThumb]);

  const onThumbPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = resultsRef.current;
    if (!el) return;

    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { startY: e.clientY, startScrollTop: el.scrollTop };
  };

  const onThumbPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = resultsRef.current;
    const drag = dragRef.current;
    if (!el || !drag) return;

    const track = el.clientHeight - thumb.height;
    const distance = el.scrollHeight - el.clientHeight;
    if (track <= 0 || distance <= 0) return;

    el.scrollTop = Math.max(
      0,
      Math.min(distance, drag.startScrollTop + ((e.clientY - drag.startY) / track) * distance),
    );
  };

  const onThumbPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    dragRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const addToHistory = (query: string) => {
    if (!query.trim()) return;
    const filtered = searchHistory.filter((h) => h !== query);
    const newHistory = [query, ...filtered].slice(0, MAX_HISTORY);
    setSearchHistory(newHistory);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(newHistory));
  };

  const clearHistory = () => {
    setSearchHistory([]);
    localStorage.removeItem(STORAGE_KEY);
  };

  const removeFromHistory = (query: string) => {
    const newHistory = searchHistory.filter((h) => h !== query);
    setSearchHistory(newHistory);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(newHistory));
  };

  const highlightText = (text: string, query: string) => {
    if (!query) return text;
    const words = query.split(/\s+/).filter(Boolean);
    if (words.length === 0) return text;
    try {
      const regex = new RegExp(`(${words.join('|')})`, 'gi');
      const parts = text.split(regex);
      return parts.map((part, i) =>
        words.some((w) => w.toLowerCase() === part.toLowerCase()) ? (
          <mark key={`${part}-${i}`}>{part}</mark>
        ) : (
          part
        ),
      );
    } catch {
      return text;
    }
  };

  const handleResultClick = () => {
    if (searchQuery.trim()) {
      addToHistory(searchQuery.trim());
    }
    closeDialog();
  };

  // Pagefind 对 zh 索引会做字符级兜底匹配：查一个不存在的西文词（如 Kotlin）会命中
  // 正文里单独的 "k"。这里对「单个纯西文词」做一次校验：标题和摘要里完全没出现就丢弃。
  const visibleHits = (() => {
    const query = searchQuery.trim();
    const isLatinWord = /^[a-z0-9][a-z0-9'._-]*$/i.test(query) && query.length >= 3;
    if (!isLatinWord) return hits;

    const needle = query.toLowerCase();
    return hits.filter((hit) => {
      const title = hit.meta?.title ?? '';
      const text = hit.excerpt.replace(/<[^>]+>/g, ' ');
      return `${title} ${text}`.toLowerCase().includes(needle);
    });
  })();

  const pending =
    searchQuery.trim() !== '' && (searching || indexState === 'loading' || indexState === 'idle');

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto overscroll-contain px-4 pt-16 pb-4 sm:pt-24 [@media(max-height:520px)]:pt-4"
      role="dialog"
      aria-modal="true"
      aria-label="搜索文章"
    >
      <div
        className={cn(
          'fixed inset-0 bg-black/40 backdrop-blur-sm transition-all duration-200',
          visible ? 'opacity-100' : 'opacity-0',
        )}
        onClick={closeDialog}
      />

      <div
        className={cn(
          'border-border bg-card relative z-[60] flex w-full max-w-3xl min-w-0 flex-col overflow-hidden rounded-xl border shadow-2xl transition-all duration-200',
          'max-h-[calc(100dvh-5rem)] sm:max-h-[calc(100dvh-7rem)]',
          visible ? 'scale-100 opacity-100' : 'scale-95 opacity-0',
        )}
      >
        <div className="border-border flex shrink-0 items-center justify-between border-b p-4 sm:p-6">
          <h2 className="text-lg font-semibold tracking-tight">搜索文章</h2>
          <button
            onClick={closeDialog}
            className="ring-offset-background rounded-sm opacity-70 transition-opacity hover:opacity-100 focus:outline-none"
            aria-label="关闭搜索"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4 sm:p-6">
          <div className="relative" role="search">
            <Search className="text-muted-foreground absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2" />
            <input
              placeholder="请输入关键词开始搜索"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="border-input ring-offset-background placeholder:text-muted-foreground focus-visible:ring-ring flex h-10 w-full rounded-md border bg-transparent px-3 py-2 pr-10 pl-10 text-sm file:border-0 file:bg-transparent file:text-sm file:font-medium focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
              autoFocus
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="text-muted-foreground hover:text-foreground absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 transition-colors"
                aria-label="清空搜索"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {!searchQuery && searchHistory.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground text-sm font-medium">搜索历史</span>
                <button
                  type="button"
                  onClick={clearHistory}
                  className="text-muted-foreground hover:text-foreground text-xs"
                >
                  清空
                </button>
              </div>
              <div className="space-y-1">
                {searchHistory.map((query, i) => (
                  <div
                    key={`${query}-${i}`}
                    className="group hover:bg-muted flex cursor-pointer items-center justify-between rounded-lg p-2"
                    onClick={() => setSearchQuery(query)}
                  >
                    <div className="flex items-center gap-2">
                      <Clock className="text-muted-foreground h-3 w-3" />
                      <span className="text-sm">{query}</span>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        removeFromHistory(query);
                      }}
                      className="hover:text-foreground opacity-0 group-hover:opacity-100"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {searchQuery && (
            <div className="relative flex max-h-[60vh] min-h-0 flex-1">
              <div
                ref={resultsRef}
                onScroll={syncThumb}
                className="scrollbar-search min-h-0 w-full space-y-2 overflow-y-auto p-1"
              >
                {indexState === 'unavailable' ? (
                  <div className="text-muted-foreground py-8 text-center">
                    搜索索引不可用，请先执行一次构建（pnpm build）
                  </div>
                ) : pending ? (
                  <div className="text-muted-foreground py-8 text-center">搜索中…</div>
                ) : visibleHits.length > 0 ? (
                  visibleHits.map((hit) => (
                    <a
                      key={hit.url}
                      href={hit.url}
                      onClick={handleResultClick}
                      className="group border-border hover:border-primary/50 hover:bg-muted/50 block rounded-lg border p-4 transition-colors"
                    >
                      <div className="mb-2 flex items-center gap-2">
                        <h3 className="search-highlight group-hover:text-primary font-semibold break-words transition-colors">
                          {highlightText(hit.meta?.title || hit.url, searchQuery)}
                        </h3>
                      </div>
                      <p
                        className="search-highlight text-muted-foreground line-clamp-2 text-sm break-words"
                        dangerouslySetInnerHTML={{
                          __html: trimHighlight(hit.excerpt, searchQuery),
                        }}
                      />
                    </a>
                  ))
                ) : (
                  <div className="text-muted-foreground py-8 text-center">未找到相关文章</div>
                )}
              </div>

              {thumb.visible && (
                <div
                  aria-hidden="true"
                  className="bg-muted-foreground/40 hover:bg-muted-foreground/60 active:bg-primary/70 absolute top-0 -right-3 w-2 cursor-grab touch-none rounded-full transition-colors active:cursor-grabbing"
                  style={{ height: `${thumb.height}px`, transform: `translateY(${thumb.top}px)` }}
                  onPointerDown={onThumbPointerDown}
                  onPointerMove={onThumbPointerMove}
                  onPointerUp={onThumbPointerUp}
                  onPointerCancel={onThumbPointerUp}
                />
              )}
            </div>
          )}

          {!searchQuery && searchHistory.length === 0 && (
            <div className="text-muted-foreground py-8 text-center">请输入关键词开始搜索</div>
          )}
        </div>
      </div>
    </div>
  );
}
