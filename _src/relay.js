// ===== 중간지점(Relay) 연결 — 세 파일 공통 =====
// ENDPOINT가 비어 있으면 '로컬 데모 모드'(같은 PC 같은 브라우저의 탭끼리 IndexedDB로 주고받음)
// 우선순위: ?api=(Apps Script) → Supabase(SB_URL·SB_KEY 설정 시) → 로컬 데모(localhost 또는 ?local)
const QS = new URLSearchParams(location.search);
const API = QS.get('api') || ENDPOINT;
// 스태프 키: 콘솔·송출 PC 전용 (승인·반려·송출 권한). 키가 없거나 틀리면 화면에 입력창이 뜨고, 입력한 키는 이 브라우저에 저장됨
// 우선순위: 주소의 ?key= → 이 PC에 저장해 둔 키(입력창) → 아래 기본 키(STAFF_KEY_DEFAULT)
const STAFF_KEY_DEFAULT = '19c3a27e8622bcf1'; // ← 스태프 키를 여기 넣으면 ?key 없이 콘솔·외벽이 바로 동작 (Supabase SQL: select v from app_secret where k='staff_key')
const STAFF_KEY_LS = 'woori-gb-staff-key';
const STAFF_KEY = (() => {
  const q = (QS.get('key') || '').trim();
  if (q && q !== '스태프키') { try { localStorage.setItem(STAFF_KEY_LS, q); } catch (e) {} return q; }
  try { const saved = localStorage.getItem(STAFF_KEY_LS); if (saved) return saved; } catch (e) {}
  return STAFF_KEY_DEFAULT;
})();
const LOCAL_OK = QS.has('local') || location.protocol === 'file:' || ['localhost', '127.0.0.1'].includes(location.hostname);
const USE_SB = !API && !QS.has('local') && typeof SB_URL !== 'undefined' && SB_URL && SB_KEY && window.supabase;
const Relay = API ? gasRelay(API) : USE_SB ? supabaseRelay(SB_URL, SB_KEY, STAFF_KEY) : (LOCAL_OK ? localRelay() : null);
const RELAY_KEY = API || (USE_SB ? SB_URL : 'local'); // 접수 기록이 어느 중간지점 것인지 구분

