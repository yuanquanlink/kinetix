/**
 * 密码哈希与会话令牌的纯函数部分。
 * 只依赖 WebCrypto，服务端路由与 db 初始化共用；不要在这里引入 next/headers。
 */

const encoder = new TextEncoder();

export type PasswordHash = { salt: string; hash: string };

export async function hashPassword(password: string, salt?: string): Promise<PasswordHash> {
  const saltValue = salt ?? crypto.randomUUID().replace(/-/g, "");
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, [
    "deriveBits",
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: encoder.encode(saltValue), iterations: 100_000, hash: "SHA-256" },
    key,
    256,
  );
  const hash = [...new Uint8Array(bits)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return { salt: saltValue, hash };
}

/** 服务端存储格式是 `salt$hash`，与 db/index.ts 的默认管理员种子一致。 */
export async function encodePassword(password: string) {
  const { salt, hash } = await hashPassword(password);
  return `${salt}$${hash}`;
}

export async function verifyPassword(password: string, stored: string) {
  const [salt, expected] = stored.split("$");
  if (!salt || !expected) return false;
  const { hash } = await hashPassword(password, salt);
  if (hash.length !== expected.length) return false;
  let mismatch = 0;
  for (let index = 0; index < hash.length; index += 1) {
    mismatch |= hash.charCodeAt(index) ^ expected.charCodeAt(index);
  }
  return mismatch === 0;
}

export function newSessionToken() {
  return `${crypto.randomUUID()}${crypto.randomUUID()}`.replace(/-/g, "");
}

const USERNAME_PATTERN = /^[a-zA-Z0-9_\u4e00-\u9fa5]{2,24}$/;

export function validateUsername(username: string) {
  if (!USERNAME_PATTERN.test(username)) {
    return "用户名需要 2–24 位，可以是中文、字母、数字或下划线。";
  }
  return null;
}

export function validatePassword(password: string) {
  if (password.length < 6 || password.length > 72) {
    return "密码至少 6 位，最多 72 位。";
  }
  return null;
}
