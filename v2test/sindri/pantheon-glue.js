/* 판테온 디자인 킷 v2.1 잇기 — 이그드라실·궁니르·신드리 (2026-12-07 AX팀)
   앱 코드(app.js 등)는 건드리지 않고, 같은 Supabase 로그인을 따로 읽어
   ① 이름 동그라미 글자 ② 로그아웃(PantheonTop.onLogout) ③ 색 머리 숫자 3개 를 붙인다.
   쓰는 법: <script type="module" src="pantheon-glue.js" data-app="ygg|gungnir|sindri" data-sb="<주소>" data-key="<공개 키>" data-kit="./pantheon-kit/"></script>
   공개 키(publishable)만 받는다. 숫자는 모두 「내」 기준이고, 읽지 못하면 「–」로 둔다. */
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';

const tag = document.querySelector('script[src*="pantheon-glue.js"]');
const APP = tag.dataset.app, KIT = tag.dataset.kit || './pantheon-kit/';
const SB = createClient(tag.dataset.sb, tag.dataset.key);
const DASH = '–';

const kstMonthStart = () => { const k = new Date(Date.now() + 9 * 3600e3); return new Date(Date.UTC(k.getUTCFullYear(), k.getUTCMonth(), 1) - 9 * 3600e3).toISOString(); };
const kstWeekStart = () => { const k = new Date(Date.now() + 9 * 3600e3); const d = (k.getUTCDay() + 6) % 7; return new Date(Date.UTC(k.getUTCFullYear(), k.getUTCMonth(), k.getUTCDate() - d) - 9 * 3600e3).toISOString(); };
const cnt = r => (r && !r.error && typeof r.count === 'number') ? r.count : DASH;
const head = (t) => SB.from(t).select('*', {count: 'exact', head: true});
const money = v => v == null ? DASH : '$' + (Math.round(v * 10) / 10).toLocaleString('en-US');

// 앱마다 머리 숫자 3개 (이름표는 킷 시안과 같게)
const NUMS = {
  ygg: async (uid) => {
    const [a, b, c] = await Promise.all([
      head('pt_card').eq('received_by', uid).in('review_status', ['pending', 'needs_check']),
      head('pt_entity').gte('created_at', kstWeekStart()),
      head('pt_entity')]);
    return [[cnt(a), '검토할 명함'], [cnt(b), '이번 주 새 거래처'], [cnt(c), '전체 거래처']];
  },
  gungnir: async (uid) => {
    const [a, b, c] = await Promise.all([
      head('pt_proposal').eq('created_by', uid).in('status', ['waiting', 'working']),
      head('pt_proposal').eq('created_by', uid).eq('status', 'failed'),
      head('pt_proposal').eq('created_by', uid).gte('created_at', kstMonthStart())]);
    return [[cnt(a), '진행 중'], [cnt(b), '다시 볼 것'], [cnt(c), '이번 달 새 제안서']];
  },
  sindri: async (uid) => {
    const [g, l] = await Promise.all([
      SB.from('pt_hf_gen').select('usd,est_usd,status').eq('uid', uid).gte('at', kstMonthStart()).limit(2000),
      SB.from('pt_hf_limit').select('monthly_usd').eq('uid', uid).maybeSingle()]);
    if (g.error) return [[DASH, '남은 한도'], [DASH, '이번 달 사용'], [DASH, '이번 달 만든 것']];
    const rows = g.data || [];
    const spent = rows.reduce((a, x) => a + (x.status === 'completed' ? Number(x.usd) : ['queued', 'in_progress'].includes(x.status) ? Number(x.est_usd) : 0), 0);
    const lim = l && !l.error && l.data ? Number(l.data.monthly_usd) : null;
    const made = rows.filter(x => x.status === 'completed').length;
    return [[lim == null ? DASH : money(Math.max(0, lim - spent)), '남은 한도'], [money(spent), '이번 달 사용'], [made, '이번 달 만든 것']];
  },
};

const initials = n => { n = (n || '').trim(); return /^[가-힣]{3}$/.test(n) ? n.slice(1) : (n.slice(0, 2) || '나'); };

