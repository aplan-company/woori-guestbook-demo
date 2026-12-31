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

const GB_MAX = 10; // 벽 한 면에 함께 띄우는 풍등 최대 개수 (가운데 큰 풍등 1 + 자리 잡은 풍등 9)
// ===== 좌·우 외벽 배정: 승인되는 순간 정해서 관객 폰에 「왼쪽/오른쪽 외벽」을 미리 안내 =====
// 기다리는 풍등이 적은 벽으로, 같으면 직전과 반대 벽으로 번갈아. QR 안내가 나오는 왼쪽 벽은 되도록 비워 둠
// items: 지금 승인 대기(approved)·송출 중(playing)인 목록 {side, status, updatedAt}
function gbNextSide(items, cfg) {
  const qr = gbQr(cfg), only = gbLampWall(cfg); if (only) return only; // 한쪽 벽에만 띄우기로 고른 동안에는 그 벽에만
  const wait = { L: 0, R: 0 }, on = { L: 0, R: 0 }; let last = null;
  for (const x of items) if (x.side === 'L' || x.side === 'R') {
    (x.status === 'approved' ? wait : on)[x.side]++;
    if (!last || (x.updatedAt || 0) >= (last.updatedAt || 0)) last = x;
  }
  if (qr === 'auto' && !wait.L && !on.L && !wait.R) return 'R'; // 왼쪽 벽에 QR 안내가 떠 있고 오른쪽이 밀리지 않으면 QR을 그대로 둠
  if (wait.L !== wait.R) return wait.L < wait.R ? 'L' : 'R';
  return last && last.side === 'L' ? 'R' : 'L';
}
// 벽마다 나올 화면 (검수 콘솔 「벽마다 나올 화면」, 설정 키 wall_qr):
// on(왼쪽 QR · 오른쪽 풍등) · right(왼쪽 풍등 · 오른쪽 QR) · off(양쪽 풍등) · auto(왼쪽 벽이 비면 QR, 풍등이 밀리면 양쪽)
function gbWallQr(cfg) { const v = cfg && cfg.wall_qr; return ['on', 'right', 'off'].includes(v) ? v : 'auto'; }
function gbLampWall(cfg) { return { on: 'R', right: 'L' }[gbWallQr(cfg)] || ''; } // 풍등을 한쪽 벽에만 띄울 때 그 벽. 접수를 닫아도 유지
function gbQr(cfg) { return cfg && cfg.intake === 'closed' ? 'off' : gbWallQr(cfg); } // 접수를 닫으면 QR은 어디에도 표시하지 않음
function gbQrWall(cfg) { return { on: 'L', auto: 'L', right: 'R' }[gbQr(cfg)] || ''; } // QR 안내가 나오는 벽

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
      const { data, error } = await sb.from('guestbook').select('id,status,side,created_at,updated_at').eq('id', id).maybeSingle();
      if (error) fail(error);
      if (!data) throw new Error('없음');
      let position = 0;
      if (data.status === 'approved') {
        let q = sb.from('guestbook').select('id', { count: 'exact', head: true }).eq('status', 'approved').lt('created_at', data.created_at);
        if (data.side) q = q.eq('side', data.side); // 벽마다 따로 나오므로 같은 벽에서 앞에 있는 수만 셈
        position = ((await q).count || 0) + 1;
      }
      return { ok: true, status: data.status, position, side: data.side, updatedAt: Date.parse(data.updated_at) || 0 };
    },
    // 운영 설정 (capture_mode: both | photo)
    async getConfig() {
      const { data, error } = await sb.from('app_config').select('k,v');
      if (error) fail(error); // 잠깐 끊겼을 때 기본값을 돌려주면 외벽이 「10초」로 알고 떠 있던 풍등을 모두 내렸음 → 실패로 알리고 쓰던 설정을 그대로 유지
      return Object.assign({ ...DEFAULT_CONFIG }, Object.fromEntries(data.map(r => [r.k, r.v])));
    },
    async setConfig(k, v) {
      const { error } = await sb.rpc('staff_set_config', { p_key: staffKey, p_k: k, p_v: v });
      if (error) fail(error);
      return { ok: true };
    },
    subscribeConfig(cb) {
      sb.channel('config-' + Math.random().toString(36).slice(2))
        .on('postgres_changes', { event: '*', schema: 'public', table: 'app_config' }, () => this.getConfig().then(cb).catch(() => {}))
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
        ? items.filter(x => x.status === 'approved' && x.createdAt < me.createdAt && (!me.side || x.side === me.side)).length + 1 : 0;
      return { ok: true, status: me.status, position, side: me.side, updatedAt: me.updatedAt };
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
      const r = await fetch(location.href, { cache: 'reload' }); // 주소 뒤 ?facade 등까지 같아야 새로고침했을 때 새 파일이 나옴(다르면 새로고침이 되풀이됨)
      if (!r.ok) return;
      const m = (await r.text()).match(/const GB_BUILD = '(\d{4}-\d{4})'/);
      if (m && m[1] !== GB_BUILD) location.reload();
    } catch (e) {}
  }, ms);
}
const DEFAULT_CONFIG = { capture_mode: 'both', review_mode: 'on', intake: 'open', wall_multi: '10', wall_hold: '10', wall_pin: '[]', wall_qr: 'auto', wall_test: 'off', wall_mode: 'lantern' };
// review_mode: on(검수) | off(검수 없이 바로 송출) · intake: open(접수 중) | closed(새 접수 마감, 이미 받은 풍등은 계속 송출)
// 가운데에 크게 머무는 시간 (검수 콘솔 「머무는 시간」): '5'(대기가 많을 때) · '10' · '30' · '60'초, 'keep' = 다음 풍등이 올 때까지 계속
const GB_HOLDS = { '5': '5초', '10': '10초', '30': '30초', '60': '1분', keep: '계속' };
function gbHold(cfg) { const v = String((cfg && cfg.wall_hold) || '10'); return GB_HOLDS[v] ? v : '10'; }
// 고정(📌)된 풍등 id 목록: 작아져서 뒤로 간 뒤에도 스태프가 내릴 때까지 외벽에 남음
function gbPins(cfg) { try { const a = JSON.parse((cfg && cfg.wall_pin) || '[]'); return Array.isArray(a) ? a.map(String) : []; } catch (e) { return []; } }
// ===== 외벽 화면 전환: wall_mode = 'lantern'(풍등 체험) | 'video:all'(행사 영상 순서대로 반복) | 'video:<id>'(그 영상만 반복) =====
// 행사 영상 파일은 서버나 저장소에 올리지 않고 송출 PC 브라우저(IndexedDB)에만 보관. 설정에는 임의 id와 길이만 남기고 파일 이름은 남기지 않음
function gbWallMode(cfg) { const m = /^video:(\w+)$/.exec((cfg && cfg.wall_mode) || ''); return m ? m[1] : ''; } // '' = 풍등 체험
const GbVideos = {
  db() { return this._db || (this._db = new Promise((res, rej) => { const r = indexedDB.open('woori-event-video', 1); r.onupgradeneeded = () => r.result.createObjectStore('v', { keyPath: 'id' }); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); })); },
  async tx(mode, fn) { const t = (await this.db()).transaction('v', mode), r = fn(t.objectStore('v')); return new Promise((res, rej) => { t.oncomplete = () => res(r && r.result); t.onerror = t.onabort = () => rej(t.error || new Error('저장 실패')); }); },
  async list() { return ((await this.tx('readonly', s => s.getAll())) || []).sort((a, b) => a.order - b.order); }, // {id, name, blob, dur, w, h, fit, logo, order}
  put(v) { return this.tx('readwrite', s => s.put(v)); },
  del(id) { return this.tx('readwrite', s => s.delete(id)); },
};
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
  g.style.cssText = 'position:fixed;inset:0;z-index:99999;display:grid;place-items:center;background:rgba(8,5,3,.78);backdrop-filter:blur(6px);font-family:-apple-system,"Malgun Gothic",sans-serif';
  g.innerHTML = `<form style="background:#1d140d;border:1px solid rgba(255,200,110,.3);border-radius:20px;padding:32px 36px;width:min(420px,90vw);box-shadow:0 30px 80px rgba(0,0,0,.35);text-align:center">
    <div style="font-size:22px;font-weight:800;color:#ffd68a;margin-bottom:8px">스태프 키 입력</div>
    <div style="font-size:14px;color:#d9c8a8;line-height:1.5;margin-bottom:18px">승인·반려·송출에 필요한 키예요.<br>한 번 입력하면 이 PC에 저장돼요.</div>
    <input name="k" autocomplete="off" spellcheck="false" placeholder="스태프 키" style="width:100%;box-sizing:border-box;font-size:18px;padding:12px 14px;border:2px solid rgba(255,200,110,.4);background:#0e0906;color:#fff6e4;border-radius:12px;outline:none;text-align:center;letter-spacing:.05em">
    <div data-msg style="min-height:20px;font-size:13px;color:#ff8a6a;margin:10px 0 6px"></div>
    <button style="width:100%;font-size:17px;font-weight:700;color:#2b1704;border:0;border-radius:999px;padding:13px;background:linear-gradient(#ffd27a,#f6a93b);cursor:pointer">확인</button>
  </form>`;
  document.body.appendChild(g);
  const f = g.querySelector('form'), inp = f.k, msg = g.querySelector('[data-msg]');
  if (force || STAFF_KEY) msg.textContent = STAFF_KEY ? '저장된 키가 맞지 않아요. 다시 입력해 주세요.' : '';
  inp.addEventListener('keydown', e => e.stopPropagation()); // 화면 단축키(A·R·F 등)가 입력을 가로채지 않게
  setTimeout(() => inp.focus(), 50);
  f.addEventListener('submit', async e => {
    e.preventDefault();
    const k = inp.value.trim(); if (!k) return;
    msg.style.color = '#d9c8a8'; msg.textContent = '확인 중…';
    let ok = false; try { ok = await gbCheckStaffKey(k); } catch (err) { msg.style.color = '#ff8a6a'; msg.textContent = '서버에 연결할 수 없어요: ' + err.message; return; }
    if (!ok) { msg.style.color = '#ff8a6a'; msg.textContent = '키가 맞지 않아요.'; inp.select(); return; }
    try { localStorage.setItem(STAFF_KEY_LS, k); } catch (err) {}
    const u = new URL(location.href); u.searchParams.delete('key'); location.replace(u); // 저장한 키로 다시 열기
  });
}
