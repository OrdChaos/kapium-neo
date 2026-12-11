/**
 * 在 CI/本地创建 rform 评论表单。
 *
 * 需要环境变量：
 * - RFORM_BASE_URL（默认 https://statistics.ordchaos.com）
 * - RFORM_GROUP_SLUG（默认 blog-comments）
 * - 以下二选一：
 *   1. RFORM_ADMIN_COOKIE + RFORM_ADMIN_CSRF：已有后台会话
 *   2. RFORM_ADMIN_EMAIL + RFORM_ADMIN_PASSWORD：自动登录（若后台开启了 Cap，登录会失败，请用方案 1）
 *
 * 可用 RFORM_DRY_RUN=1 只打印计划，不调用创建接口。
 */
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

const POSTS_DIR = new URL('../src/posts/', import.meta.url);
const SITE_TITLE = '谐元场域';

interface FormInput {
  id: string;
  name: string;
}

interface RformGroup {
  id: string;
  slug: string;
  name: string;
}

const baseUrl = (process.env.RFORM_BASE_URL || 'https://statistics.ordchaos.com').replace(
  /\/+$/,
  '',
);
const groupSlug = process.env.RFORM_GROUP_SLUG || 'blog-comments';
const dryRun = process.env.RFORM_DRY_RUN === '1';
const origin = new URL(baseUrl).origin;

const crc32Table = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[i] = c;
  }
  return table;
})();

function crc32(value: string): string {
  let crc = 0xffffffff;
  for (let i = 0; i < value.length; i++) {
    crc = crc32Table[(crc ^ value.charCodeAt(i)) & 0xff] ^ (crc >>> 8);
  }
  return ((crc ^ 0xffffffff) >>> 0).toString(16).padStart(8, '0');
}

function frontmatter(content: string): string | null {
  return content.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? null;
}

