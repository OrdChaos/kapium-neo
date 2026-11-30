/**
 * 主题（浅色/深色）相关的客户端逻辑。
 *
 * 首屏的"上色"动作必须在 CSS 之前同步执行，因此仍由 BaseLayout 里的内联脚本完成；
 * 这里负责交互、跟随系统主题、以及 ClientRouter 换页时把主题带过去。
 */

export type ThemeMode = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'theme';

export function getStoredTheme(): ThemeMode | null {
  const stored = localStorage.getItem(THEME_STORAGE_KEY);
  return stored === 'light' || stored === 'dark' ? stored : null;
}

export function isDarkTheme(): boolean {
  return document.documentElement.classList.contains('dark');
}

/** 只改变 DOM 上的主题，不写入 localStorage */
function applyTheme(dark: boolean) {
  const root = document.documentElement;

  const commit = () => {
    root.classList.toggle('dark', dark);
  };

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // 用 View Transition 对整页做一次交叉淡入。
  // 若逐元素加 transition，color 作为继承属性会让父子同时过渡、互相"接力"，
  // 不同文字/图标收尾时间不一致，看起来就是切换完成后又闪一下。
  if (reduceMotion || typeof document.startViewTransition !== 'function') {
    commit();
    return;
  }

  // 过渡交给 View Transition；期间关掉元素自身的 transition，避免二次收尾。
  root.classList.add('theme-switching');
  document
    .startViewTransition(commit)
    .finished.finally(() => root.classList.remove('theme-switching'));
}

/** 切换主题并记住用户选择 */
export function setTheme(mode: ThemeMode) {
  applyTheme(mode === 'dark');
  localStorage.setItem(THEME_STORAGE_KEY, mode);
}

/** 在浅色/深色之间切换，返回切换后的模式 */
export function toggleTheme(): ThemeMode {
  const next: ThemeMode = isDarkTheme() ? 'light' : 'dark';
  setTheme(next);
  return next;
}

interface SwapEvent extends Event {
  newDocument: Document;
}

/**
 * ClientRouter 换页时，新文档是服务端渲染的（不知道用户主题），
 * 需要在 swap 前把 dark 类补上，否则会闪一下浅色。
 */
function syncThemeBeforeSwap(event: Event) {
  const swap = event as SwapEvent;
  if (isDarkTheme()) {
    swap.newDocument?.documentElement.classList.add('dark');
  }
}

function watchSystemTheme() {
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (event) => {
    if (getStoredTheme()) return;
    applyTheme(event.matches);
  });
}

let initialized = false;

/** 只在布局里调用一次；重复调用不会重复绑定事件 */
export function initTheme() {
  if (initialized) return;
  initialized = true;

  watchSystemTheme();
  document.addEventListener('astro:before-swap', syncThemeBeforeSwap);
}
