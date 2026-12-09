// 모의 Supabase 서버 (방명록 앱이 쓰는 부분만): PostgREST · RPC · Storage · Realtime(postgres_changes)
// + 무료 플랜 한도 흉내(Realtime 동시 연결 200, 초당 메시지 100 → 넘으면 모든 연결을 끊음)
// + 정적 파일 서버(저장소 html, SB_URL을 이 서버로 바꿔서 제공)
// 사용: node mock-supabase.js <repoDir> [apiPort=54321] [staticPort=8080]
const http = require('http'), fs = require('fs'), path = require('path');
const { WebSocketServer } = require('ws');
const REPO = process.argv[2] || path.join(__dirname, '../..');
const API_PORT = +(process.argv[3] || 54321), STATIC_PORT = +(process.argv[4] || 8080);
const LAT = +(process.env.LAT_MS || 80);           // 요청당 지연(서울↔Supabase 대략)
const LIMIT_CONN = +(process.env.LIMIT_CONN || 200);
const LIMIT_MPS = +(process.env.LIMIT_MPS || 100);
const ENFORCE = process.env.ENFORCE !== '0';
const STAFF = '19c3a27e8622bcf1';
const LOG = process.env.LOG || path.join(__dirname, 'out/mock-metrics.jsonl');

// ---- 데이터
const rows = new Map();      // id → row
const files = new Map();     // path → {size, mime, buf}
const config = new Map([['capture_mode', 'both']]);
let seq = 0;
const now = () => new Date().toISOString();

// ---- 계측
const M = {
  t0: Date.now(), req: {}, egress: 0, egressFiles: 0, egressRest: 0, egressRt: 0, ingress: 0,
  storageNow: 0, storagePeak: 0, rowsTotal: 0, rtConnNow: 0, rtConnPeak: 0, rtRefused: 0, rtMsgOut: 0, rtMsgIn: 0,
  rtMpsPeak: 0, tenantEventsDisconnects: 0, uploadsOk: 0, uploadsFail: 0, maxRowsTruncated: 0,
};
const bump = (k, n = 1) => { M.req[k] = (M.req[k] || 0) + n; };
let secMsgs = 0, secReq = 0, reqPeak = 0;
const win = { msgs: [], req: [] };
setInterval(() => {
  M.rtMpsPeak = Math.max(M.rtMpsPeak, secMsgs); reqPeak = Math.max(reqPeak, secReq);
  win.msgs.push(secMsgs); win.req.push(secReq);
  if (ENFORCE && secMsgs > LIMIT_MPS) { // 무료 플랜: 초당 메시지 초과 → tenant_events 로 모든 연결 끊김
    M.tenantEventsDisconnects++;
    for (const c of sockets) { try { c.ws.close(1011, 'tenant_events'); } catch (e) {} }
  }
  secMsgs = 0; secReq = 0;
}, 1000);
function snapshot() {
  const st = { pending: 0, approved: 0, playing: 0, played: 0, rejected: 0 };
  for (const r of rows.values()) st[r.status]++;
  return { t: Math.round((Date.now() - M.t0) / 1000), ...M, reqPeak, status: st,
    msgs10: win.msgs.slice(-10), req10: win.req.slice(-10) };
}
setInterval(() => { fs.appendFileSync(LOG, JSON.stringify(snapshot()) + '\n'); }, 10000);

// ---- Realtime (Phoenix v2 JSON 배열)
const sockets = new Set();
let pcId = 1000;
function rtSend(c, arr) { const s = JSON.stringify(arr); try { c.ws.send(s); M.egressRt += s.length; M.egress += s.length; } catch (e) {} }
function broadcast(table, type, record, old) {
  const commit_timestamp = now();
  for (const c of sockets) for (const [topic, ch] of c.channels) for (const b of ch.binds) {
    if (b.table !== table) continue;
    rtSend(c, [ch.joinRef, null, topic, 'postgres_changes', { ids: [b.id], data: { schema: 'public', table, commit_timestamp, type, record, old_record: old || {}, columns: [], errors: null } }]);
    M.rtMsgOut++; secMsgs++;
  }
}
function setupWs(server) {
  const wss = new WebSocketServer({ server, path: '/realtime/v1/websocket' });
  wss.on('connection', ws => {
    const c = { ws, channels: new Map() };
    if (ENFORCE && sockets.size >= LIMIT_CONN) { // 무료 플랜: 동시 연결 초과 → 참여 거절
      M.rtRefused++; c.refused = true;
    }
    sockets.add(c); M.rtConnNow = [...sockets].filter(x => !x.refused).length; M.rtConnPeak = Math.max(M.rtConnPeak, M.rtConnNow);
    ws.on('message', data => {
      let m; try { m = JSON.parse(data.toString()); } catch (e) { return; }
      const [joinRef, ref, topic, event, payload] = m; M.rtMsgIn++; secMsgs++;
      if (event === 'heartbeat') return rtSend(c, [null, ref, 'phoenix', 'phx_reply', { status: 'ok', response: {} }]);
      if (event === 'phx_join') {
        if (c.refused) return rtSend(c, [joinRef, ref, topic, 'phx_reply', { status: 'error', response: { reason: 'too_many_connections' } }]);
        const pcs = (payload && payload.config && payload.config.postgres_changes) || [];
        const binds = pcs.map(p => ({ ...p, id: ++pcId }));
        c.channels.set(topic, { joinRef, binds });
        return rtSend(c, [joinRef, ref, topic, 'phx_reply', { status: 'ok', response: { postgres_changes: binds.map(b => ({ id: b.id, event: b.event, schema: b.schema, table: b.table, filter: b.filter })) } }]);
      }
      if (event === 'phx_leave') { c.channels.delete(topic); return rtSend(c, [joinRef, ref, topic, 'phx_reply', { status: 'ok', response: {} }]); }
      if (ref) rtSend(c, [joinRef, ref, topic, 'phx_reply', { status: 'ok', response: {} }]);
    });
    ws.on('close', () => { sockets.delete(c); M.rtConnNow = [...sockets].filter(x => !x.refused).length; });
    ws.on('error', () => {});
  });
}

