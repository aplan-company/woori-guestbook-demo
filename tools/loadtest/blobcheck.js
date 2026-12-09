// 외벽만 띄워 메시지를 계속 흘리며 브라우저 프로세스 메모리와 chrome://blob-internals 의 남은 Blob 수를 확인
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const { execSync } = require('child_process');
const BASE = process.env.BASE || 'http://localhost:8081', MIN = +(process.env.MIN || 6);
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const con = await ctx.newPage(); await con.goto(BASE + '/console.html'); await con.waitForTimeout(1500);
  await con.evaluate(async () => { await Relay.setConfig('wall_multi', 'auto'); await Relay.setConfig('wall_hold', '10'); await Relay.setConfig('review_mode', 'off'); });
  await con.close();
  const wall = await ctx.newPage(); await wall.goto(BASE + '/game.html');
  const bi = await ctx.newPage(); const cdp = await ctx.newCDPSession(wall);
  for (let m = 0; m <= MIN; m++) {
    await wall.waitForTimeout(60000);
    if (process.env.GC) { await cdp.send('HeapProfiler.collectGarbage'); await wall.waitForTimeout(2000); }
    if (process.env.SNAP) { await cdp.send('HeapProfiler.enable'); cdp.on('HeapProfiler.addHeapSnapshotChunk', () => {}); await cdp.send('HeapProfiler.takeHeapSnapshot', { reportProgress: false }); await wall.waitForTimeout(2000); }
    await bi.goto('chrome://blob-internals').catch(() => {});
    const txt = await bi.evaluate(() => document.body.innerText).catch(() => '');
    const n = (txt.match(/Refcount/gi) || []).length, sizes = [...txt.matchAll(/Length: (\d+)/g)].map(x => +x[1]).reduce((a, b) => a + b, 0);
    require('fs').writeFileSync(__dirname + '/out/blob-internals.txt', txt); console.log(JSON.stringify({ min: m + 1, played: await wall.evaluate(() => played), blobs: n, blobMB: Math.round(sizes / 1e6), head: txt.slice(0, 200).replace(/\n/g, ' | ') }));
  }
  await browser.close();
})();