// ===== 동시 송출 창 배치 후보 (검수 콘솔에서 고르고, 외벽이 그대로 사용) =====
// 벽 한 면 1080×1920 전체(24,24 ~ 1056,1896 — 사진·영상이 뜨면 하단 문구·로고를 숨기고 끝까지 채움)를 겹침 없이 빈틈없이 채움. 각 칸 [x, y, w, h]
const GB_LAYOUTS = (() => {
  const X = 24, Y = 24, W = 1032, H = 1872, G = 20, hw = (W - G) / 2, hh = (H - G) / 2;
  const r = (x, y, w, h) => [X + x, Y + y, w, h];
  const rows = n => Array.from({ length: n }, (_, i) => r(0, i * (H + G) / n, W, (H - (n - 1) * G) / n));
  return {
    1: { full: { name: '한 칸', a: [r(0, 0, W, H)] } },
    2: {
      rows:    { name: '위 · 아래', a: rows(2) },
      cols:    { name: '좌 · 우', a: [r(0, 0, hw, H), r(hw + G, 0, hw, H)] },
      bigtop:  { name: '위가 크게', a: [r(0, 0, W, 1160), r(0, 1180, W, H - 1180)] },
      bigleft: { name: '왼쪽이 크게', a: [r(0, 0, 620, H), r(640, 0, W - 640, H)] },
    },
    3: {
      top1:    { name: '위 하나 + 아래 둘', a: [r(0, 0, W, hh), r(0, hh + G, hw, hh), r(hw + G, hh + G, hw, hh)] },
      bottom1: { name: '위 둘 + 아래 하나', a: [r(0, 0, hw, hh), r(hw + G, 0, hw, hh), r(0, hh + G, W, hh)] },
      left1:   { name: '왼쪽 크게 + 오른쪽 둘', a: [r(0, 0, hw, H), r(hw + G, 0, hw, hh), r(hw + G, hh + G, hw, hh)] },
      stack:   { name: '가로 띠 3단', a: rows(3) },
    },
    4: {
      grid:    { name: '2 × 2', a: [r(0, 0, hw, hh), r(hw + G, 0, hw, hh), r(0, hh + G, hw, hh), r(hw + G, hh + G, hw, hh)] },
      top1:    { name: '위 하나 + 아래 셋', a: [r(0, 0, W, hh), ...[0, 1, 2].map(i => r(i * (W + G) / 3, hh + G, (W - 2 * G) / 3, hh))] },
      brick:   { name: '벽돌 엇갈림', a: [r(0, 0, hw, 1035), r(0, 1055, hw, H - 1055), r(hw + G, 0, hw, H - 1055), r(hw + G, H - 1035, hw, 1035)] },
      stack:   { name: '가로 띠 4단', a: rows(4) },
    },
  };
})();
// ===== 창 5~10개 + 모든 개수의 '크고 작은 칸 섞기' 배치: 영역을 반씩 잘라 나가며 칸을 만듦 (겹침·빈틈 없음) =====
const GB_MAX = 10;
function gbRng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// style: even(고르게) · hero(크게 하나 + 나머지) · mosaic(크기 섞기, seed마다 다름)
function gbGenLayout(n, style, seed) {
  const X = 24, Y = 24, W = 1032, H = 1872, G = 20, MIN = n <= 4 ? 300 : n <= 7 ? 240 : 200;
  for (let tryN = 0; tryN < 60; tryN++) {
    const rng = gbRng((seed || 1) * 7919 + tryN * 104729 + n * 31), out = [];
    const rec = (x, y, w, h, m, depth) => {
      if (m === 1) { out.push([x, y, w, h]); return; }
      let k, share;
      if (style === 'hero' && depth === 0) { k = 1; share = m <= 3 ? .56 : m <= 6 ? .48 : .4; }
      else if (style === 'even' || (style === 'hero' && depth > 0)) { k = Math.floor(m / 2); share = k / m; }
      else { k = 1 + Math.floor(rng() * (m - 1)); share = Math.min(.78, Math.max(.22, (k / m) * (.7 + rng() * .6))); }
      const r = w / h, stack = r < .8 ? true : r > 1.25 ? false : rng() < .5; // 길쭉한 쪽을 자름
      if (stack) { const h1 = Math.round((h - G) * share); rec(x, y, w, h1, k, depth + 1); rec(x, y + h1 + G, w, h - h1 - G, m - k, depth + 1); }
      else { const w1 = Math.round((w - G) * share); rec(x, y, w1, h, k, depth + 1); rec(x + w1 + G, y, w - w1 - G, h, m - k, depth + 1); }
    };
    rec(X, Y, W, H, n, 0);
    const ok = out.every(([, , w, h]) => w >= MIN && h >= MIN && w / h < 3.2 && h / w < 3.2);
    if (ok || tryN === 59) { if (style === 'hero') out.sort((a, b) => b[2] * b[3] - a[2] * a[3]); return out; } // 큰 칸이 1번(가장 먼저 뜬 메시지)
  }
}
for (let n = 2; n <= GB_MAX; n++) {
  const L = GB_LAYOUTS[n] = GB_LAYOUTS[n] || {};
  if (n >= 4) L.hero = { name: '크게 하나 + 나머지', a: gbGenLayout(n, 'hero', 1) };
  if (n >= 5) L.even = { name: '고르게', a: gbGenLayout(n, 'even', 1) };
  L.mosaicA = { name: '크기 섞기 A', a: gbGenLayout(n, 'mosaic', 3) };
  L.mosaicB = { name: '크기 섞기 B', a: gbGenLayout(n, 'mosaic', 11) };
}
// 레이아웃 셔플: 켜 두면 일정 시간마다 새 '크기 섞기' 배치로 바뀜. 시각 기준으로 정해서 외벽·미리보기가 같은 배치를 그림
const GB_SHUFFLE_MS = 20000;
function gbShuffleLayout(n, side) { const k = Math.floor(Date.now() / GB_SHUFFLE_MS); return gbGenLayout(n, 'mosaic', k * 13 + (side === 'R' ? 7 : 1)); }
const GB_LAYOUT_DEFAULT = { 2: 'rows', 3: 'top1', 4: 'top1', 5: 'hero', 6: 'hero', 7: 'hero', 8: 'hero', 9: 'hero', 10: 'hero' };
function gbLayoutSel(cfg) { let sel = {}; try { sel = JSON.parse((cfg && cfg.wall_layout) || '{}') || {}; } catch (e) {}
  const out = {}; for (let n = 2; n <= GB_MAX; n++) out[n] = sel[n] && GB_LAYOUTS[n][sel[n]] ? sel[n] : GB_LAYOUT_DEFAULT[n]; return out; }

