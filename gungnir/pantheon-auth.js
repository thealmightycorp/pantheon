// 판테온 공용 로그인 (12-13 · 로그인 통일 — plan/로그인통일_계획_1207.md)
// 모든 판테온 시스템이 같은 Supabase 로그인을 「쿠키 하나」로 같이 쓴다.
// - *.pantheon.thealmighty.co.kr 에서는 쿠키 범위를 pantheon.thealmighty.co.kr 로 → 한 번 로그인하면 모든 시스템, 로그아웃도 한 번
// - 그 밖 주소(github.io·vercel.app·localhost)에서는 그 주소에만 저장(지금과 같은 범위). 예전 브라우저 저장(localStorage) 로그인은 처음 한 번 쿠키로 옮김
// - 쿠키 이름·형식(sb-<ref>-auth-token, "base64-" + 나눠 담기 .0 .1)은 @supabase/ssr 과 같아서 노른·판테온 홈·게피온(Next.js)과 그대로 이어짐
// - 로그인 방식(implicit)은 지금 그대로 — @supabase/ssr 브라우저 클라이언트는 PKCE 로 고정돼 지도 바로가기·비밀번호 재설정 링크가 깨져서 쓰지 않음
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';

export const PANTHEON_ROOT = 'pantheon.thealmighty.co.kr';
export const SB_URL = 'https://dwoiobqucmikbtikfjwk.supabase.co';
export const SB_KEY = 'sb_publishable_K6BW26u2jRkTBDwuMqaaFA_3HkfnOc9';
const CHUNK = 3180;            // @supabase/ssr MAX_CHUNK_SIZE
const MAX_AGE = 400 * 86400;   // @supabase/ssr 기본과 같음

export function cookieDomain(host = location.hostname) {
  return host === PANTHEON_ROOT || host.endsWith('.' + PANTHEON_ROOT) ? PANTHEON_ROOT : undefined;
}

const b64e = s => { const b = new TextEncoder().encode(s); let t = ''; for (const x of b) t += String.fromCharCode(x); return btoa(t).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const b64d = s => { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; const t = atob(s); return new TextDecoder().decode(Uint8Array.from(t, c => c.charCodeAt(0))); };

function jar() {
  const m = {};
  for (const p of document.cookie.split(';')) { const i = p.indexOf('='); if (i < 1) continue; try { m[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim()); } catch { m[p.slice(0, i).trim()] = p.slice(i + 1).trim(); } }
  return m;
}
function put(name, value, maxAge) {
  const d = cookieDomain();
  document.cookie = `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAge}; SameSite=Lax` + (location.protocol === 'https:' ? '; Secure' : '') + (d ? `; Domain=${d}` : '');
}
function names(m, key) { return Object.keys(m).filter(n => n === key || (n.startsWith(key + '.') && /^\d+$/.test(n.slice(key.length + 1)))); }

export const cookieStorage = {
  getItem(key) {
    const m = jar();
    let v = m[key];
    if (v == null) { const parts = []; for (let i = 0; m[`${key}.${i}`] != null; i++) parts.push(m[`${key}.${i}`]); if (parts.length) v = parts.join(''); }
    if (v == null) return null;
    if (v.startsWith('base64-')) { try { return b64d(v.slice(7)); } catch { return null; } }
    return v;
  },
  setItem(key, value) {
    const enc = 'base64-' + b64e(value);
    const chunks = []; let rest = enc;
    while (rest.length) { let n = Math.min(CHUNK, rest.length); while (encodeURIComponent(rest.slice(0, n)).length > CHUNK) n--; chunks.push(rest.slice(0, n)); rest = rest.slice(n); }
    const want = chunks.length === 1 ? [key] : chunks.map((_, i) => `${key}.${i}`);
    for (const n of names(jar(), key)) if (!want.includes(n)) put(n, '', 0);
    want.forEach((n, i) => put(n, chunks[i], MAX_AGE));
  },
  removeItem(key) { for (const n of names(jar(), key)) put(n, '', 0); },
};

const KEY = 'sb-dwoiobqucmikbtikfjwk-auth-token';
function migrateOld() {
  try {
    if (cookieStorage.getItem(KEY)) return;
    const old = localStorage.getItem(KEY);
    if (old) { cookieStorage.setItem(KEY, old); localStorage.removeItem(KEY); }
  } catch {}
}

let cached = null;
export function pantheonClient(url = SB_URL, key = SB_KEY) {
  if (cached) return cached;
  migrateOld();
  cached = createClient(url, key, { auth: { storage: cookieStorage, storageKey: KEY, flowType: 'implicit', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  return cached;
}

// 로그아웃: 이 브라우저의 판테온 로그인 쿠키를 지움(scope local — 다른 기기·Claude 커넥터 로그인은 그대로)
export async function pantheonSignOut(sb) {
  await sb.auth.signOut({ scope: 'local' });
  cookieStorage.removeItem(KEY);
}

// 다른 시스템에서 로그아웃하면 이 화면으로 돌아올 때 알아챔
export function watchSharedLogout(onOut) {
  if (!cookieDomain()) return;
  const check = () => { if (document.visibilityState === 'visible' && !cookieStorage.getItem(KEY)) onOut(); };
  document.addEventListener('visibilitychange', check);
  window.addEventListener('focus', check);
}
