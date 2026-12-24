// 스태프 화면(실제 Chrome): 검수 콘솔 + 외벽 송출 화면을 모의 서버에 연결해 띄우고, 검수자를 자동으로 흉내
// 사용: node staff.js <분> [결과파일]   환경변수: REVIEW_SEC(검수 1건 평균 초, 0이면 검수 OFF), MULTI(1~10|auto), HOLD(5|10|30|60|keep), REVIEWERS(콘솔 수)
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const fs = require('fs'); const { execSync } = require('child_process');
const MIN = +(process.argv[2] || 5), OUT = process.argv[3] || __dirname + '/out/staff-result.json';
const BASE = process.env.BASE || 'http://localhost:8080';
const REVIEW_SEC = +(process.env.REVIEW_SEC ?? 3), MULTI = process.env.MULTI || '1', HOLD = process.env.HOLD || '10', REVIEWERS = +(process.env.REVIEWERS || 1);
const rows = [];
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, headless: true,
    args: ['--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info', '--js-flags=--expose-gc', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
  const consoles = [];
  for (let i = 0; i < REVIEWERS; i++) { const c = await ctx.newPage(); c.on('pageerror', e => console.log('[console err]', e.message)); await c.goto(BASE + '/console.html'); consoles.push(c); }
  const con = consoles[0];
  await con.waitForTimeout(1500);
  await con.evaluate(async ({ MULTI, HOLD, REVIEW_SEC }) => {
    await Relay.setConfig('wall_multi', MULTI); await Relay.setConfig('wall_hold', HOLD);
    await Relay.setConfig('review_mode', REVIEW_SEC > 0 ? 'on' : 'off');
  }, { MULTI, HOLD, REVIEW_SEC });
  const wallCtx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const wall = await wallCtx.newPage(); wall.on('pageerror', e => console.log('[wall err]', e.message));
  await wall.goto(BASE + '/game.html');
  const cdpWall = await wallCtx.newCDPSession(wall), cdpCon = await ctx.newCDPSession(con);
  await cdpWall.send('Performance.enable'); await cdpCon.send('Performance.enable');
  let decided = 0, rejected = 0;
  // 검수자: 맨 위 카드를 보고 평균 REVIEW_SEC초에 1건 결정 (5% 반려)
  if (REVIEW_SEC > 0) for (const c of consoles) (async function loop() {
    while (true) {
      try { await c.waitForTimeout(REVIEW_SEC * 1000 * (0.6 + Math.random() * 0.8)); } catch (e) { return; }
      const r = await c.evaluate(async () => {
        const ids = [...cards.keys()]; if (!ids.length) return null;
        const id = ids[Math.floor(Math.random() * Math.min(2, ids.length))];
        const st = Math.random() < .05 ? 'rejected' : 'approved'; await decide(id, st); return st;
      }).catch(() => null);
      if (r) { decided++; if (r === 'rejected') rejected++; }
    }
  })();
  const metric = async (cdp) => { const { metrics } = await cdp.send('Performance.getMetrics'); const m = Object.fromEntries(metrics.map(x => [x.name, x.value]));
    return { heapMB: +(m.JSHeapUsedSize / 1048576).toFixed(1), nodes: m.Nodes, listeners: m.JSEventListeners, docs: m.Documents }; };
  const t0 = Date.now();
  while (Date.now() - t0 < MIN * 60000) {
    await con.waitForTimeout(15000);
    try {
      if (process.env.GC) { await cdpWall.send('HeapProfiler.collectGarbage').catch(() => {}); await cdpCon.send('HeapProfiler.collectGarbage').catch(() => {}); }
      const w = await metric(cdpWall), c = await metric(cdpCon);
      w.attached = await wall.evaluate(() => document.querySelectorAll('*').length); c.attached = await con.evaluate(() => document.querySelectorAll('*').length);
      const wi = await wall.evaluate(() => ({ hud: document.getElementById('hud').textContent, videos: document.querySelectorAll('video').length, imgs: document.querySelectorAll('img').length, ready: ready.size, queue: queue.length, onAir: onAir.size, seen: seen.size, played }));
      const ci = await con.evaluate(() => ({ cards: cards.size, videos: document.querySelectorAll('video').length, playingVideos: [...document.querySelectorAll('video')].filter(v => !v.paused).length, air: airCards.size, pending: document.getElementById('n-pending').textContent, approved: document.getElementById('n-approved').textContent }));
      let rss = 0; try { rss = Math.round(+execSync("ps -C chrome -o rss= | awk '{s+=$1} END {print s}'").toString() / 1024); } catch (e) {}
      const blobs = await wall.evaluate(() => [...document.querySelectorAll('video,img')].filter(e => (e.src || '').startsWith('blob:')).length);
      const row = { t: Math.round((Date.now() - t0) / 1000), chromeRssMB: rss, wallBlobEls: blobs, decided, rejected, wall: { ...w, ...wi, hud: undefined }, console: { ...c, ...ci } };
      rows.push(row); console.log(JSON.stringify(row));
      fs.writeFileSync(OUT, JSON.stringify(rows, null, 1));
    } catch (e) { console.log('metric err', e.message); }
  }
  await wall.screenshot({ path: OUT.replace('.json', '-wall.png') }).catch(() => {});
  await con.screenshot({ path: OUT.replace('.json', '-console.png') }).catch(() => {});
  await browser.close();
  process.exit(0);
})();