function supabaseRelay(url, key, staffKey) {
  const sb = window.supabase.createClient(url, key, { auth: { persistSession: false } });
  const BUCKET = 'guestbook';
  const paths = new Map(); // id → 저장소 경로 (목록 조회 때 기억)
  const toItem = (r) => ({ id: r.id, createdAt: Date.parse(r.created_at), status: r.status, mime: r.mime,
    message: r.message || '', side: r.side || '', rear: /(^|\/)r_/.test(r.path || ''), updatedAt: Date.parse(r.updated_at) || 0 });
  const fail = (e, fallback) => {
    const msg = (e && e.message) || fallback || '요청 실패';
    if (msg === 'unauthorized' && typeof gbStaffGate === 'function' && gbStaffGate.enabled) gbStaffGate(true); // 키가 틀리면 입력창
    throw new Error(msg);
  };
  return {
    mode: 'supabase',
    async upload(blob, mime, message, opt = {}) {
      const ext = mimeExt(mime);
      // 후면 카메라로 찍은 건 파일 이름 앞에 r_ → 외벽·콘솔에서 좌우 반전하지 않음
      const path = (mime.startsWith('image') ? 'p/' : 'v/') + (opt.rear ? 'r_' : '') + (crypto.randomUUID ? crypto.randomUUID() : Date.now() + '-' + Math.random().toString(36).slice(2)) + '.' + ext;
      const up = await sb.storage.from(BUCKET).upload(path, blob, { contentType: mime, upsert: false });
      if (up.error) fail(up.error, '업로드 실패');
      const ins = await sb.from('guestbook').insert({ path, mime, message: String(message || '').slice(0, 20) }).select('id').single();
      if (ins.error) { sb.storage.from(BUCKET).remove([path]); fail(ins.error, '접수 실패'); }
      return { ok: true, id: ins.data.id };
    },
    async list(status) {
      let q = sb.from('guestbook').select('*').order('created_at');
      if (status) q = q.in('status', String(status).split(','));
      const { data, error } = await q;
      if (error) fail(error);
      data.forEach(r => { if (r.path) paths.set(r.id, r.path); });
      return data.map(toItem);
    },
    async getFile(id) {
      let path = paths.get(id);
      if (!path) {
        const { data } = await sb.from('guestbook').select('path').eq('id', id).maybeSingle();
        path = data && data.path;
      }
      if (!path) throw new Error('파일 없음(이미 파기됨)');
      const r = await fetch(sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl, { cache: 'no-store' });
      if (!r.ok) throw new Error(r.status === 400 || r.status === 404 ? '파일 없음(이미 파기됨)' : '파일 받기 실패 (' + r.status + ')');
      // r.blob()으로 만든 파일은 송출이 끝나고 버려도 크롬이 메모리에서 놓아주지 않음(외벽 장시간 점검에서 메시지마다 약 1MB씩 쌓임)
      // → 내용을 한 번 읽어 새 Blob으로 만들면 다 쓴 뒤 제대로 정리됨
      return new Blob([await r.arrayBuffer()], { type: r.headers.get('content-type') || '' });
    },
    async setStatus(id, status, side = '') {
      const { data, error } = await sb.rpc('staff_set_status', { p_key: staffKey, p_id: id, p_status: status, p_side: side });
      if (error) fail(error);
      if (data) { paths.delete(id); await sb.storage.from(BUCKET).remove([data]); } // 즉시 파기
      return { ok: true };
    },
    async status(id) {
      const { data, error } = await sb.from('guestbook').select('id,status,side,created_at').eq('id', id).maybeSingle();
      if (error) fail(error);
      if (!data) throw new Error('없음');
      let position = 0;
      if (data.status === 'approved') {
        const c = await sb.from('guestbook').select('id', { count: 'exact', head: true })
          .eq('status', 'approved').lt('created_at', data.created_at);
        position = (c.count || 0) + 1;
      }
      return { ok: true, status: data.status, position, side: data.side };
    },
    // 운영 설정 (capture_mode: both | photo)
    async getConfig() {
      const { data, error } = await sb.from('app_config').select('k,v');
      if (error) return { ...DEFAULT_CONFIG };
      return Object.assign({ ...DEFAULT_CONFIG }, Object.fromEntries(data.map(r => [r.k, r.v])));
    },
    async setConfig(k, v) {
      const { error } = await sb.rpc('staff_set_config', { p_key: staffKey, p_k: k, p_v: v });
      if (error) fail(error);
      return { ok: true };
    },
    subscribeConfig(cb) {
      sb.channel('config-' + Math.random().toString(36).slice(2))
        .on('postgres_changes', { event: '*', schema: 'public', table: 'app_config' }, () => this.getConfig().then(cb))
        .subscribe();
      return true;
    },
    // 새 접수·상태 변경이 생기면 즉시 호출 (폴링 대신)
    subscribe(cb) {
      sb.channel('guestbook-' + Math.random().toString(36).slice(2))
        .on('postgres_changes', { event: '*', schema: 'public', table: 'guestbook' }, () => cb())
        .subscribe();
      return true;
    },
  };
}

