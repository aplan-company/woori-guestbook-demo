// 가상 관객 폰: mobile.html 이 서버와 주고받는 동작을 그대로 흉내 (supabase-js 실제 라이브러리 사용)
// 사용: node phones.js <분당 접수 수 목록(쉼표, 1분 단위)> [결과파일]
// 예: node phones.js 10,20,34,34,34,20 → 1분째 10명, 2분째 20명 ... 이 사진·영상을 보냄 (QR만 열고 안 보내는 사람 25% 추가)
const { createClient } = require('@supabase/supabase-js');
const fs = require('fs');
const API = process.env.API || 'http://localhost:54321';
const KEY = 'sb_publishable_5tBAE0E6yw9PGkGmeXj0Yw_LMEVIMPw';
const RATES = (process.argv[2] || '10').split(',').map(Number);
const OUT = process.argv[3] || __dirname + '/out/phones-result.json';
const NO_RT = !process.env.OLD_RT; // 지금 mobile.html: 실시간 연결 없이 4초마다 확인 (OLD_RT=1 이면 예전처럼 폰마다 실시간 구독)
const SPEED = +(process.env.COMPOSE_SCALE || 1); // 촬영·작성 시간 배율
const MEDIA = { p: fs.readFileSync(__dirname + '/media/p.jpg'), v: fs.readFileSync(__dirname + '/media/v.webm'), vi: fs.readFileSync(__dirname + '/media/v_ios.mp4') };
const rnd = (a, b) => a + Math.random() * (b - a);
const S = { opened: 0, open: 0, openPeak: 0, abandoned: 0, sent: 0, uploadFail: 0, uploadRetryOk: 0, gaveUp: 0, approved: 0, playing: 0, played: 0, rejected: 0,
  uploadMs: [], toApprovedMs: [], toPlayingMs: [], toPlayedMs: [], rtSubErr: {}, rtEvents: 0, statusCalls: 0, configCalls: 0, stuck: 0 };
const T0 = Date.now();
const timeline = [];
function rec(k) { S[k]++; }

