(() => {
'use strict';

/* ================= 설정 ================= */
const CID = ((window.PLANNER_CONFIG || {}).googleClientId || '').trim();
const SCOPES = 'https://www.googleapis.com/auth/calendar.readonly https://www.googleapis.com/auth/calendar.events';
const API = 'https://www.googleapis.com/calendar/v3';
const TZ = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Seoul';
const LK = 'planner-data-v1';
const PAL = ['#111111','#e5484d','#ff8a1f','#f5b400','#9fbf2a','#12a37f','#18a0b5','#3ba0e6','#2f6bff','#7b2ab5','#e8338c','#ef8fb0','#8b6b4a','#85857f'];
const WD = ['일','월','화','수','목','금','토'];
const BY = ['SU','MO','TU','WE','TH','FR','SA'];
const SV = {
  check:'<svg viewBox="0 0 24 24" fill="none" stroke="var(--bg)" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  done:'<svg viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" stroke="rgb(0 0 0 / .28)" stroke-width="5"/><path d="M5 12.5l4.5 4.5L19 7.5" stroke="#fff" stroke-width="3"/></svg>',
  plus:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  rep:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 2l3 3-3 3"/><path d="M4 11V9a4 4 0 0 1 4-4h12"/><path d="M7 22l-3-3 3-3"/><path d="M20 13v2a4 4 0 0 1-4 4H4"/></svg>',
  cal:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>'
};

/* ================= 도우미 ================= */
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad = n => String(n).padStart(2, '0');
const ds = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const pd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const add = (s, n) => { const d = pd(s); d.setDate(d.getDate() + n); return ds(d); };
const monOf = s => { const d = pd(s); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return ds(d); };
const okColor = c => /^#[0-9a-f]{6}$/i.test(c || '') ? c.toLowerCase() : '#85857f';
const cv = c => okColor(c) === '#111111' ? 'var(--ink)' : okColor(c);
const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const obj = o => o && typeof o === 'object' && !Array.isArray(o) ? o : {};

/* ================= 저장 (이 브라우저) ================= */
let S = { cats: [], tasks: {}, routines: {}, days: {} };
function norm(j) {
  j = obj(j);
  return {
    cats: Array.isArray(j.cats) ? j.cats.filter(c => c && c.id && c.name).map(c => ({ id: String(c.id), name: String(c.name).slice(0, 20), color: okColor(c.color) })) : [],
    tasks: obj(j.tasks), routines: obj(j.routines), days: obj(j.days)
  };
}
function load() { try { S = norm(JSON.parse(localStorage.getItem(LK) || '{}')); } catch (e) { S = norm({}); } }
function commit() {
  try { localStorage.setItem(LK, JSON.stringify(S)); } catch (e) { toast('저장하지 못했어요. 브라우저 저장 공간을 확인해 주세요.'); }
  render();
}
window.addEventListener('storage', e => { if (e.key === LK) { load(); render(); } });

/* ================= 데이터 조회 ================= */
function tasksOn(d) {
  return Object.entries(S.tasks).filter(([, t]) => t && t.date === d).map(([id, t]) => ({ id, ...t }))
    .sort((x, y) => (x.time || '99').localeCompare(y.time || '99') || (x.order || 0) - (y.order || 0));
}
function routinesOn(d) {
  const w = pd(d).getDay();
  return Object.entries(S.routines).filter(([, r]) => r && Array.isArray(r.days) && r.days.includes(w) && (!r.start || r.start <= d) && (!r.end || d <= r.end))
    .map(([id, r]) => ({ id, ...r })).sort((x, y) => (x.time || '99').localeCompare(y.time || '99'));
}
const rDone = (rid, d) => !!(obj(obj(S.days[d]).r))[rid];
function stats(d) {
  const t = tasksOn(d), r = routinesOn(d);
  return { total: t.length + r.length, done: t.filter(x => x.done).length + r.filter(x => rDone(x.id, d)).length };
}

/* ================= 화면 상태 ================= */
let TODAY = ds(new Date());
let sel = TODAY;
const WIDE = matchMedia('(min-width:920px)');
let mode = WIDE.matches ? 'month' : 'week';
let edit = null, cedit = null, undo = null, importData = null;

function rangeDates() {
  if (mode === 'week') { const m = monOf(sel); return Array.from({ length: 7 }, (_, i) => add(m, i)); }
  const f = pd(sel); const first = ds(new Date(f.getFullYear(), f.getMonth(), 1));
  const last = ds(new Date(f.getFullYear(), f.getMonth() + 1, 0));
  const a = []; for (let d = monOf(first), end = add(monOf(last), 6); d <= end; d = add(d, 1)) a.push(d); return a;
}
function fetchWindow() { const r = rangeDates(); return [r[0], add(r[r.length - 1], 1)]; }
function rangeLabel() {
  const d = pd(sel);
  if (mode === 'month') return d.getFullYear() + '년 ' + (d.getMonth() + 1) + '월';
  const th = pd(add(monOf(sel), 3));
  return (th.getFullYear() !== pd(TODAY).getFullYear() ? th.getFullYear() + '년 ' : '') + (th.getMonth() + 1) + '월 ' + Math.ceil(th.getDate() / 7) + '주차';
}

/* ================= 구글 캘린더 (Google Calendar API 직접 연결) ================= */
let tok = null, tokExp = 0, tc = null, gState = CID ? 'off' : 'none', gMsg = '', gBusy = false;
let cals = null, evBy = new Map(), evKey = '', evAt = 0;
try { const t = JSON.parse(sessionStorage.getItem('planner-gtok') || 'null'); if (t && t.exp > Date.now()) { tok = t.tok; tokExp = t.exp; gState = 'ok'; } } catch (e) {}
const live = () => !!tok && Date.now() < tokExp;
const linked = () => { try { return localStorage.getItem('planner-glinked') === '1'; } catch (e) { return false; } };

function loadGIS() {
  if (!CID) return;
  const s = document.createElement('script');
  s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
  s.onload = () => {
    try {
      tc = google.accounts.oauth2.initTokenClient({
        client_id: CID, scope: SCOPES, callback: onTok,
        error_callback: e => { gBusy = false; if (!e || e.type !== 'popup_closed') { gState = 'err'; gMsg = '구글 로그인 창을 열지 못했어요. 팝업 차단을 확인해 주세요.'; } render(); syncG(); }
      });
    } catch (e) { gState = 'err'; gMsg = 'config.js의 Client ID를 확인해 주세요.'; }
    render();
  };
  s.onerror = () => { gState = 'err'; gMsg = '구글 로그인 스크립트를 불러오지 못했어요.'; render(); };
  document.head.appendChild(s);
}
function onTok(r) {
  gBusy = false;
  if (!r || r.error) { gState = 'err'; gMsg = '구글 캘린더 권한을 받지 못했어요.'; render(); syncG(); return; }
  if (!google.accounts.oauth2.hasGrantedAllScopes(r, ...SCOPES.split(' '))) { gState = 'err'; gMsg = '권한 화면에서 캘린더 항목을 모두 체크해 주세요.'; render(); syncG(); return; }
  tok = r.access_token; tokExp = Date.now() + (Number(r.expires_in || 3600) - 60) * 1000;
  try { sessionStorage.setItem('planner-gtok', JSON.stringify({ tok, exp: tokExp })); localStorage.setItem('planner-glinked', '1'); } catch (e) {}
  gState = 'ok'; cals = null; evKey = ''; evAt = 0; render(); syncG(); refresh(true);
}
function connect() {
  if (!tc) { toast('구글 로그인을 준비 중이에요. 잠시 후 다시 눌러 주세요.'); return; }
  gBusy = true; render(); tc.requestAccessToken({ prompt: linked() ? '' : 'consent' });
}
function disconnect() {
  if (tok && window.google) { try { google.accounts.oauth2.revoke(tok, () => {}); } catch (e) {} }
  tok = null; tokExp = 0; gState = 'off'; cals = null; evBy = new Map(); evKey = ''; evAt = 0;
  try { sessionStorage.removeItem('planner-gtok'); localStorage.removeItem('planner-glinked'); } catch (e) {}
  render();
}
function expire() { tok = null; if (gState === 'ok') gState = 'expired'; try { sessionStorage.removeItem('planner-gtok'); } catch (e) {} render(); syncG(); }
async function api(path, opt = {}) {
  if (!live()) { expire(); throw new Error('expired'); }
  const headers = { Authorization: 'Bearer ' + tok }; if (opt.body) headers['Content-Type'] = 'application/json';
  const r = await fetch(API + path, { ...opt, headers });
  if (r.status === 401) { expire(); throw new Error('expired'); }
  if (opt.method === 'DELETE') { if (r.ok || r.status === 404 || r.status === 410) return null; throw new Error('http ' + r.status); }
  if (!r.ok) throw new Error('http ' + r.status);
  return r.status === 204 ? null : r.json();
}
async function refresh(force) {
  if (!live()) { if (gState === 'ok') expire(); return; }
  const [a, b] = fetchWindow(), key = a + b;
  if (!force && key === evKey && Date.now() - evAt < 300000) return;
  evKey = key;
  try {
    if (!cals) {
      const j = await api('/users/me/calendarList?minAccessRole=reader&maxResults=100');
      cals = (j.items || []).filter(c => c.selected !== false && !c.hidden).map(c => ({ id: c.id, holiday: /#holiday@/.test(c.id) }));
    }
    const tmin = encodeURIComponent(pd(a).toISOString()), tmax = encodeURIComponent(pd(b).toISOString());
    const res = await Promise.all(cals.map(c =>
      api(`/calendars/${encodeURIComponent(c.id)}/events?singleEvents=true&orderBy=startTime&maxResults=250&timeMin=${tmin}&timeMax=${tmax}`)
        .then(j => ({ c, items: j.items || [] })).catch(e => { if (e.message === 'expired') throw e; return { c, items: [] }; })));
    if (key !== evKey) return;
    const m = new Map(), push = (d, e) => { if (!m.has(d)) m.set(d, []); m.get(d).push(e); };
    for (const { c, items } of res) for (const e of items) {
      if (e.status === 'cancelled' || !e.start) continue;
      const base = { id: e.id, rid: e.recurringEventId || '', title: e.summary || '(제목 없음)', url: e.htmlLink || '', holiday: c.holiday };
      if (e.start.date) { const en = (e.end && e.end.date) || add(e.start.date, 1); for (let d = e.start.date, n = 0; d < en && n < 62; d = add(d, 1), n++) push(d, { ...base, allDay: true, time: '' }); }
      else if (e.start.dateTime) { const t = new Date(e.start.dateTime); push(ds(t), { ...base, allDay: false, time: pad(t.getHours()) + ':' + pad(t.getMinutes()) }); }
    }
    for (const v of m.values()) v.sort((x, y) => (x.allDay ? '' : x.time).localeCompare(y.allDay ? '' : y.time));
    evBy = m; evAt = Date.now(); gState = 'ok'; render();
  } catch (e) {
    if (e.message !== 'expired') { gState = 'err'; gMsg = '구글 캘린더를 불러오지 못했어요.'; evKey = ''; render(); }
  }
}
function untilStr(end, timed) {
  if (!timed) return end.replace(/-/g, '');
  const d = pd(end); d.setHours(23, 59, 59);
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}
function gBody(o) {
  const b = { summary: o.title };
  if (o.time) {
    const [h, mi] = o.time.split(':').map(Number), e = Math.min(h * 60 + mi + 60, 1439);
    b.start = { dateTime: `${o.date}T${o.time}:00`, timeZone: TZ, date: null };
    b.end = { dateTime: `${o.date}T${pad(Math.floor(e / 60))}:${pad(e % 60)}:00`, timeZone: TZ, date: null };
  } else {
    b.start = { date: o.date, dateTime: null, timeZone: null };
    b.end = { date: add(o.date, 1), dateTime: null, timeZone: null };
  }
  if (o.days && o.days.length) {
    let rule = 'RRULE:FREQ=WEEKLY;BYDAY=' + o.days.map(i => BY[i]).join(',');
    if (o.end) rule += ';UNTIL=' + untilStr(o.end, !!o.time);
    b.recurrence = [rule];
  }
  return b;
}
const noNull = (k, v) => v === null ? undefined : v;
const gCreate = async o => (await api('/calendars/primary/events', { method: 'POST', body: JSON.stringify(gBody(o), noNull) })).id;
const gPatch = (id, o) => api('/calendars/primary/events/' + encodeURIComponent(id), { method: 'PATCH', body: JSON.stringify(gBody(o)) });
const gDel = id => api('/calendars/primary/events/' + encodeURIComponent(id), { method: 'DELETE' });
function linkedIds() { const s = new Set(); for (const t of Object.values(S.tasks)) if (t && t.gcalId) s.add(t.gcalId); for (const r of Object.values(S.routines)) if (r && r.gcalId) s.add(r.gcalId); return s; }
function eventsOn(d) { const ids = linkedIds(); return (evBy.get(d) || []).filter(e => !ids.has(e.id) && !ids.has(e.rid)); }

/* ================= 그리기 ================= */
const C = 2 * Math.PI * 16;
function catColor(id) { const c = S.cats.find(x => x.id === id); return c ? c.color : '#85857f'; }
function dayItems(d) {
  return [...routinesOn(d).map(r => ({ cat: r.cat, done: rDone(r.id, d) })), ...tasksOn(d).map(t => ({ cat: t.cat, done: !!t.done }))];
}
/* 완료한 항목을 카테고리 순서대로 색별로 묶어요: [{color, n}] */
function doneGroups(items) {
  const order = new Map(S.cats.map((c, i) => [c.id, i])), m = new Map();
  for (const x of items) if (x.done) { const k = order.has(x.cat) ? x.cat : '_'; m.set(k, (m.get(k) || 0) + 1); }
  return [...m.entries()].sort((a, b) => (order.get(a[0]) ?? 999) - (order.get(b[0]) ?? 999)).map(([k, n]) => ({ color: cv(k === '_' ? '#85857f' : catColor(k)), n }));
}
function pt(a) { return (20 + 18 * Math.cos(a)).toFixed(3) + ' ' + (20 + 18 * Math.sin(a)).toFixed(3); }
function ringSvg(items) {
  const total = items.length, done = items.filter(x => x.done).length, groups = doneGroups(items);
  let inner = '<circle cx="20" cy="20" r="16" class="trk"/>';
  if (total && done === total) {
    if (groups.length === 1) inner = `<circle cx="20" cy="20" r="18" fill="${groups[0].color}"/>`;
    else {
      let a = -Math.PI / 2; inner = '';
      for (const g of groups) {
        const b = a + 2 * Math.PI * g.n / total, large = b - a > Math.PI ? 1 : 0;
        inner += `<path d="M20 20 L${pt(a)} A18 18 0 ${large} 1 ${pt(b)} Z" fill="${g.color}"/>`; a = b;
      }
    }
  } else if (done) {
    let off = 0;
    for (const g of groups) {
      const len = C * g.n / total;
      inner += `<circle cx="20" cy="20" r="16" class="pg" stroke="${g.color}" stroke-dasharray="${len.toFixed(2)} ${C.toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}" transform="rotate(-90 20 20)"/>`;
      off += len;
    }
  }
  return inner;
}
function cell(d, curM) {
  const items = dayItems(d), total = items.length, done = items.filter(x => x.done).length, left = total - done, full = total > 0 && !left, w = pd(d).getDay();
  const evs = evBy.get(d) || [], hol = evs.some(e => e.holiday), dot = eventsOn(d).some(e => !e.holiday);
  const cls = ['day', d === sel ? 'sel' : '', d === TODAY ? 'today' : '', w === 6 ? 'sat' : '', (w === 0 || hol) ? 'sun' : '', curM != null && pd(d).getMonth() !== curM ? 'out' : ''].join(' ');
  return `<button type="button" class="${cls}" data-d="${d}" aria-label="${pd(d).getMonth() + 1}월 ${pd(d).getDate()}일, ${total}개 중 ${done}개 완료">${mode === 'week' ? `<span class="wd">${WD[w]}</span>` : ''}<span class="ring${full ? ' full' : ''}"><svg viewBox="0 0 40 40">${ringSvg(items)}</svg><i>${full ? SV.done : (left || '')}</i></span><span class="num">${pd(d).getDate()}</span>${dot ? '<span class="dot"></span>' : ''}</button>`;
}
function renderCal() {
  const el = $('cal'); el.className = 'cal ' + mode;
  const curM = mode === 'month' ? pd(sel).getMonth() : null;
  const dates = rangeDates(); el.style.setProperty('--rows', Math.ceil(dates.length / 7));
  el.innerHTML = (mode === 'month' ? ['월','화','수','목','금','토','일'].map((x, i) => `<div class="wh" style="${i === 5 ? 'color:var(--blue)' : i === 6 ? 'color:var(--red)' : ''}">${x}</div>`).join('') : '') + dates.map(d => cell(d, curM)).join('');
  $('range').textContent = rangeLabel();
  $('modeBtn').textContent = mode === 'week' ? '주' : '월';
}
function item(x, kind, color) {
  const on = kind === 'r' ? rDone(x.id, sel) : !!x.done;
  return `<div class="it${on ? ' on' : ''}" style="--c:${cv(color)}" data-k="${kind}" data-id="${esc(x.id)}"><button type="button" class="chk" aria-pressed="${on}" aria-label="${esc(x.title)} 완료">${SV.check}</button><button type="button" class="ttl">${esc(x.title)}</button><span class="meta">${x.time ? `<b>${esc(x.time)}</b>` : ''}${kind === 'r' ? SV.rep : ''}${x.gcalId ? SV.cal : ''}</span></div>`;
}
function gSection() {
  if (gState === 'none') return '';
  let body;
  if (gState === 'ok') {
    const evs = eventsOn(sel);
    body = !evAt ? '<p class="empty">구글 캘린더 불러오는 중…</p>'
      : evs.length ? evs.map(e => `<div class="ev${e.holiday ? ' hol' : ''}"><span class="tm">${e.allDay ? '하루 종일' : esc(e.time)}</span><span class="et">${esc(e.title)}</span>${/^https:\/\//.test(e.url) ? `<a href="${esc(e.url)}" target="_blank" rel="noopener">열기</a>` : ''}</div>`).join('')
      : '<p class="empty">이 날은 구글 캘린더 일정이 없어요.</p>';
  } else {
    const txt = gState === 'off' ? '구글 캘린더 일정을 함께 볼 수 있어요.' : gState === 'expired' ? '연결 시간이 지났어요. 한 번만 다시 눌러 주세요.' : gMsg;
    const btn = gState === 'err' && live() ? '다시 시도' : gState === 'off' ? '연결하기' : '다시 연결';
    body = `<div class="gline"><p class="empty">${esc(txt)}</p><button type="button" class="btn sm" data-g="${gState === 'err' && live() ? 'retry' : 'connect'}"${gBusy ? ' disabled' : ''}>${btn}</button></div>`;
  }
  return `<section class="grp"><div class="gpill">${SV.cal}<span>구글 캘린더</span></div>${body}</section>`;
}
function renderList() {
  const d = pd(sel), { total, done } = stats(sel);
  const t = tasksOn(sel), r = routinesOn(sel), known = new Set(S.cats.map(c => c.id));
  let h = `<div class="dhead"><h2>${d.getMonth() + 1}월 ${d.getDate()}일 ${WD[d.getDay()]}요일</h2><span>${total ? `${total}개 중 ${done}개 완료` : '할 일 없음'}</span></div><div class="bar"><i style="width:${total ? Math.round(done / total * 100) : 0}%"></i></div>`;
  h += gSection();
  for (const c of S.cats) {
    const its = [...r.filter(x => x.cat === c.id).map(x => item(x, 'r', c.color)), ...t.filter(x => x.cat === c.id).map(x => item(x, 't', c.color))];
    h += `<section class="grp"><div class="pill" style="--c:${cv(c.color)}"><button type="button" class="pname" data-cedit="${esc(c.id)}" title="카테고리 수정">${esc(c.name)}</button><button type="button" class="plus" data-add="${esc(c.id)}" aria-label="${esc(c.name)}에 할 일 추가">${SV.plus}</button></div>${its.join('')}</section>`;
  }
  const orphan = [...r.filter(x => !known.has(x.cat)).map(x => item(x, 'r', '#85857f')), ...t.filter(x => !known.has(x.cat)).map(x => item(x, 't', '#85857f'))];
  if (orphan.length) h += `<section class="grp"><div class="pill" style="--c:var(--mut)"><span class="pname">기타</span></div>${orphan.join('')}</section>`;
  h += `<button type="button" class="newcat" data-newcat="1">+ 카테고리 만들기</button>`;
  $('list').innerHTML = h;
}
function render() { renderCal(); renderList(); }

/* ================= 이동 ================= */
$('cal').addEventListener('click', e => { const b = e.target.closest('[data-d]'); if (!b) return; sel = b.dataset.d; render(); refresh(false); });
$('prev').onclick = () => shift(-1);
$('next').onclick = () => shift(1);
$('range').onclick = () => { sel = TODAY; render(); refresh(false); };
$('modeBtn').onclick = () => { mode = mode === 'week' ? 'month' : 'week'; render(); refresh(false); };
function shift(n) {
  if (mode === 'week') sel = add(sel, 7 * n);
  else { const d = pd(sel); sel = ds(new Date(d.getFullYear(), d.getMonth() + n, 1)); }
  render(); refresh(false);
}
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { for (const id of ['ov', 'cov', 'mov']) if (!$(id).hidden) closeOv(id); return; }
  if (e.target.closest('input,textarea') || !['ov', 'cov', 'mov'].every(id => $(id).hidden)) return;
  if (e.key === 'ArrowLeft') { sel = add(sel, -1); render(); refresh(false); }
  if (e.key === 'ArrowRight') { sel = add(sel, 1); render(); refresh(false); }
});

/* ================= 목록 클릭 ================= */
$('list').addEventListener('click', e => {
  const g = e.target.closest('[data-g]'); if (g) { if (g.dataset.g === 'retry') refresh(true); else connect(); return; }
  if (e.target.closest('[data-newcat]')) { openCat(null); return; }
  const ce = e.target.closest('[data-cedit]'); if (ce) { openCat(ce.dataset.cedit); return; }
  const ad = e.target.closest('[data-add]'); if (ad) { openSheet({ kind: 'new', cat: ad.dataset.add }); return; }
  const it = e.target.closest('.it'); if (!it) return;
  const id = it.dataset.id, k = it.dataset.k;
  if (e.target.closest('.chk')) {
    if (k === 't') { const t = S.tasks[id]; if (t) { S.tasks[id] = { ...t, done: !t.done }; commit(); } }
    else { const cur = obj(S.days[sel]), r = { ...obj(cur.r) }; if (r[id]) delete r[id]; else r[id] = true; S.days[sel] = { ...cur, r }; commit(); }
    return;
  }
  if (e.target.closest('.ttl')) openSheet({ kind: k === 't' ? 'task' : 'routine', id });
});

/* ================= 할 일 시트 ================= */
function closeOv(id) { $(id).hidden = true; if (id === 'ov') edit = null; if (id === 'cov') cedit = null; }
for (const id of ['ov', 'cov', 'mov']) $(id).addEventListener('click', e => { if (e.target === $(id)) closeOv(id); });
function chipsCats(active) { $('fCats').innerHTML = S.cats.map(c => `<button type="button" class="chip" style="--c:${cv(c.color)}" data-c="${esc(c.id)}" aria-pressed="${c.id === active}">${esc(c.name)}</button>`).join(''); }
function chipsDays(on) { $('fDays').innerHTML = [1, 2, 3, 4, 5, 6, 0].map(i => `<button type="button" class="chip" data-w="${i}" aria-pressed="${on.includes(i)}" style="${i === 6 ? '--c:var(--blue)' : i === 0 ? '--c:var(--red)' : ''}">${WD[i]}</button>`).join(''); }
$('fCats').onclick = e => { const b = e.target.closest('[data-c]'); if (!b) return; for (const x of $('fCats').children) x.setAttribute('aria-pressed', x === b); };
$('fDays').onclick = e => { const b = e.target.closest('[data-w]'); if (b) b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true'); };
function srcOf(o) { return o ? (o.kind === 'task' ? S.tasks[o.id] : o.kind === 'routine' ? S.routines[o.id] : null) : null; }
function syncG() {
  if (!edit) return;
  const src = srcOf(edit), has = !!(src && src.gcalId);
  $('gWrap').hidden = !CID;
  const can = live() && !has;
  $('fGcal').checked = has || ($('fGcal').checked && can);
  $('fGcal').disabled = !can;
  $('gWrap').classList.toggle('dis', !can);
  $('gLab').textContent = has ? (live() ? '구글 캘린더와 연결됨 (수정·삭제도 반영돼요)' : '구글 캘린더와 연결됨 (지금은 연결이 끊겨 있어요)') : live() ? '구글 캘린더에도 추가' : '구글 캘린더에 추가하려면 먼저 연결하세요';
  $('gInline').hidden = live() || !tc;
}
$('gInline').onclick = connect;
function openSheet(o) {
  if (!S.cats.length) { openCat(null); $('cMsg').textContent = '할 일을 넣을 카테고리를 먼저 만들어 주세요.'; return; }
  edit = o; const src = srcOf(o);
  if (o.kind !== 'new' && !src) { edit = null; return; }
  $('sTitle').textContent = o.kind === 'new' ? '할 일 추가' : o.kind === 'task' ? '할 일 수정' : '루틴 수정';
  $('fTitle').value = src ? src.title : '';
  chipsCats((src && src.cat) || o.cat || S.cats[0].id);
  $('fDate').value = o.kind === 'task' ? src.date : sel; $('fDate').disabled = o.kind === 'routine';
  $('fTime').value = (src && src.time) || '';
  chipsDays((src && src.days) || []);
  $('fGcal').checked = false; syncG();
  $('fDel').hidden = o.kind === 'new'; $('fDel').textContent = o.kind === 'routine' ? '이 날부터 그만' : '삭제';
  $('fMove').hidden = o.kind !== 'task'; $('fMsg').textContent = ''; $('fSave').disabled = false;
  $('ov').hidden = false; setTimeout(() => $('fTitle').focus(), 60);
}
$('fCancel').onclick = () => closeOv('ov');
$('sheet').addEventListener('submit', async e => {
  e.preventDefault(); if (!edit) return;
  const o = edit, title = $('fTitle').value.trim();
  if (!title) { $('fMsg').textContent = '할 일을 입력해 주세요.'; $('fTitle').focus(); return; }
  const pressed = [...$('fCats').children].find(x => x.getAttribute('aria-pressed') === 'true');
  const cat = pressed ? pressed.dataset.c : S.cats[0].id;
  const wds = [...$('fDays').children].filter(x => x.getAttribute('aria-pressed') === 'true').map(x => +x.dataset.w);
  const time = $('fTime').value || '';
  let date = $('fDate').value || sel;
  const wantG = $('fGcal').checked && !$('fGcal').disabled;
  if (o.kind === 'routine' && !wds.length) { $('fMsg').textContent = '반복 요일을 하나 이상 고르거나 ‘이 날부터 그만’을 눌러 주세요.'; return; }
  if (wds.length && o.kind !== 'routine') { let n = 0; while (!wds.includes(pd(date).getDay()) && n < 7) { date = add(date, 1); n++; } }
  const old = srcOf(o), oldG = old && old.gcalId;
  let kind, id, rec, removeTask = null;
  if (o.kind === 'routine') { kind = 'routines'; id = o.id; rec = { ...old, title, cat, days: wds, time }; }
  else if (wds.length) { kind = 'routines'; id = uid('r'); rec = { title, cat, days: wds, time, start: date }; if (o.kind === 'task') removeTask = o.id; }
  else { kind = 'tasks'; id = o.kind === 'task' ? o.id : uid('t'); rec = { ...(old || {}), title, cat, date, time, done: !!(old && old.done), order: (old && old.order) || Date.now() }; }

  if (CID && (wantG || oldG)) {
    if (!live()) { if (oldG) toast('구글 캘린더에는 반영되지 않았어요 (연결 끊김).'); }
    else {
      $('fSave').disabled = true; $('fMsg').textContent = '구글 캘린더에 반영하는 중…';
      const gData = { title, date: kind === 'routines' ? rec.start : date, time, days: kind === 'routines' ? wds : null, end: kind === 'routines' ? rec.end : null };
      try {
        if (removeTask && oldG) { await gDel(oldG); rec.gcalId = await gCreate(gData); }
        else if (oldG) { await gPatch(oldG, gData); rec.gcalId = oldG; }
        else if (wantG) rec.gcalId = await gCreate(gData);
        refresh(true);
      } catch (err) { console.warn(err); toast('구글 캘린더에 반영하지 못했어요. 할 일은 저장했어요.'); }
    }
  }
  if (removeTask) delete S.tasks[removeTask];
  if (kind === 'tasks') S.tasks[id] = rec; else S.routines[id] = rec;
  if (kind === 'tasks' && date !== sel) sel = date;
  closeOv('ov'); commit();
});
$('fDel').onclick = async () => {
  const o = edit; if (!o) return; const src = srcOf(o); if (!src) return;
  if (o.kind === 'task') {
    if (src.gcalId) { if (live()) { try { await gDel(src.gcalId); refresh(true); } catch (e) { toast('구글 캘린더 일정은 지우지 못했어요.'); } } else toast('구글 캘린더 일정은 연결 후 캘린더에서 지워 주세요.'); }
    delete S.tasks[o.id]; closeOv('ov'); commit();
    const back = { ...src }; delete back.gcalId;
    toast('삭제했어요.', () => { S.tasks[o.id] = back; commit(); });
  } else {
    const end = add(sel, -1), before = { ...src };
    if (src.start && end < src.start) {
      if (src.gcalId && live()) { try { await gDel(src.gcalId); refresh(true); } catch (e) {} }
      delete S.routines[o.id];
    } else {
      S.routines[o.id] = { ...src, end };
      if (src.gcalId && live()) { try { await gPatch(src.gcalId, { title: src.title, date: src.start, time: src.time, days: src.days, end }); refresh(true); } catch (e) { toast('구글 캘린더 반복은 바꾸지 못했어요.'); } }
    }
    closeOv('ov'); commit();
    toast('이 날부터 반복을 멈췄어요.', () => { S.routines[o.id] = before; commit(); });
  }
};
$('fMove').onclick = async () => {
  const o = edit; if (!o || o.kind !== 'task') return; const t = S.tasks[o.id]; if (!t) return;
  const next = { ...t, date: add(t.date, 1), done: false };
  if (t.gcalId && live()) { try { await gPatch(t.gcalId, { title: t.title, date: next.date, time: t.time }); refresh(true); } catch (e) { toast('구글 캘린더 날짜는 바꾸지 못했어요.'); } }
  S.tasks[o.id] = next; closeOv('ov'); commit();
  toast('내일로 옮겼어요.', () => { S.tasks[o.id] = t; commit(); });
};

/* ================= 카테고리 시트 ================= */
let cColor = PAL[1];
function drawSw() {
  const inPal = PAL.includes(cColor);
  $('cSw').innerHTML = PAL.map(c => `<button type="button" class="swb" style="--c:${cv(c)}" data-col="${c}" aria-pressed="${c === cColor}" aria-label="색 ${c}"></button>`).join('') +
    `<label class="swc${inPal ? '' : ' on'}" title="직접 고르기"${inPal ? '' : ` style="background:${cColor}"`}><input type="color" id="cCustom" value="${cColor}" aria-label="색 직접 고르기"></label>`;
  $('cPrev').style.setProperty('--c', cv(cColor));
}
$('cSw').addEventListener('click', e => { const b = e.target.closest('[data-col]'); if (!b) return; cColor = b.dataset.col; drawSw(); });
$('cSw').addEventListener('input', e => { if (e.target.id === 'cCustom') { cColor = okColor(e.target.value); $('cPrev').style.setProperty('--c', cv(cColor)); for (const b of $('cSw').querySelectorAll('.swb')) b.setAttribute('aria-pressed', 'false'); const l = $('cSw').querySelector('.swc'); l.classList.add('on'); l.style.background = cColor; } });
$('cName').addEventListener('input', () => { $('cPrevName').textContent = $('cName').value.trim() || '카테고리'; });
function openCat(id) {
  cedit = id ? { id } : { id: null };
  const c = id ? S.cats.find(x => x.id === id) : null;
  $('cTitle').textContent = c ? '카테고리 수정' : '새 카테고리';
  $('cName').value = c ? c.name : '';
  $('cPrevName').textContent = c ? c.name : '카테고리';
  cColor = c ? c.color : PAL[(S.cats.length + 1) % PAL.length];
  drawSw();
  for (const b of ['cDel', 'cUp', 'cDown']) $(b).hidden = !c;
  $('cMsg').textContent = '';
  $('cov').hidden = false; setTimeout(() => $('cName').focus(), 60);
}
$('cCancel').onclick = () => closeOv('cov');
$('csheet').addEventListener('submit', e => {
  e.preventDefault(); if (!cedit) return;
  const name = $('cName').value.trim().slice(0, 20);
  if (!name) { $('cMsg').textContent = '카테고리 이름을 입력해 주세요.'; $('cName').focus(); return; }
  if (cedit.id) { const i = S.cats.findIndex(x => x.id === cedit.id); if (i > -1) S.cats[i] = { ...S.cats[i], name, color: okColor(cColor) }; }
  else S.cats.push({ id: uid('c'), name, color: okColor(cColor) });
  closeOv('cov'); commit();
});
function moveCat(n) {
  if (!cedit || !cedit.id) return; const i = S.cats.findIndex(x => x.id === cedit.id), j = i + n;
  if (i < 0 || j < 0 || j >= S.cats.length) return;
  [S.cats[i], S.cats[j]] = [S.cats[j], S.cats[i]]; commit(); $('cMsg').textContent = (j + 1) + '번째로 옮겼어요.';
}
$('cUp').onclick = () => moveCat(-1);
$('cDown').onclick = () => moveCat(1);
$('cDel').onclick = () => {
  if (!cedit || !cedit.id) return; const i = S.cats.findIndex(x => x.id === cedit.id); if (i < 0) return;
  const gone = S.cats[i]; S.cats.splice(i, 1); closeOv('cov'); commit();
  toast(`‘${gone.name}’을 지웠어요. 안의 할 일은 ‘기타’로 옮겨져요.`, () => { S.cats.splice(Math.min(i, S.cats.length), 0, gone); commit(); });
};

/* ================= 설정 시트 ================= */
function drawMenu() {
  $('gSet').hidden = false;
  if (!CID) { $('gStat').textContent = '아직 설정 전이에요. config.js에 구글 OAuth Client ID를 넣으면 연결할 수 있어요 (README 참고).'; $('gBtn').hidden = true; return; }
  $('gBtn').hidden = false;
  $('gStat').textContent = live() ? '연결됨. 일정은 5분마다 새로 불러와요.' : gState === 'err' ? gMsg : '연결되어 있지 않아요.';
  $('gBtn').textContent = live() ? '연결 해제' : '연결하기';
}
$('menuBtn').onclick = () => { drawMenu(); drawFonts(); $('impMsg').textContent = ''; $('impOk').hidden = true; importData = null; $('mov').hidden = false; };
$('mClose').onclick = () => closeOv('mov');
$('gBtn').onclick = () => { if (live()) disconnect(); else connect(); drawMenu(); };
$('expBtn').onclick = () => {
  const blob = new Blob([JSON.stringify({ app: 'planner', version: 1, exportedAt: new Date().toISOString(), ...S }, null, 2)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `planner-backup-${TODAY}.json`;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast('백업 파일을 저장했어요.');
};
$('impFile').addEventListener('change', async e => {
  const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const j = JSON.parse(await f.text()); const n = norm(j);
    if (!n.cats.length && !Object.keys(n.tasks).length && !Object.keys(n.routines).length) throw new Error('empty');
    importData = n;
    $('impMsg').textContent = `카테고리 ${n.cats.length}개, 할 일 ${Object.keys(n.tasks).length}개, 루틴 ${Object.keys(n.routines).length}개가 있어요. 불러오면 지금 데이터는 이 파일로 바뀌어요.`;
    $('impOk').hidden = false;
  } catch (err) { importData = null; $('impOk').hidden = true; $('impMsg').textContent = '이 파일은 불러올 수 없어요. 이 사이트에서 저장한 백업 파일인지 확인해 주세요.'; }
});
$('impOk').onclick = () => { if (!importData) return; S = importData; importData = null; closeOv('mov'); commit(); toast('백업을 불러왔어요.'); };

/* ================= 알림 ================= */
let tt = null;
function toast(msg, fn) {
  $('tMsg').textContent = msg; undo = fn || null; $('tUndo').hidden = !fn; $('toast').hidden = false;
  clearTimeout(tt); tt = setTimeout(() => { $('toast').hidden = true; undo = null; }, 5000);
}
$('tUndo').onclick = () => { const f = undo; undo = null; $('toast').hidden = true; if (f) f(); };

/* ================= 글씨체 ================= */
const FONTS = [
  { id: 'nanum', name: '나눔고딕', desc: '익숙한 둥근 고딕', family: '"Nanum Gothic"', g: 'Nanum+Gothic:wght@400;700;800' },
  { id: 'pretendard', name: 'Pretendard', desc: '깔끔한 고딕', family: '"Pretendard Variable", Pretendard', css: 'https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css' },
  { id: 'noto', name: 'Noto Sans KR', desc: '반듯하고 무난한 고딕', family: '"Noto Sans KR"', g: 'Noto+Sans+KR:wght@400;500;700' },
  { id: 'plex', name: 'IBM Plex Sans KR', desc: '살짝 단단한 느낌', family: '"IBM Plex Sans KR"', g: 'IBM+Plex+Sans+KR:wght@400;500;600;700' },
  { id: 'gowun', name: '고운돋움', desc: '부드럽고 다정한 느낌', family: '"Gowun Dodum"', g: 'Gowun+Dodum' },
  { id: 'jua', name: '주아', desc: '동글동글 귀여운 느낌', family: '"Jua"', g: 'Jua' },
  { id: 'gaegu', name: '개구', desc: '손글씨 다이어리 느낌', family: '"Gaegu"', g: 'Gaegu:wght@400;700' },
  { id: 'batang', name: '고운바탕', desc: '단정한 명조체', family: '"Gowun Batang"', g: 'Gowun+Batang:wght@400;700' }
];
const loadedFonts = new Set();
function loadFont(f) {
  if (loadedFonts.has(f.id)) return; loadedFonts.add(f.id);
  const l = document.createElement('link'); l.rel = 'stylesheet';
  l.href = f.css || `https://fonts.googleapis.com/css2?family=${f.g}&display=swap`;
  document.head.appendChild(l);
}
function applyFont(id, save) {
  const f = FONTS.find(x => x.id === id) || FONTS.find(x => x.id === 'nanum');
  loadFont(f);
  document.documentElement.style.setProperty('--font', f.family + ', system-ui, -apple-system, sans-serif');
  if (save) try { localStorage.setItem('planner-font-v2', f.id); } catch (e) {}
  for (const b of $('fontList').querySelectorAll('[data-font]')) b.setAttribute('aria-pressed', b.dataset.font === f.id);
}
function drawFonts() {
  FONTS.forEach(loadFont);
  let cur = 'nanum'; try { cur = localStorage.getItem('planner-font-v2') || cur; } catch (e) {}
  $('fontList').innerHTML = FONTS.map(f => `<button type="button" class="fbtn" data-font="${f.id}" aria-pressed="${f.id === cur}" style="font-family:${f.family.replace(/"/g, "'")},sans-serif"><b>${f.name}</b><span>오늘 할 일 · 12월 1일</span><small>${f.desc}</small></button>`).join('');
}
$('fontList').addEventListener('click', e => { const b = e.target.closest('[data-font]'); if (b) applyFont(b.dataset.font, true); });

/* ================= 시작 ================= */
(() => { let cur = 'nanum'; try { cur = localStorage.getItem('planner-font-v2') || cur; } catch (e) {} applyFont(cur); })();
WIDE.addEventListener('change', () => { mode = WIDE.matches ? 'month' : 'week'; render(); refresh(false); });
load();
render();
loadGIS();
if (live()) refresh(true);
setInterval(() => { const t = ds(new Date()); if (t !== TODAY) { if (sel === TODAY) sel = t; TODAY = t; render(); } }, 60000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(false); });
})();
