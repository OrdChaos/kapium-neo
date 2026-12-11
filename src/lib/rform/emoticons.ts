/**
 * rform 表情的“渲染阶段翻译”。
 *
 * rform 的 HTML 净化不接受评论里的 <img>/atk-emoticon，因此提交时只保存
 * `:[key]` 标记；拉取评论后再在这里转成图片 HTML，交给前端渲染器净化/显示。
 *
 * 注意：
 * - 提交前不要调用本模块；
 * - 本模块生成 <img> 后，现有前端净化器允许 atk-emoticon，因此仍可复用
 *   `img[atk-emoticon]` 的样式。
 */
import { commentUiConfig } from '@/config/rform';

interface RawEmoticonItem {
  text?: string;
  key?: string;
  icon?: string;
  val?: string;
}

interface RawEmoticonGroup {
  name?: string;
  type?: string;
  container?: RawEmoticonItem[];
  items?: RawEmoticonItem[];
}

export interface RformEmoticonItem {
  key: string;
  value: string;
}

export interface RformEmoticonGroup {
  name: string;
  type: string;
  items: RformEmoticonItem[];
}

export type RformEmoticonMap = ReadonlyMap<string, string>;

const groupCache = new Map<string, Promise<RformEmoticonGroup[]>>();
const mapCache = new Map<string, Promise<RformEmoticonMap>>();

function parseIconSrc(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;

  const trimmed = value.trim();
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('/')) return trimmed;

  const match = trimmed.match(/<img[^>]+src=['"]([^'"]+)['"]/i);
  return match?.[1] ?? null;
}

/** 兼容 owo.json 的数组/对象两种分组形式 */
export function normalizeEmoticonData(data: unknown): RformEmoticonGroup[] {
  const groups: RawEmoticonGroup[] = Array.isArray(data)
    ? (data as RawEmoticonGroup[])
    : data && typeof data === 'object'
      ? Object.entries(data as Record<string, RawEmoticonGroup>).map(([name, group]) => ({
          ...group,
          name: group?.name ?? name,
        }))
      : [];

  return groups
    .map((group, index) => {
      const items = (group.container ?? group.items ?? [])
        .map((item) => {
          const key = String(item.text ?? item.key ?? '').trim();
          const src = parseIconSrc(item.icon ?? item.val);
          return key && src ? { key, value: src } : null;
        })
        .filter((item): item is RformEmoticonItem => item !== null);

      return {
        name: String(group.name ?? `group-${index + 1}`),
        type: String(group.type ?? 'image'),
        items,
      };
    })
    .filter((group) => group.items.length > 0);
}

export function buildEmoticonMap(groups: RformEmoticonGroup[]): RformEmoticonMap {
  const map = new Map<string, string>();
  for (const group of groups) {
    for (const item of group.items) {
      map.set(item.key, item.value);
    }
  }
  return map;
}

export function loadRformEmoticonGroups(
  url = commentUiConfig.emoticons,
  fetcher: typeof fetch = fetch,
): Promise<RformEmoticonGroup[]> {
  const cached = groupCache.get(url);
  if (cached) return cached;

  const promise = fetcher(url)
    .then((res) => {
      if (!res.ok) throw new Error(`加载表情数据失败: HTTP ${res.status}`);
      return res.json();
    })
    .then((data) => normalizeEmoticonData(data));

  groupCache.set(url, promise);
  promise.catch(() => groupCache.delete(url));
  return promise;
}

export function loadRformEmoticonMap(
  url = commentUiConfig.emoticons,
  fetcher: typeof fetch = fetch,
): Promise<RformEmoticonMap> {
  const cached = mapCache.get(url);
  if (cached) return cached;

  const promise = loadRformEmoticonGroups(url, fetcher).then(buildEmoticonMap);
  mapCache.set(url, promise);
  promise.catch(() => mapCache.delete(url));
  return promise;
}

function escapeAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * 把评论 HTML 中的 `:[key]` 标记替换成图片。
 *
 * 生成的 <img> 会被前端净化器再次检查；未知 key 原样保留为文本。
 */
export function renderRformEmoticons(content: string, map: RformEmoticonMap): string {
  return content.replace(/:\[([^\]\n]+)\]/g, (match, rawKey: string) => {
    const key = rawKey.trim();
    const src = map.get(key);
    if (!src) return match;

    return `<img atk-emoticon="${escapeAttr(key)}" src="${escapeAttr(src)}" alt="${escapeAttr(match)}" loading="lazy">`;
  });
}

/** 拉取表情表并翻译；适合渲染一条评论前调用（map 本身有缓存） */
export async function renderRformContent(
  content: string,
  url = commentUiConfig.emoticons,
  fetcher: typeof fetch = fetch,
): Promise<string> {
  const map = await loadRformEmoticonMap(url, fetcher);
  return renderRformEmoticons(content, map);
}

/** 测试或切换表情源时清缓存 */
export function clearEmoticonCache(): void {
  groupCache.clear();
  mapCache.clear();
}