class Phone {
  constructor() {
    S.opened++; S.open++; S.openPeak = Math.max(S.openPeak, S.open);
    this.sb = createClient(API, KEY, { auth: { persistSession: false } });
    this.timers = []; this.closed = false; this.cfg = { capture_mode: 'both' };
    this.getConfig();
    if (!NO_RT) this.sb.channel('config-' + Math.random().toString(36).slice(2))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'app_config' }, () => { S.rtEvents++; this.getConfig(); })
      .subscribe((st, err) => { if (st !== 'SUBSCRIBED') S.rtSubErr[st + ':' + (err ? err.message : '')] = (S.rtSubErr[st + ':' + (err ? err.message : '')] || 0) + 1; });
    this.timers.push(setInterval(() => this.getConfig(), 20000));
  }
  async getConfig() { if (this.closed) return; S.configCalls++; const { data, error } = await this.sb.from('app_config').select('k,v'); if (!error && data) this.cfg = Object.fromEntries(data.map(r => [r.k, r.v])); }
  async upload() {
    const photo = this.cfg.capture_mode === 'photo' || Math.random() < .35, ios = Math.random() < .5;
    const blob = photo ? MEDIA.p : ios ? MEDIA.vi : MEDIA.v, mime = photo ? 'image/jpeg' : ios ? 'video/mp4' : 'video/webm';
    const path = (photo ? 'p/' : 'v/') + crypto.randomUUID() + '.' + (photo ? 'jpg' : ios ? 'mp4' : 'webm');
    const up = await this.sb.storage.from('guestbook').upload(path, new Blob([blob], { type: mime }), { contentType: mime, upsert: false });
    if (up.error) throw new Error(up.error.message || '업로드 실패');
    const ins = await this.sb.from('guestbook').insert({ path, mime, message: '새해 복 많이' }).select('id').single();
    if (ins.error) { this.sb.storage.from('guestbook').remove([path]); throw new Error(ins.error.message || '접수 실패'); }
    return ins.data.id;
  }
  async send(tryN = 0) {
    if (this.closed) return;
    const t = Date.now();
    try { this.id = await this.upload(); S.uploadMs.push(Date.now() - t); S.sent++; if (tryN) S.uploadRetryOk++; this.sentAt = Date.now(); this.watch(); }
    catch (e) { S.uploadFail++; if (tryN < 2) setTimeout(() => this.send(tryN + 1), rnd(5000, 15000)); else { S.gaveUp++; this.close(); } }
  }
  async status() {
    S.statusCalls++;
    const { data, error } = await this.sb.from('guestbook').select('id,status,side,created_at').eq('id', this.id).maybeSingle();
    if (error) throw error; if (!data) throw new Error('없음');
    if (data.status === 'approved') await this.sb.from('guestbook').select('id', { count: 'exact', head: true }).eq('status', 'approved').lt('created_at', data.created_at);
    return data.status;
  }
  watch() {
    const check = async () => {
      if (this.closed || this.done) return;
      let s; try { s = await this.status(); } catch (e) { return; }
      const el = Date.now() - this.sentAt;
      if ((s === 'approved' || s === 'playing') && !this.appr) { this.appr = true; S.approved++; S.toApprovedMs.push(el);
        // 「간직할까요?」 → 저장/넘기기 후 45%는 바로 창을 닫음
        setTimeout(() => { if (Math.random() < .45) this.close(); }, rnd(6000, 30000)); }
      if (s === 'playing' && !this.pl) { this.pl = true; S.playing++; S.toPlayingMs.push(el); }
      if (s === 'played' || s === 'rejected') { this.done = true; S[s]++; if (s === 'played') S.toPlayedMs.push(el);
        clearInterval(this.poll); setTimeout(() => this.close(), rnd(10000, 60000)); } // 결과를 보고 잠시 뒤 닫음 (실시간 채널은 닫을 때까지 유지)
    };
    check();
    if (!NO_RT) this.sb.channel('guestbook-' + Math.random().toString(36).slice(2))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'guestbook' }, () => { S.rtEvents++; check(); })
      .subscribe((st, err) => { if (st !== 'SUBSCRIBED') S.rtSubErr[st + ':' + (err ? err.message : '')] = (S.rtSubErr[st + ':' + (err ? err.message : '')] || 0) + 1; });
    this.poll = setInterval(check, NO_RT ? 4000 : 5000); this.timers.push(this.poll);
    // 아주 오래(30분) 기다리면 포기하고 닫음
    setTimeout(() => { if (!this.closed && !this.done) { S.stuck++; this.close(); } }, 30 * 60000);
  }
  close() { if (this.closed) return; this.closed = true; S.open--; this.timers.forEach(clearInterval); try { this.sb.removeAllChannels(); this.sb.realtime.disconnect(); } catch (e) {} }
}

function arrive() {
  const p = new Phone();
  if (Math.random() < .25) { setTimeout(() => { S.abandoned++; p.close(); }, rnd(30000, 120000) * SPEED); return; } // QR만 열고 그냥 나감
  setTimeout(() => p.send(), rnd(60000, 180000) * SPEED); // 촬영·문구 작성 1~3분
}
// 분당 접수 수 → 그 분 동안 고르게(포아송) 도착. 안 보내는 25%를 더해서 QR 접속 수 = 접수/0.75
let minute = 0;
function scheduleMinute() {
  if (minute >= RATES.length) return;
  const n = RATES[minute] / .75;
  let t = 0; while (true) { t += -Math.log(1 - Math.random()) / n * 60000; if (t >= 60000) break; setTimeout(arrive, t); }
  minute++; setTimeout(scheduleMinute, 60000);
}
scheduleMinute();
const pct = (a, q) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return Math.round(s[Math.min(s.length - 1, Math.floor(q * s.length))] / 1000); };
setInterval(() => {
  const row = { t: Math.round((Date.now() - T0) / 1000), open: S.open, sent: S.sent, approved: S.approved, played: S.played, uploadFail: S.uploadFail };
  timeline.push(row); console.log(JSON.stringify(row));
  const out = { ...S, uploadMs: undefined, toApprovedMs: undefined, toPlayingMs: undefined, toPlayedMs: undefined,
    upload_p50_s: pct(S.uploadMs, .5), upload_p95_s: pct(S.uploadMs, .95), approved_p50_s: pct(S.toApprovedMs, .5), approved_p95_s: pct(S.toApprovedMs, .95),
    playing_p50_s: pct(S.toPlayingMs, .5), playing_p95_s: pct(S.toPlayingMs, .95), played_p50_s: pct(S.toPlayedMs, .5), played_p95_s: pct(S.toPlayedMs, .95), timeline };
  fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
}, 10000);
