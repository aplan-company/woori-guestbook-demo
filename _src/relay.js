// ===== 중간지점(Relay) 연결 — 세 파일 공통 =====
// ENDPOINT가 비어 있으면 '로컬 데모 모드'(같은 PC 같은 브라우저의 탭끼리 IndexedDB로 주고받음)
// 우선순위: ?api=(Apps Script) → Supabase(SB_URL·SB_KEY 설정 시) → 로컬 데모(localhost 또는 ?local)
const QS = new URLSearchParams(location.search);
const API = QS.get('api') || ENDPOINT;
const STAFF_KEY = QS.get('key') || '';   // 콘솔·송출 PC 전용 (승인·반려·송출 권한)
const LOCAL_OK = QS.has('local') || location.protocol === 'file:' || ['localhost', '127.0.0.1'].includes(location.hostname);
const USE_SB = !API && !QS.has('local') && typeof SB_URL !== 'undefined' && SB_URL && SB_KEY && window.supabase;
const Relay = API ? gasRelay(API) : USE_SB ? supabaseRelay(SB_URL, SB_KEY, STAFF_KEY) : (LOCAL_OK ? localRelay() : null);
const RELAY_KEY = API || (USE_SB ? SB_URL : 'local'); // 접수 기록이 어느 중간지점 것인지 구분

// ===== 동시 송출 창 배치 후보 (검수 콘솔에서 고르고, 외벽이 그대로 사용) =====
// 벽 한 면 1080×1920 중 하단 브랜드 위 영역(24,24 ~ 1056,1690)을 겹침 없이 빈틈없이 채움. 각 칸 [x, y, w, h]
const GB_LAYOUTS = (() => {
  const X = 24, Y = 24, W = 1032, H = 1666, G = 20, hw = (W - G) / 2, hh = (H - G) / 2;
  const r = (x, y, w, h) => [X + x, Y + y, w, h];
  const rows = n => Array.from({ length: n }, (_, i) => r(0, i * (H + G) / n, W, (H - (n - 1) * G) / n));
  return {
    1: { full: { name: '한 칸', a: [r(0, 0, W, H)] } },
    2: {
      rows:    { name: '위 · 아래', a: rows(2) },
      cols:    { name: '좌 · 우', a: [r(0, 0, hw, H), r(hw + G, 0, hw, H)] },
      bigtop:  { name: '위가 크게', a: [r(0, 0, W, 1030), r(0, 1050, W, H - 1050)] },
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
      brick:   { name: '벽돌 엇갈림', a: [r(0, 0, hw, 920), r(0, 940, hw, H - 940), r(hw + G, 0, hw, H - 940), r(hw + G, H - 920, hw, 920)] },
      stack:   { name: '가로 띠 4단', a: rows(4) },
    },
  };
})();
const GB_LAYOUT_DEFAULT = { 2: 'rows', 3: 'top1', 4: 'grid' };
function gbLayoutSel(cfg) { let sel = {}; try { sel = JSON.parse((cfg && cfg.wall_layout) || '{}') || {}; } catch (e) {} 
  const out = {}; for (const n of [2, 3, 4]) out[n] = sel[n] && GB_LAYOUTS[n][sel[n]] ? sel[n] : GB_LAYOUT_DEFAULT[n]; return out; }

function supabaseRelay(url, key, staffKey) {
  const sb = window.supabase.createClient(url, key, { auth: { persistSession: false } });
  const BUCKET = 'guestbook';
  const paths = new Map(); // id → 저장소 경로 (목록 조회 때 기억)
  const toItem = (r) => ({ id: r.id, createdAt: Date.parse(r.created_at), status: r.status, mime: r.mime,
    message: r.message || '', side: r.side || '' });
  const fail = (e, fallback) => { throw new Error((e && e.message) || fallback || '요청 실패'); };
  return {
    mode: 'supabase',
    async upload(blob, mime, message) {
      const ext = mimeExt(mime);
      const path = (mime.startsWith('image') ? 'p/' : 'v/') + (crypto.randomUUID ? crypto.randomUUID() : Date.now() + '-' + Math.random().toString(36).slice(2)) + '.' + ext;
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
      if (!r.ok) throw new Error('파일 없음(이미 파기됨)');
      return r.blob();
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
    async upload(blob, mime, message) {
      const id = Math.random().toString(36).slice(2, 10);
      const now = Date.now();
      await rq((await store('readwrite')).put({ id, createdAt: now, status: 'pending', blob, mime, message: String(message || '').slice(0, 20), side: '', updatedAt: now }));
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

const DEFAULT_CONFIG = { capture_mode: 'both', review_mode: 'on', wall_multi: '1', wall_layout: '{}' }; // review_mode: on(검수) | off(검수 없이 바로 송출)
function mimeExt(m) { return m.includes('mp4') ? 'mp4' : m.includes('webm') ? 'webm' : m.includes('png') ? 'png' : m.includes('webp') ? 'webp' : m.includes('jpeg') || m.includes('jpg') ? 'jpg' : 'bin'; }

function blobToBase64(blob) {
  return new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => res(String(fr.result).split(',')[1]);
    fr.onerror = () => rej(fr.error);
    fr.readAsDataURL(blob);
  });
}