function gasRelay(url) {
  const timeoutFetch = (u, opt = {}, ms = 60000) => {
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), ms);
    return fetch(u, { ...opt, signal: ac.signal }).finally(() => clearTimeout(t));
  };
  const get = async (params) => {
    const r = await timeoutFetch(url + '?' + new URLSearchParams(params));
    const j = await r.json();
    if (!j.ok) throw new Error(j.error || '요청 실패');
    return j;
  };
  // Content-Type text/plain = 사전요청(preflight) 없는 단순 요청 → Apps Script와 호환
  const post = async (body) => {
    const r = await timeoutFetch(url, { method: 'POST', body: JSON.stringify(body) });
    const j = await r.json();
    if (!j.ok) throw new Error(j.error || '요청 실패');
    return j;
  };
  return {
    mode: 'apps-script',
    async upload(blob, mime, message) {
      const data = await blobToBase64(blob);
      return post({ action: 'upload', mime, message, data });
    },
    async list(status) { return (await get({ action: 'list', status })).items; },
    async getFile(id) {
      const j = await get({ action: 'file', id });
      return (await fetch(`data:${j.mime};base64,${j.data}`)).blob();
    },
    setStatus(id, status, side = '') { return post({ action: 'setStatus', id, status, side }); },
    status(id) { return get({ action: 'status', id }); },
    async getConfig() { return { ...DEFAULT_CONFIG }; },
    async setConfig() { throw new Error('Apps Script 모드에서는 사진 전용 전환을 지원하지 않아요'); },
  };
}