async function mount(session) {
  const ph = document.getElementById('pantheon-top');
  if (!ph || window.PantheonTop) return;
  const uid = session.user.id;
  let name = '';
  try { const r = await SB.from('hd_member').select('name').eq('id', uid).maybeSingle(); name = (r.data && r.data.name) || ''; } catch (e) {}
  ph.setAttribute('data-initials', initials(name || (session.user.email || '').split('@')[0]));
  await new Promise((ok, no) => { const s = document.createElement('script'); s.src = KIT + 'pantheon-top.js?v=2.1'; s.onload = ok; s.onerror = no; document.body.appendChild(s); });
  // 로그아웃 — 이 브라우저의 로그인만 지우고(scope local, 앱과 같은 방식) 첫 화면으로 다시 연다 → 앱이 로그인 화면을 띄움
  PantheonTop.onLogout = async () => { const { error } = await SB.auth.signOut({scope: 'local'}); if (error) throw error; location.replace(location.origin + location.pathname); };
  try { if (NUMS[APP]) PantheonTop.setNums(await NUMS[APP](uid)); } catch (e) { console.warn('판테온 머리 숫자를 읽지 못함', e); }
}

// 좁은 화면(1100px 이하)에서 왼쪽 메뉴는 가로로 미는 줄이 된다 — 지금 화면 항목이 줄 밖에 있으면 줄만 옆으로 밀어 보이게(페이지는 안 움직임)
// 옆으로 밀리는 줄에서 왼쪽·오른쪽에 가려진 항목이 있는지 — 'l' · 'r' · 'lr' · '0' (CSS 가 그쪽 끝을 흐리게)
function ptMoreSide(el) {
  if (innerWidth > 1100) return '0';
  const l = el.scrollLeft > 2, r = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
  return (l ? 'l' : '') + (r ? 'r' : '') || '0';
}
function keepActiveInView(bar) {
  if (!bar) return;
  const f = () => {
    if (innerWidth > 1100) return;
    const a = bar.querySelector('[aria-current="page"],[aria-current="true"],[aria-pressed="true"],.nav-item.active');
    if (!a) return;
    const br = bar.getBoundingClientRect(), ar = a.getBoundingClientRect();
    if (ar.left < br.left || ar.right > br.right) bar.scrollLeft += ar.left - br.left - (bar.clientWidth - ar.width) / 2;
  };
  // 오른쪽에 더 있는지 표시(CSS 가 끝을 흐리게) — 끝까지 밀면 지움
  const more = () => bar.setAttribute('data-more', ptMoreSide(bar));
  new MutationObserver(() => { f(); more(); }).observe(bar, {subtree: true, childList: true, attributes: true, attributeFilter: ['aria-current', 'aria-pressed', 'class']});
  bar.addEventListener('scroll', more, {passive: true}); addEventListener('resize', more);
  f(); more();
}
keepActiveInView(document.querySelector('.pt-v2 > .pt-sidebar'));

// 화면 안 옆으로 밀리는 탭 줄(.tabs)도 오른쪽에 더 있으면 끝을 흐리게 — 화면이 바뀔 때마다 다시 본다
const markScrollers = () => document.querySelectorAll('.pt-v2 .page .tabs').forEach(el => {
  const upd = () => el.setAttribute('data-more', ptMoreSide(el));
  if (!el.dataset.ptScroll) { el.dataset.ptScroll = '1'; el.addEventListener('scroll', upd, {passive: true}); }
  upd();
});
let msT; const page = document.querySelector('.pt-v2 .page, .pt-v2 > main');
if (page) new MutationObserver(() => { clearTimeout(msT); msT = setTimeout(markScrollers, 150); }).observe(page, {childList: true, subtree: true});
addEventListener('resize', markScrollers); markScrollers();

// 로그인돼 있으면 바로, 아니면 앱이 로그인할 때까지 기다린다(앱은 따로 만든 연결이라 2초마다 저장된 로그인을 다시 본다)
(async function wait() {
  const { data } = await SB.auth.getSession();
  if (data && data.session) return mount(data.session);
  setTimeout(wait, 2000);
})();