function unquote(value: string): string {
  return value.trim().replace(/^(['"])(.*)\1$/, '$2');
}

async function discoverForms(): Promise<FormInput[]> {
  const files = (await readdir(POSTS_DIR)).filter((file) => file.endsWith('.md'));
  const forms: FormInput[] = [];

  for (const file of files) {
    const content = await readFile(join(POSTS_DIR.pathname, file), 'utf8');
    const fm = frontmatter(content);
    if (!fm) continue;

    const title = fm.match(/^title:\s*(.+)$/m)?.[1];
    const abbrlinkRaw = fm.match(/^abbrlink:\s*(.+)$/m)?.[1];
    const date = fm.match(/^date:\s*(.+)$/m)?.[1];
    if (!title) continue;

    const abbrlink = abbrlinkRaw ? unquote(abbrlinkRaw) : date ? crc32(unquote(date)) : '';
    if (!abbrlink) {
      console.warn(`skip ${file}: no abbrlink/date`);
      continue;
    }

    forms.push({
      id: `posts:${abbrlink}`,
      name: `${unquote(title)} - ${SITE_TITLE}`,
    });
  }

  // 友链页也挂了评论区。
  forms.push({ id: 'links', name: `友链 - ${SITE_TITLE}` });

  return forms;
}

function headers(extra: Record<string, string> = {}): Record<string, string> {
  return {
    Origin: origin,
    Referer: `${origin}/`,
    ...extra,
  };
}

function parseSetCookie(response: Response): string {
  const cookies = response.headers.getSetCookie?.() ?? [];
  return cookies.map((cookie) => cookie.split(';', 1)[0]).join('; ');
}

async function login(): Promise<{ cookie: string; csrf: string }> {
  const cookie = process.env.RFORM_ADMIN_COOKIE?.trim();
  const csrf = process.env.RFORM_ADMIN_CSRF?.trim();
  if (cookie && csrf) return { cookie, csrf };

  const email = process.env.RFORM_ADMIN_EMAIL?.trim();
  const password = process.env.RFORM_ADMIN_PASSWORD;
  if (!email || !password) {
    throw new Error(
      '缺少管理员凭证：设置 RFORM_ADMIN_COOKIE + RFORM_ADMIN_CSRF，或 RFORM_ADMIN_EMAIL + RFORM_ADMIN_PASSWORD',
    );
  }

  const res = await fetch(`${baseUrl}/api/admin/login`, {
    method: 'POST',
    headers: headers({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ email, password }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    csrf?: string;
    error?: string;
    code?: string;
  };

  if (!res.ok || !data.ok || !data.csrf) {
    throw new Error(
      `管理员登录失败：${data.error || data.code || res.status}。若后台开启了 Cap，请改用 RFORM_ADMIN_COOKIE + RFORM_ADMIN_CSRF。`,
    );
  }

  const sessionCookie = parseSetCookie(res);
  if (!sessionCookie) throw new Error('管理员登录成功但未返回会话 Cookie');
  return { cookie: sessionCookie, csrf: data.csrf };
}

async function findGroup(auth: { cookie: string; csrf: string }): Promise<RformGroup> {
  const res = await fetch(`${baseUrl}/api/admin/form-groups`, {
    headers: headers({ Cookie: auth.cookie }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    groups?: RformGroup[];
    error?: string;
  };
  if (!res.ok || !data.ok) throw new Error(`读取表单组失败：${data.error || res.status}`);

  const group = data.groups?.find((item) => item.slug === groupSlug);
  if (!group) throw new Error(`找不到表单组：${groupSlug}`);
  return group;
}

async function createBatch(
  groupId: string,
  forms: FormInput[],
  auth: { cookie: string; csrf: string },
): Promise<void> {
  const res = await fetch(
    `${baseUrl}/api/admin/form-groups/${encodeURIComponent(groupId)}/forms/batch`,
    {
      method: 'POST',
      headers: headers({
        Cookie: auth.cookie,
        'X-CSRF-Token': auth.csrf,
        'Content-Type': 'application/json',
      }),
      body: JSON.stringify({ forms }),
    },
  );
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    created?: unknown[];
    existing?: unknown[];
    errors?: { form_key?: string; error?: string }[];
    error?: string;
  };

  if (!res.ok || !data.ok) throw new Error(`批量创建失败：${data.error || res.status}`);
  if (data.errors?.length) {
    throw new Error(
      `批量创建存在错误：${data.errors
        .map((item) => `${item.form_key || '?'}:${item.error || 'unknown'}`)
        .join('; ')}`,
    );
  }
  console.log(
    `batch ok: created=${data.created?.length ?? 0} existing=${data.existing?.length ?? 0}`,
  );
}

async function main(): Promise<void> {
  const forms = await discoverForms();
  console.log(`discovered ${forms.length} forms in group ${groupSlug}`);

  if (dryRun) {
    console.log(JSON.stringify(forms.slice(0, 5), null, 2));
    console.log('dry run: no requests sent');
    return;
  }

  const hasSession = Boolean(process.env.RFORM_ADMIN_COOKIE && process.env.RFORM_ADMIN_CSRF);
  const hasPassword = Boolean(process.env.RFORM_ADMIN_EMAIL && process.env.RFORM_ADMIN_PASSWORD);
  if (!hasSession && !hasPassword) {
    console.warn(
      'skip: 未配置 rform 管理员凭证（RFORM_ADMIN_COOKIE + RFORM_ADMIN_CSRF 或 RFORM_ADMIN_EMAIL + RFORM_ADMIN_PASSWORD）',
    );
    return;
  }

  const auth = await login();
  const group = await findGroup(auth);

  for (let i = 0; i < forms.length; i += 100) {
    const batch = forms.slice(i, i + 100);
    console.log(`creating forms ${i + 1}-${i + batch.length}`);
    await createBatch(group.id, batch, auth);
  }

  console.log('rform form sync complete');
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