// ---- REST
const MAX_ROWS = 1000; // Supabase 기본 PostgREST 최대 행 수
function parseFilters(sp) {
  const f = [];
  for (const [k, v] of sp) {
    if (['select', 'order', 'limit', 'offset', 'columns', 'on_conflict'].includes(k)) continue;
    const [op, ...rest] = v.split('.'); const val = rest.join('.');
    f.push(r => {
      const x = r[k];
      if (op === 'eq') return String(x) === val;
      if (op === 'in') return val.replace(/^\(|\)$/g, '').split(',').map(s => s.replace(/^"|"$/g, '')).includes(String(x));
      if (op === 'lt') return String(x) < val;
      return true;
    });
  }
  return f;
}
function project(r, sel) { if (!sel || sel === '*') return r; const o = {}; for (const k of sel.split(',')) o[k] = r[k]; return o; }
function send(res, code, body, headers = {}) {
  const s = body === undefined ? '' : typeof body === 'string' ? body : JSON.stringify(body);
  M.egress += s.length; M.egressRest += s.length;
  res.writeHead(code, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Access-Control-Expose-Headers': 'Content-Range', ...headers });
  res.end(s);
}
function readBody(req) { return new Promise(r => { const ch = []; req.on('data', d => ch.push(d)); req.on('end', () => r(Buffer.concat(ch))); }); }
function multipartFile(buf, ct) { // storage-js는 Blob을 FormData로 보냄: 파일 부분 크기만 대략 계산
  const m = /boundary=(.+)$/.exec(ct || ''); if (!m) return buf;
  const b = Buffer.from('--' + m[1]); let i = buf.indexOf(b), best = buf;
  while (i >= 0) { const j = buf.indexOf(b, i + b.length); if (j < 0) break; const part = buf.subarray(i + b.length, j); const h = part.indexOf('\r\n\r\n');
    const head = part.subarray(0, h).toString(); const body = part.subarray(h + 4, part.length - 2);
    if (/filename=|Content-Type/i.test(head) && body.length > 64) best = body; i = j; }
  return best;
}

async function handle(req, res) {
  secReq++;
  const u = new URL(req.url, 'http://x'), p = u.pathname;
  if (req.method === 'OPTIONS') { res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*', 'Access-Control-Max-Age': '86400' }); return res.end(); }
  if (p === '/__metrics') return send(res, 200, snapshot());
  if (p === '/__config') return send(res, 200, Object.fromEntries(config));
  const body = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) ? await readBody(req) : Buffer.alloc(0);
  M.ingress += body.length;
  await new Promise(r => setTimeout(r, LAT));
  const accept = req.headers['accept'] || '', single = accept.includes('vnd.pgrst.object');
  // Storage
  let m;
  if ((m = /^\/storage\/v1\/object\/public\/guestbook\/(.+)$/.exec(p)) && req.method === 'GET') {
    bump('file_get'); const f = files.get(decodeURIComponent(m[1]));
    if (!f) return send(res, 400, { error: 'not_found' });
    M.egress += f.size; M.egressFiles += f.size;
    res.writeHead(200, { 'Content-Type': f.mime, 'Access-Control-Allow-Origin': '*', 'Content-Length': f.buf.length }); return res.end(f.buf);
  }
  if ((m = /^\/storage\/v1\/object\/guestbook\/(.+)$/.exec(p)) && req.method === 'POST') {
    bump('file_upload'); const fb = multipartFile(body, req.headers['content-type']); const key = decodeURIComponent(m[1]);
    if (fb.length > 10485760) { M.uploadsFail++; return send(res, 413, { statusCode: '413', error: 'Payload too large', message: 'The object exceeded the maximum allowed size' }); }
    files.set(key, { size: fb.length, mime: ({jpg:"image/jpeg",webm:"video/webm",mp4:"video/mp4",png:"image/png",webp:"image/webp"})[key.split(".").pop()] || "application/octet-stream", buf: Buffer.from(fb) });
    M.storageNow += fb.length; M.storagePeak = Math.max(M.storagePeak, M.storageNow);
    return send(res, 200, { Key: 'guestbook/' + key, Id: key });
  }
  if (p === '/storage/v1/object/guestbook' && req.method === 'DELETE') {
    bump('file_remove'); let j = {}; try { j = JSON.parse(body.toString()); } catch (e) {}
    const out = []; for (const k of j.prefixes || []) { const f = files.get(k); if (f) { M.storageNow -= f.size; files.delete(k); out.push({ name: k }); } }
    return send(res, 200, out);
  }
  // RPC
  if (p === '/rest/v1/rpc/staff_set_status') {
    bump('rpc_set_status'); const a = JSON.parse(body.toString() || '{}');
    if (a.p_key !== STAFF) return send(res, 400, { code: 'P0001', message: 'unauthorized' });
    const r = rows.get(a.p_id); if (!r) return send(res, 400, { code: 'P0001', message: '없음' });
    const old = { ...r }; let ret = null;
    r.status = a.p_status; if (a.p_side) r.side = a.p_side; r.updated_at = now();
    if (['rejected', 'played'].includes(a.p_status)) { ret = r.path; r.path = null; r.message = ''; }
    broadcast('guestbook', 'UPDATE', { ...r }, { id: r.id });
    return send(res, 200, JSON.stringify(ret));
  }
  if (p === '/rest/v1/rpc/staff_set_config') {
    bump('rpc_set_config:' + (JSON.parse(body.toString() || '{}').p_k || '')); const a = JSON.parse(body.toString() || '{}');
    if (a.p_key !== STAFF) return send(res, 400, { code: 'P0001', message: 'unauthorized' });
    const had = config.has(a.p_k); config.set(a.p_k, a.p_v);
    broadcast('app_config', had ? 'UPDATE' : 'INSERT', { k: a.p_k, v: a.p_v, updated_at: now() }, { k: a.p_k });
    return send(res, 204);
  }
  if (p === '/rest/v1/app_config' && req.method === 'GET') {
    bump('config_get'); return send(res, 200, [...config].map(([k, v]) => ({ k, v })));
  }
  if (p === '/rest/v1/guestbook') {
    if (req.method === 'POST') {
      bump('row_insert'); const a = JSON.parse(body.toString() || '{}');
      const r = { id: 'g' + (++seq).toString(36).padStart(9, '0'), created_at: now(), status: 'pending', path: a.path, mime: a.mime, message: a.message || '', side: '', updated_at: now() };
      rows.set(r.id, r); M.rowsTotal++; M.uploadsOk++;
      broadcast('guestbook', 'INSERT', { ...r });
      const out = project(r, u.searchParams.get('select'));
      return send(res, 201, single ? out : [out]);
    }
    const fs_ = parseFilters(u.searchParams); const sel = u.searchParams.get('select');
    let list = [...rows.values()].filter(r => fs_.every(f => f(r)));
    if ((u.searchParams.get('order') || '').startsWith('created_at')) list.sort((a, b) => a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0);
    const prefer = req.headers['prefer'] || '';
    if (req.method === 'HEAD' || prefer.includes('count=')) {
      bump('row_count'); res.writeHead(200, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Expose-Headers': 'Content-Range', 'Content-Range': `*/${list.length}` }); return res.end();
    }
    const key = sel === '*' ? 'list_all' : sel === 'path' ? 'path_get' : sel && sel.startsWith('id,status') ? 'status_get' : 'row_get:' + sel;
    bump(key);
    if (list.length > MAX_ROWS) { M.maxRowsTruncated++; list = list.slice(0, MAX_ROWS); }
    const out = list.map(r => project(r, sel));
    if (single) { if (out.length !== 1) return send(res, 406, { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned', details: 'The result contains ' + out.length + ' rows' }); return send(res, 200, out[0]); }
    return send(res, 200, out);
  }
  bump('unknown:' + req.method + ' ' + p);
  send(res, 404, { message: 'not found' });
}
const api = http.createServer((q, s) => handle(q, s).catch(e => { console.error(e); send(s, 500, { message: String(e) }); }));
setupWs(api);
api.listen(API_PORT, () => console.log('mock supabase on', API_PORT));

// ---- 정적 파일 (SB_URL 교체)
const UMD = fs.readFileSync(require.resolve('@supabase/supabase-js/dist/umd/supabase.js'));
http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/__supabase.js') { res.writeHead(200, { 'Content-Type': 'text/javascript' }); return res.end(UMD); }
  let f = path.join(REPO, decodeURIComponent(u.pathname)); if (u.pathname === '/') f = path.join(REPO, 'index.html');
  if (!f.startsWith(REPO) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  let b = fs.readFileSync(f);
  const ext = path.extname(f);
  if (ext === '.html') b = Buffer.from(b.toString().replace(/https:\/\/jmsnadveqmduzprrevlb\.supabase\.co/g, `http://localhost:${API_PORT}`).replace('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2', '/__supabase.js'));
  res.writeHead(200, { 'Content-Type': { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.png': 'image/png', '.woff2': 'font/woff2' }[ext] || 'application/octet-stream' });
  res.end(b);
}).listen(STATIC_PORT, () => console.log('static on', STATIC_PORT));
