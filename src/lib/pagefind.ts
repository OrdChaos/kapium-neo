/**
 * Pagefind 相关的纯逻辑：类型、动态加载、高亮裁剪、结果重排。
 * 与 UI 解耦，方便单独测试或替换搜索后端。
 */

export interface PagefindSearchResult {
  url: string;
  excerpt: string;
  meta: { title?: string; category?: string; [key: string]: string | undefined };
}

export interface PagefindModule {
  options: (opts: Record<string, unknown>) => Promise<void>;
  init?: () => Promise<void>;
  search: (
    query: string,
    opts?: Record<string, unknown>,
  ) => Promise<{ results: Array<{ data: () => Promise<PagefindSearchResult> }> }>;
}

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
export function trimHighlight(html: string, query: string): string {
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
export function rankByTitle(hits: PagefindSearchResult[], query: string): PagefindSearchResult[] {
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

/** 加载构建产物里的 Pagefind 模块并完成初始化（只在第一次打开搜索框时调用） */
export async function loadPagefind(): Promise<PagefindModule> {
  // 运行期拼接路径，避免打包器尝试解析构建产物里的 /pagefind
  const modulePath = `${'/pagefind/pagefind.js'}`;
  const mod = (await import(/* @vite-ignore */ modulePath)) as PagefindModule;

  await mod.options({ excerptLength: 30 });
  await mod.init?.();

  return mod;
}
