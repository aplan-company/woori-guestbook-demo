// 6시간 행사 수치 시뮬레이션 (1초 단위, 시간 가속: 6시간을 몇 초 만에 계산)
// 앱 코드의 실제 타이머·요청 패턴과 모의 서버 실측값(파일당 다운로드 횟수 등)을 그대로 씀
// 사용: node sim6h.js  → 시나리오별 결과 표 출력 + sim6h-result.json
const fs = require('fs');
const SEED0 = 12345;
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// 21:00 ~ 03:00 (6시간). 시간대별 접수 비중 + 자정 직후 15분 몰림
const HOURS = [0.08, 0.14, 0.26, 0.32, 0.13, 0.07];
function perMinuteRates(total) {
  const r = [];
  for (let h = 0; h < 6; h++) for (let m = 0; m < 60; m++) {
    let w = HOURS[h] / 60;
    if (h === 2) w *= 0.6 + 0.8 * (m / 59);                   // 23시대: 점점 늘어남
    if (h === 3) w = m < 15 ? HOURS[3] * 0.4 / 15 : HOURS[3] * 0.6 / 45; // 자정 직후 15분에 그 시간의 40%
    r.push(w * total);
  }
  const s = r.reduce((a, b) => a + b, 0); return r.map(x => x * total / s);
}

const LIMITS = { rtConn: 200, rtMps: 100, rtMonth: 2e6, egressGB: 5, storageGB: 1, fileMB: 10 };
const SIZE = { photo: 0.34, videoA: 0.58, videoI: 1.56 }; // MB (안드로이드 webm 0.9Mbps 5초 / 아이폰 mp4 / 사진 1280px)

