import type { Root, Element } from 'hast';
import { visit } from 'unist-util-visit';

/**
 * Pagefind 索引的是渲染后的 HTML，KaTeX 会同时输出两份内容：
 *  - `.katex-mathml` 里 `<annotation encoding="application/x-tex">` 的 TeX 源码
 *  - `.katex-html` 里的可见字形（虽然 aria-hidden，但索引器不看 aria）
 * 两者都会混进索引，导致搜「frac」「sum」之类的噪音。
 *
 * 这里给公式节点打上 data-pagefind-ignore，让公式不参与检索；
 * 公式前后的正文文字不受影响。
 */
export function rehypePagefindIgnoreMath() {
  return (tree: Root) => {
    visit(tree, 'element', (node: Element) => {
      const className = node.properties?.className;
      if (!Array.isArray(className)) return;

      const isMath = className.includes('katex') || className.includes('katex-display');
      if (!isMath) return;

      node.properties = {
        ...node.properties,
        'data-pagefind-ignore': '',
      };
    });
  };
}
