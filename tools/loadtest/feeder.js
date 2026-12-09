// 외벽 장시간 점검용: 대기 메시지가 늘 TARGET건 정도 되게 계속 접수 → 외벽이 쉬지 않고 최대 속도로 송출
// 사용: node feeder.js <총 건수> [TARGET=30]  (API 환경변수로 서버 주소)
const { createClient } = require('@supabase/supabase-js');
const fs = require('fs');
const API = process.env.API || 'http://localhost:54322';
const TOTAL = +(process.argv[2] || 4000), TARGET = +(process.argv[3] || 30);
const sb = createClient(API, 'sb_publishable_5tBAE0E6yw9PGkGmeXj0Yw_LMEVIMPw', { auth: { persistSession: false } });
const MEDIA = { p: fs.readFileSync(__dirname + '/media/p.jpg'), v: fs.readFileSync(__dirname + '/media/v.webm'), vi: fs.readFileSync(__dirname + '/media/v_ios.mp4') };
let sent = 0;
async function one() {
  const r = Math.random(), photo = r < .35, ios = !photo && r < .675;
  const blob = photo ? MEDIA.p : ios ? MEDIA.vi : MEDIA.v, mime = photo ? 'image/jpeg' : ios ? 'video/mp4' : 'video/webm';
  const path = (photo ? 'p/' : 'v/') + (Math.random() < .3 ? 'r_' : '') + crypto.randomUUID() + '.' + (photo ? 'jpg' : ios ? 'mp4' : 'webm');
  const up = await sb.storage.from('guestbook').upload(path, new Blob([blob], { type: mime }), { contentType: mime });
  if (up.error) return console.log('up err', up.error.message);
  const ins = await sb.from('guestbook').insert({ path, mime, message: '새해 #' + sent }).select('id').single();
  if (ins.error) return console.log('ins err', ins.error.message);
  sent++;
}
(async () => {
  while (sent < TOTAL) {
    const m = await (await fetch(API + '/__metrics')).json();
    const active = m.status.pending + m.status.approved + m.status.playing;
    const need = Math.min(TARGET - active, TOTAL - sent);
    for (let i = 0; i < need; i++) await one();
    await new Promise(r => setTimeout(r, 2000));
  }
  console.log('feeder done', sent);
})();