function localRelay() {
  const dbp = new Promise((res, rej) => {
    const r = indexedDB.open('woori-guestbook-demo', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('items', { keyPath: 'id' });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  const rq = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const store = async (mode) => (await dbp).transaction('items', mode).objectStore('items');
  const all = async () => rq((await store('readonly')).getAll());
  return {
    mode: 'local',
    async upload(blob, mime, message, opt = {}) {
      const id = Math.random().toString(36).slice(2, 10);
      const now = Date.now();
      await rq((await store('readwrite')).put({ id, createdAt: now, status: 'pending', blob, mime, message: String(message || '').slice(0, 20), side: '', rear: !!opt.rear, updatedAt: now }));
      return { ok: true, id };
    },
    async list(status) {
      return (await all()).filter(x => !status || String(status).split(',').includes(x.status))
        .sort((a, b) => a.createdAt - b.createdAt)
        .map(({ blob, ...rest }) => rest);
    },
    async getFile(id) {
      const it = await rq((await store('readonly')).get(id));
      if (!it || !it.blob) throw new Error('파일 없음(이미 파기됨)');
      return it.blob;
    },
    async setStatus(id, status, side = '') {
      const it = await rq((await store('readonly')).get(id));
      if (!it) return { ok: false };
      it.status = status; it.updatedAt = Date.now();
      if (side) it.side = side;
      if (status === 'rejected' || status === 'played') { delete it.blob; it.message = ''; } // 즉시 파기
      await rq((await store('readwrite')).put(it));
      return { ok: true };
    },
    async status(id) {
      const items = await all();
      const me = items.find(x => x.id === id);
      if (!me) throw new Error('없음');
      const position = me.status === 'approved'
        ? items.filter(x => x.status === 'approved' && x.createdAt < me.createdAt).length + 1 : 0;
      return { ok: true, status: me.status, position, side: me.side };
    },
    async getConfig() { try { return Object.assign({ ...DEFAULT_CONFIG }, JSON.parse(localStorage.getItem('woori-gb-config') || '{}')); } catch (e) { return { ...DEFAULT_CONFIG }; } },
    async setConfig(k, v) { const c = await this.getConfig(); c[k] = v; localStorage.setItem('woori-gb-config', JSON.stringify(c)); return { ok: true }; },
    subscribeConfig(cb) { addEventListener('storage', (e) => { if (e.key === 'woori-gb-config') this.getConfig().then(cb); }); return true; },
  };
}

const GB_BUILD = '__BUILD__'; // 빌드 버전 (build_repo.py가 '월일-시분'으로 채움) — 콘솔이 외벽 화면 버전과 비교
// 새 버전 자동 반영: 1분마다 이 페이지의 최신 파일을 캐시 없이 받아 버전이 바뀌었으면 새로고침 (외벽·콘솔 전용)
// 외벽은 새로고침해도 떠 있던 메시지를 그대로 이어서 띄우므로 안전. 받아 둔 최신 파일이 브라우저 캐시를 갱신해서 새로고침하면 바로 새 버전
function gbAutoUpdate(ms = 60000) {
  if (location.protocol === 'file:' || GB_BUILD.startsWith('__')) return;
  setInterval(async () => {
    try {
      const r = await fetch(location.pathname, { cache: 'reload' }); if (!r.ok) return;
      const m = (await r.text()).match(/const GB_BUILD = '(\d{4}-\d{4})'/);
      if (m && m[1] !== GB_BUILD) location.reload();
    } catch (e) {}
  }, ms);
}
const DEFAULT_CONFIG = { capture_mode: 'both', review_mode: 'on', wall_multi: '1', wall_layout: '{}', wall_hold: '10', wall_pin: '[]', wall_shuffle: 'off', wall_test: 'off' }; // review_mode: on(검수) | off(검수 없이 바로 송출)
// 외벽에 머무는 시간 (검수 콘솔 「머무는 시간」): '10' · '30' · '60'초, 'keep' = 계속 (다음 사람이 기다릴 때만 가장 오래된 것부터 교대)
const GB_HOLDS = { '10': '10초', '30': '30초', '60': '1분', keep: '계속' };
function gbHold(cfg) { const v = String((cfg && cfg.wall_hold) || '10'); return GB_HOLDS[v] ? v : '10'; }
// 고정(📌)된 메시지 id 목록: 머무는 시간과 상관없이 스태프가 내릴 때까지 외벽에 남음
function gbPins(cfg) { try { const a = JSON.parse((cfg && cfg.wall_pin) || '[]'); return Array.isArray(a) ? a.map(String) : []; } catch (e) { return []; } }
function mimeExt(m) { return m.includes('mp4') ? 'mp4' : m.includes('webm') ? 'webm' : m.includes('png') ? 'png' : m.includes('webp') ? 'webp' : m.includes('jpeg') || m.includes('jpg') ? 'jpg' : 'bin'; }

function blobToBase64(blob) {
  return new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => res(String(fr.result).split(',')[1]);
    fr.onerror = () => rej(fr.error);
    fr.readAsDataURL(blob);
  });
}

// ===== 스태프 키 입력창 (콘솔·송출 PC) =====
// 키가 없거나 틀리면(unauthorized) 화면에 입력창을 띄우고, 맞는 키를 받으면 이 브라우저에 저장한 뒤 새로고침
// 키 확인은 없는 id로 staff_set_status를 불러서 판단: 'unauthorized'면 틀린 키, 그 밖의 오류(없음)면 맞는 키 — 데이터는 바뀌지 않음
async function gbCheckStaffKey(k) {
  if (!USE_SB) return true;
  const sb = gbCheckStaffKey.sb || (gbCheckStaffKey.sb = window.supabase.createClient(SB_URL, SB_KEY, { auth: { persistSession: false, storageKey: 'gb-keycheck' } }));
  const { error } = await sb.rpc('staff_set_status', { p_key: k, p_id: '__keycheck__', p_status: 'pending', p_side: '' });
  return !(error && error.message === 'unauthorized');
}
async function gbStaffGate(force) {
  gbStaffGate.enabled = true;
  if (!USE_SB || document.getElementById('gbKeyGate')) return;
  if (!force && STAFF_KEY && await gbCheckStaffKey(STAFF_KEY).catch(() => true)) {
    if (QS.has('key')) { const u = new URL(location.href); u.searchParams.delete('key'); history.replaceState(null, '', u); } // 주소창에서 키 숨김
    return;
  }
  // 저장해 둔 키가 틀렸는데 기본 키가 따로 있으면, 저장 키를 지우고 기본 키로 다시 열기
  if (!QS.has('key') && STAFF_KEY && STAFF_KEY !== STAFF_KEY_DEFAULT && STAFF_KEY_DEFAULT) {
    try { localStorage.removeItem(STAFF_KEY_LS); } catch (e) {} location.reload(); return;
  }
  const g = document.createElement('div'); g.id = 'gbKeyGate';
  g.style.cssText = 'position:fixed;inset:0;z-index:99999;display:grid;place-items:center;background:rgba(10,26,51,.72);backdrop-filter:blur(6px);font-family:-apple-system,"Malgun Gothic",sans-serif';
  g.innerHTML = `<form style="background:#fff;border-radius:20px;padding:32px 36px;width:min(420px,90vw);box-shadow:0 30px 80px rgba(0,0,0,.35);text-align:center">
    <div style="font-size:22px;font-weight:800;color:#0a1a33;margin-bottom:8px">스태프 키 입력</div>
    <div style="font-size:14px;color:#5a6b80;line-height:1.5;margin-bottom:18px">승인·반려·송출에 필요한 키예요.<br>한 번 입력하면 이 PC에 저장돼요.</div>
    <input name="k" autocomplete="off" spellcheck="false" placeholder="스태프 키" style="width:100%;box-sizing:border-box;font-size:18px;padding:12px 14px;border:2px solid #cfe0f5;border-radius:12px;outline:none;text-align:center;letter-spacing:.05em">
    <div data-msg style="min-height:20px;font-size:13px;color:#e5484d;margin:10px 0 6px"></div>
    <button style="width:100%;font-size:17px;font-weight:700;color:#fff;border:0;border-radius:999px;padding:13px;background:linear-gradient(90deg,#5aaefb,#3b74f2);cursor:pointer">확인</button>
  </form>`;
  document.body.appendChild(g);
  const f = g.querySelector('form'), inp = f.k, msg = g.querySelector('[data-msg]');
  if (force || STAFF_KEY) msg.textContent = STAFF_KEY ? '저장된 키가 맞지 않아요. 다시 입력해 주세요.' : '';
  inp.addEventListener('keydown', e => e.stopPropagation()); // 화면 단축키(A·R·F 등)가 입력을 가로채지 않게
  setTimeout(() => inp.focus(), 50);
  f.addEventListener('submit', async e => {
    e.preventDefault();
    const k = inp.value.trim(); if (!k) return;
    msg.style.color = '#5a6b80'; msg.textContent = '확인 중…';
    let ok = false; try { ok = await gbCheckStaffKey(k); } catch (err) { msg.style.color = '#e5484d'; msg.textContent = '서버에 연결할 수 없어요: ' + err.message; return; }
    if (!ok) { msg.style.color = '#e5484d'; msg.textContent = '키가 맞지 않아요.'; inp.select(); return; }
    try { localStorage.setItem(STAFF_KEY_LS, k); } catch (err) {}
    const u = new URL(location.href); u.searchParams.delete('key'); location.replace(u); // 저장한 키로 다시 열기
  });
}