function run(sc) {
  const R = rng(sc.seed || SEED0), U = (a, b) => a + R() * (b - a);
  const T = 6 * 3600, rates = perMinuteRates(sc.total);
  const phones = [];            // {open, close, sub, state, bgFrom}
  const pending = [], approved = []; let reviewBusy = new Array(sc.reviewers).fill(0);
  const walls = [[], []];       // 각 벽의 칸: 끝나는 시각 목록
  let wallSeenNext = 0, lastAirSig = 0, airChanged = false;
  const S = { submitted: 0, rejected: 0, played: 0, rtMsg: 0, rtOverSec: 0, rtPeakMps: 0, connPeak: 0, refusedConnSec: 0, phonesPeak: 0,
    req: 0, reqPeak: 0, egressMB: 0, egressFileMB: 0, egressRestMB: 0, egressRtMB: 0, storageMB: 0, storagePeakMB: 0,
    waitPlay: [], waitApprove: [], maxPending: 0, maxApproved: 0, configWrites: 0, firstEgressOver: null, firstRtMonthOver: null,
    conBlocks: 0, maxConsoleVideos: 0, hourly: [] };
  const items = [];
  let carry = 0;
  for (let t = 0; t < T; t++) {
    // 1) 도착: QR 접속 (25%는 안 보냄)
    const lam = rates[Math.floor(t / 60)] / 60 / 0.75;
    let n = 0; { let x = lam; while (x > 0) { if (R() < Math.min(1, x)) n++; x -= 1; } }
    for (let i = 0; i < n; i++) {
      const p = { open: t, close: Infinity, sub: false, item: null, bg: false };
      if (R() < 0.25) p.close = t + U(30, 120);
      else { p.submitAt = t + U(60, 180); }
      phones.push(p);
    }
    // 2) 접수
    for (const p of phones) if (p.submitAt !== undefined && !p.sub && t >= p.submitAt && p.close === Infinity) {
      p.sub = true; const kind = R() < 0.35 || sc.photoOnly ? 'photo' : R() < 0.5 ? 'videoI' : 'videoA';
      const it = { t0: t, kind, size: SIZE[kind], phone: p, rej: R() < 0.05 };
      p.item = it; items.push(it); pending.push(it); S.submitted++; S.storageMB += it.size; ev('ins');
      S.egressFileMB += it.size * (sc.fix ? 0 : 0); // 업로드는 egress 아님
      // 콘솔 카드(검수 화면)가 파일을 한 번 받음
      if (sc.reviewers > 0) fileGet(it, sc.reviewers); // 콘솔 창마다 한 번씩
    }
    // 3) 검수
    if (sc.reviewers === 0) { while (pending.length) { const it = pending.shift(); it.tA = t; approved.push(it); ev('upd'); } }
    else for (let r = 0; r < sc.reviewers; r++) if (reviewBusy[r] <= t && pending.length) {
      const it = pending.shift(); reviewBusy[r] = t + U(sc.reviewSec * 0.6, sc.reviewSec * 1.4);
      if (it.rej) { S.rejected++; it.done = t; S.storageMB -= it.size; ev('upd'); finishPhone(it); }
      else { it.tA = t; approved.push(it); S.waitApprove.push(t - it.t0); ev('upd'); }
    }
    // 4) 외벽: 벽 2면, 칸 수 = 동시 송출 설정
    const backlog = approved.length + pending.length;
    const cap = sc.multi === 'auto' ? (backlog <= 1 ? 1 : backlog <= 3 ? 2 : backlog <= 6 ? 3 : backlog <= 10 ? 4 : backlog <= 14 ? 6 : backlog <= 20 ? 8 : 10) : sc.multi;
    for (const w of walls) {
      for (let i = w.length - 1; i >= 0; i--) if (w[i].end <= t) { const it = w[i].it; w.splice(i, 1); it.done = t; S.played++; S.storageMB -= it.size; ev('upd'); finishPhone(it); airChanged = true; }
      while (w.length < cap && approved.length) {
        const it = approved.shift(); const occ = (it.kind === 'photo' ? sc.hold : Math.ceil((sc.hold - 0.6) / 5) * 5) + 1.5;
        w.push({ it, end: t + occ }); it.tP = t; S.waitPlay.push(t - it.t0); ev('upd'); airChanged = true;
        fileGet(it, sc.fix ? 1 + (sc.reviewers === 0 ? 1 : 0) : 1 + Math.max(1, sc.reviewers)); // 외벽 미리 받기 + 콘솔 창마다 「지금 외벽에」 썸네일 (고친 뒤: 검수 때 받은 파일 재사용)
      }
    }
    // wall_seen: 외벽 화면이 띄운 목록이 바뀌면(1.5초마다 확인) 또는 30초마다 설정 테이블에 기록 → 설정 구독자 모두에게 알림
    if (t >= wallSeenNext && (airChanged || t - lastAirSig >= 30)) { airChanged = false; lastAirSig = t; wallSeenNext = t + 1.5; S.configWrites++; ev('cfg'); }
    // 5) 폰 상태: 승인 후 6~30초 뒤 45%는 닫음, 결과(송출 끝·반려) 후 10~60초 뒤 닫음, 2분 넘게 기다리면 40%는 화면을 끄거나 다른 앱(연결 끊김)
    let conn = sc.staffConns, open = 0, pollReq = 0;
    for (const p of phones) {
      if (p.close <= t) continue;
      open++;
      const it = p.item;
      if (it && it.tA !== undefined && !p.decided && t >= it.tA + 3) { p.decided = true; if (R() < 0.45) p.close = t + U(6, 30); }
      if (it && it.done !== undefined && !p.finClose) { p.finClose = true; p.close = Math.min(p.close, t + U(10, 60)); }
      if (it && it.done === undefined && t - it.t0 > 1800) p.close = t;      // 30분 넘으면 포기
      if (it && !p.bgChecked && t - it.t0 > 120) { p.bgChecked = true; p.bg = R() < 0.4; }
      if (p.bg) continue;
      if (!sc.fix || !sc.noPhoneRt) conn++;
      // 폴링: 설정 20초마다, 상태 5초마다(승인 대기 중이면 순번 계산까지 2건)
      if ((t - p.open) % 20 === 0) pollReq++;
      if (it && it.done === undefined && (t - it.t0) % 5 === 0) pollReq += it.tA !== undefined ? 2 : 1;
    }
    S.phonesPeak = Math.max(S.phonesPeak, open);
    S.connPeak = Math.max(S.connPeak, conn); if (conn > LIMITS.rtConn) S.refusedConnSec++;
    // 6) 이번 1초 동안의 실시간 메시지·요청
    const subsCfg = Math.min(conn, LIMITS.rtConn), subsGb = subsWatching(t);
    const msgs = evs.cfg * (sc.fix && sc.noPhoneRt ? sc.staffConns : subsCfg) + (evs.ins + evs.upd) * (sc.fix && sc.noPhoneRt ? sc.staffConns : Math.min(subsGb + sc.staffConns, LIMITS.rtConn));
    S.rtMsg += msgs; S.rtPeakMps = Math.max(S.rtPeakMps, msgs); if (msgs > LIMITS.rtMps) S.rtOverSec++;
    S.egressRtMB += msgs * 450 / 1e6;
    // 실시간 알림 1건마다: 폰은 상태 다시 확인, 설정 알림이면 설정 다시 받기
    let req = pollReq;
    if (!(sc.fix && sc.noPhoneRt)) req += (evs.ins + evs.upd) * subsGb * 1.3 + evs.cfg * subsCfg;
    // 콘솔·외벽: 알림마다 대기 목록 전체(대기·승인·송출 중)를 다시 받음 (겹치면 하나로 합침 → 1초에 최대 ~5번)
    const anyEv = evs.ins + evs.upd + evs.cfg; const rows = pending.length + approved.length + walls[0].length + walls[1].length;
    const lists = sc.staffViews * (sc.fix ? Math.min(1, (evs.ins + evs.upd)) * 0.5 + 0.2 : Math.min(5, evs.ins + evs.upd) + 0.2);
    req += lists + anyEv * sc.staffViews; S.egressRestMB += lists * Math.min(rows, 1000) * 260 / 1e6;
    S.egressRestMB += req * 0.0003; // 작은 응답들
    S.req += req; S.reqPeak = Math.max(S.reqPeak, req);
    S.egressMB = S.egressFileMB + S.egressRestMB + S.egressRtMB;
    if (S.firstEgressOver === null && S.egressMB > LIMITS.egressGB * 1000 * sc.egressBudget) S.firstEgressOver = t;
    if (S.firstRtMonthOver === null && S.rtMsg > LIMITS.rtMonth) S.firstRtMonthOver = t;
    S.storagePeakMB = Math.max(S.storagePeakMB, S.storageMB);
    S.maxPending = Math.max(S.maxPending, pending.length); S.maxApproved = Math.max(S.maxApproved, approved.length);
    S.maxConsoleVideos = Math.max(S.maxConsoleVideos, sc.fix ? Math.min(pending.length, 12) : pending.filter(x => x.kind !== 'photo').length);
    if (t % 3600 === 3599) S.hourly.push({ hour: 21 + Math.floor(t / 3600), submitted: S.submitted, played: S.played, pending: pending.length, approved: approved.length, conn, egressGB: +(S.egressMB / 1000).toFixed(2) });
    evs.ins = evs.upd = evs.cfg = 0;
  }
  function fileGet(it, k) { S.egressFileMB += it.size * k; }
  function finishPhone(it) {}
  function subsWatching(t) { let n = 0; for (const p of phones) if (p.close > t && p.item && !p.bg) n++; return n; }
  const pct = (a, q) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };
  const left = items.filter(x => x.done === undefined).length;
  return { name: sc.name, total: sc.total, submitted: S.submitted, played: S.played, rejected: S.rejected, leftUnplayed: left,
    phonesPeak: S.phonesPeak, rtConnPeak: S.connPeak, rtConnOverMin: Math.round(S.refusedConnSec / 60), rtPeakMps: Math.round(S.rtPeakMps), rtOverMin: Math.round(S.rtOverSec / 60),
    rtMsgMillion: +(S.rtMsg / 1e6).toFixed(2), reqPerSecAvg: +(S.req / T).toFixed(1), reqPerSecPeak: Math.round(S.reqPeak),
    egressGB: +(S.egressMB / 1000).toFixed(2), egressFileGB: +(S.egressFileMB / 1000).toFixed(2), egressOverAt: S.firstEgressOver === null ? null : clock(S.firstEgressOver),
    rtMonthOverAt: S.firstRtMonthOver === null ? null : clock(S.firstRtMonthOver), storagePeakMB: Math.round(S.storagePeakMB),
    waitApprove_p50: pct(S.waitApprove, .5), waitApprove_p95: pct(S.waitApprove, .95), waitPlay_p50_min: +(pct(S.waitPlay, .5) / 60).toFixed(1), waitPlay_p95_min: +(pct(S.waitPlay, .95) / 60).toFixed(1),
    maxPending: S.maxPending, maxApproved: S.maxApproved, maxConsoleVideos: S.maxConsoleVideos, hourly: S.hourly };
}
const evs = { ins: 0, upd: 0, cfg: 0 }; function ev(k) { evs[k]++; }
function clock(t) { const h = (21 + Math.floor(t / 3600)) % 24, m = Math.floor(t % 3600 / 60); return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0'); }

const base = { reviewers: 1, reviewSec: 3, multi: 1, hold: 10, staffConns: 3, staffViews: 2, egressBudget: 1 };
const crowds = [['보통', 1500], ['많음', 4000], ['아주 많음', 8000]];
const out = [];
for (const [cn, total] of crowds) {
  out.push(run({ ...base, name: `${cn} · 지금 설정 그대로(창 1개, 검수 1명)`, total }));
  out.push(run({ ...base, name: `${cn} · 운영으로 버티기(창 자동, 검수 2명)`, total, multi: 'auto', reviewers: 2 }));
  out.push(run({ ...base, name: `${cn} · 코드 고친 뒤(창 자동, 검수 2명)`, total, multi: 'auto', reviewers: 2, fix: true, noPhoneRt: true }));
  if (total >= 8000) out.push(run({ ...base, name: `${cn} · 코드 고친 뒤(창 자동, 검수 4명)`, total, multi: 'auto', reviewers: 4, fix: true, noPhoneRt: true }));
  out.push(run({ ...base, name: `${cn} · 코드 고친 뒤(창 자동, 검수 OFF)`, total, multi: 'auto', reviewers: 0, fix: true, noPhoneRt: true }));
}
fs.writeFileSync(__dirname + '/out/sim6h-result.json', JSON.stringify(out, null, 1));
for (const r of out) { const { hourly, ...x } = r; console.log(JSON.stringify(x)); }
