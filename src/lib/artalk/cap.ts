/**
 * Cap 验证码（前端自渲染）加载器
 *
 * Artalk 的默认方案是把验证码渲染在它自己的 iframe 页面里，跨域导致无法定制主题。
 * 这里改为直接加载 Cap 的 Web Component，把 token 交给 Artalk 的 /captcha/verify。
 */

interface CapWindow extends Window {
  CAP_CUSTOM_WASM_URL?: string;
  CAP_CUSTOM_HASHWX_URL?: string;
}

let loading: Promise<void> | null = null;

/** 是否已经配置了 Cap（endpoint + keyId 都非空） */
export function isCapConfigured(cap: { endpoint: string; keyId: string }): boolean {
  return Boolean(cap.endpoint.trim() && cap.keyId.trim());
}

/** 加载 Cap widget 脚本（幂等）；wasm 指向 Cap 服务端，避免默认走 jsDelivr */
export function loadCapWidget(endpoint: string): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.customElements?.get('cap-widget')) return Promise.resolve();

  const base = endpoint.replace(/\/+$/, '');
  if (!base) return Promise.reject(new Error('Cap endpoint 未配置'));

  if (loading) return loading;

  const win = window as CapWindow;
  win.CAP_CUSTOM_WASM_URL = `${base}/assets/cap_wasm_bg.wasm`;
  win.CAP_CUSTOM_HASHWX_URL = `${base}/assets/hashwx.wasm`;

  loading = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = `${base}/assets/widget.js`;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      loading = null;
      reject(new Error('Cap widget 加载失败'));
    };
    document.head.appendChild(script);
  });

  return loading;
}
