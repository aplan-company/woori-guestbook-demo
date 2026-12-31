// ===== 풍등 그래픽 엔진 — 모바일·외벽 공통 (WebGL) =====
// 3D 풍등을 미리 그려 둔 그림(assets/lantern/)에 셀피 영상을 곡면으로 감아 실시간으로 그림. 폰에서도 가볍게 돌도록 3D 모델은 싣지 않음
// 좌표는 화면 픽셀(왼쪽 위 0,0). w = 풍등 몸통 폭, 높이는 w * GB_LANTERN.h
const GB_LANTERN = {"n":20,"h":1.3579,"fa":1.204,"p":[0.1588,0.8021,0.1789,0.796,0.2029,0.7902,0.2313,0.785,0.2609,0.7799,0.2924,0.7749,0.3302,0.7713,0.3726,0.7694,0.4148,0.7679,0.4567,0.7661,0.5,0.7658,0.5433,0.7661,0.586,0.7673,0.6276,0.7693,0.6679,0.7719,0.7068,0.7751,0.7393,0.7799,0.7694,0.7849,0.7974,0.7902,0.8212,0.796,0.8372,0.8024,0.1491,0.7681,0.1665,0.7612,0.1903,0.7549,0.2193,0.7492,0.2513,0.7439,0.2838,0.7385,0.3276,0.7361,0.3664,0.7321,0.4109,0.7306,0.4548,0.7289,0.5,0.7282,0.545,0.729,0.5894,0.7304,0.6328,0.7325,0.6733,0.7358,0.7161,0.7385,0.7478,0.7441,0.7808,0.7492,0.8096,0.7549,0.8336,0.7612,0.8495,0.7682,0.1351,0.7337,0.1522,0.7263,0.1785,0.7197,0.2063,0.7132,0.2395,0.7074,0.2739,0.7017,0.3201,0.6993,0.3626,0.696,0.4076,0.6939,0.4536,0.6925,0.5,0.6908,0.5469,0.6919,0.593,0.6934,0.6384,0.6955,0.6819,0.6985,0.726,0.7017,0.7579,0.708,0.7929,0.7133,0.8221,0.7196,0.8469,0.7264,0.8656,0.7337,0.1179,0.6992,0.1386,0.6915,0.1634,0.6841,0.1942,0.6774,0.2285,0.6712,0.2647,0.6651,0.3095,0.6613,0.3553,0.6581,0.4024,0.6556,0.451,0.6543,0.5,0.6532,0.549,0.6543,0.5974,0.6557,0.6443,0.6583,0.69,0.6615,0.7349,0.6652,0.7709,0.6713,0.8057,0.6774,0.8362,0.6841,0.8611,0.6915,0.8807,0.6993,0.1082,0.6654,0.1294,0.6573,0.1554,0.6495,0.1874,0.6426,0.2211,0.6357,0.2625,0.6305,0.3046,0.6254,0.3526,0.6226,0.4001,0.6195,0.4496,0.6178,0.5,0.6172,0.5502,0.6181,0.5999,0.6195,0.647,0.6228,0.6947,0.6257,0.7391,0.6301,0.7792,0.6357,0.8124,0.6426,0.8443,0.6496,0.8711,0.6572,0.8909,0.6655,0.0974,0.6316,0.1184,0.6229,0.1454,0.6148,0.1771,0.6072,0.2162,0.601,0.2529,0.5939,0.3007,0.59,0.3452,0.5846,0.3972,0.5831,0.4479,0.5808,0.5,0.5805,0.5521,0.5808,0.6024,0.5833,0.6536,0.5852,0.6954,0.5915,0.7451,0.5945,0.7823,0.6013,0.8214,0.6075,0.8542,0.6148,0.8816,0.6229,0.9016,0.6317,0.0876,0.598,0.1068,0.5886,0.1356,0.5801,0.1698,0.5724,0.2076,0.5653,0.2424,0.5569,0.2944,0.5537,0.3416,0.5486,0.394,0.5464,0.4466,0.5445,0.5,0.5438,0.5535,0.5443,0.6062,0.5462,0.6586,0.5485,0.7054,0.5537,0.7575,0.557,0.7926,0.5653,0.8287,0.5727,0.8652,0.58,0.8927,0.5886,0.9119,0.598,0.0715,0.5639,0.0949,0.5542,0.1236,0.5452,0.1574,0.5367,0.1948,0.5287,0.2344,0.5208,0.2855,0.5162,0.3375,0.5124,0.3906,0.5095,0.445,0.5077,0.5,0.5071,0.5551,0.5076,0.6094,0.5095,0.6624,0.5125,0.7142,0.5163,0.7657,0.5207,0.8043,0.529,0.8426,0.5367,0.8771,0.545,0.9051,0.5542,0.926,0.5641,0.0662,0.5308,0.0881,0.5206,0.1171,0.5111,0.1517,0.5024,0.1905,0.4942,0.2321,0.4864,0.2822,0.4812,0.3351,0.4773,0.3888,0.4741,0.4439,0.4719,0.5,0.4711,0.5561,0.4718,0.6113,0.4739,0.6644,0.4776,0.7171,0.4815,0.7678,0.4865,0.8084,0.4945,0.8475,0.5025,0.883,0.5111,0.9114,0.5207,0.9334,0.5309,0.0592,0.4977,0.0811,0.4871,0.1108,0.4773,0.1461,0.4682,0.1868,0.46,0.2311,0.4527,0.2827,0.4478,0.331,0.4411,0.3868,0.4385,0.4429,0.4363,0.5,0.4356,0.557,0.4363,0.6131,0.4386,0.6689,0.4413,0.7173,0.4478,0.7687,0.4528,0.808,0.4614,0.8536,0.4682,0.8891,0.4773,0.9184,0.4871,0.9405,0.4978,0.054,0.465,0.0756,0.4539,0.1053,0.4436,0.1406,0.434,0.1831,0.4259,0.2263,0.4178,0.2786,0.4126,0.3287,0.4062,0.3844,0.4026,0.4421,0.401,0.5,0.4002,0.558,0.4009,0.6161,0.4021,0.6712,0.4063,0.7196,0.4134,0.773,0.418,0.8156,0.4263,0.8592,0.4341,0.8941,0.4437,0.924,0.4539,0.9451,0.465,0.0452,0.4319,0.0688,0.4206,0.099,0.4099,0.1359,0.4002,0.1758,0.3909,0.2183,0.3818,0.2724,0.3765,0.3269,0.3716,0.3828,0.3675,0.441,0.3654,0.5,0.3647,0.559,0.3653,0.617,0.3677,0.673,0.3717,0.7275,0.3765,0.7819,0.3817,0.8237,0.391,0.8638,0.4003,0.9,0.4101,0.9307,0.4206,0.9546,0.4319,0.0431,0.3997,0.0659,0.3879,0.0967,0.377,0.1334,0.3669,0.1741,0.3575,0.2157,0.3478,0.2714,0.3428,0.3263,0.338,0.3826,0.3339,0.4406,0.3311,0.5,0.3303,0.5594,0.3311,0.6176,0.3337,0.6741,0.3377,0.7291,0.3426,0.784,0.3479,0.8257,0.3576,0.866,0.3671,0.9025,0.3771,0.9332,0.388,0.9565,0.3997,0.0415,0.3677,0.0653,0.3558,0.096,0.3445,0.1317,0.334,0.1749,0.325,0.2195,0.3162,0.2723,0.3101,0.3248,0.3038,0.3821,0.3001,0.4406,0.2977,0.5,0.297,0.5594,0.2977,0.6181,0.2999,0.6751,0.3038,0.7275,0.3102,0.7802,0.3163,0.8244,0.3252,0.8678,0.3341,0.9036,0.3446,0.9341,0.3558,0.9585,0.3677,0.0399,0.3358,0.0647,0.3237,0.0952,0.3121,0.1326,0.3017,0.1773,0.2931,0.2236,0.2848,0.2735,0.2777,0.3245,0.2705,0.3818,0.2667,0.4406,0.2644,0.5,0.2637,0.5594,0.2645,0.6182,0.2667,0.6752,0.2706,0.7257,0.2781,0.7781,0.2842,0.8227,0.2931,0.8675,0.3017,0.9044,0.3122,0.9351,0.3237,0.9615,0.3356,0.0393,0.3041,0.0643,0.2917,0.0946,0.2799,0.1318,0.2692,0.174,0.2596,0.2173,0.2498,0.2699,0.2432,0.3251,0.238,0.382,0.2339,0.4406,0.2313,0.5,0.2307,0.5594,0.2314,0.6179,0.2339,0.6741,0.2384,0.7287,0.2439,0.7828,0.2498,0.826,0.2596,0.8672,0.2695,0.9047,0.2801,0.9352,0.2918,0.9598,0.3042,0.0432,0.2731,0.0672,0.2605,0.0975,0.2485,0.1343,0.2377,0.1753,0.2276,0.2177,0.2176,0.2724,0.2118,0.3268,0.2063,0.3822,0.2013,0.4409,0.1992,0.5,0.1984,0.5591,0.1993,0.6173,0.2017,0.6732,0.2063,0.7274,0.2119,0.7823,0.2174,0.8245,0.2277,0.8655,0.2378,0.9025,0.2486,0.9323,0.2606,0.9563,0.2731,0.0502,0.2426,0.0754,0.2302,0.1049,0.2182,0.14,0.2071,0.1791,0.1966,0.2231,0.1873,0.2757,0.1809,0.3281,0.1747,0.3845,0.171,0.4421,0.1689,0.5,0.1681,0.5579,0.1691,0.6154,0.171,0.6712,0.1751,0.7244,0.1809,0.7779,0.1867,0.822,0.1963,0.8592,0.2073,0.8947,0.2183,0.9246,0.2302,0.9493,0.2427,0.0603,0.2127,0.0837,0.2001,0.1126,0.1881,0.1474,0.1771,0.1882,0.1675,0.2339,0.1593,0.2824,0.1521,0.3317,0.1448,0.387,0.1412,0.4432,0.1389,0.5,0.138,0.5568,0.139,0.6129,0.1412,0.6679,0.145,0.7164,0.1527,0.7652,0.1595,0.8124,0.1673,0.8524,0.1772,0.8869,0.1882,0.9162,0.2001,0.9394,0.2127,0.0702,0.1831,0.0926,0.1703,0.1205,0.1583,0.1558,0.1476,0.195,0.1378,0.2371,0.1285,0.2854,0.1216,0.3366,0.1161,0.3898,0.1119,0.4444,0.1092,0.5,0.1081,0.5556,0.1092,0.6102,0.112,0.6629,0.1164,0.7143,0.1217,0.7631,0.1285,0.8053,0.1377,0.8445,0.1476,0.8789,0.1584,0.9073,0.1703,0.9294,0.1829,0.0911,0.1549,0.1148,0.1429,0.1412,0.1313,0.1745,0.121,0.2121,0.1118,0.2521,0.103,0.2974,0.0961,0.345,0.0902,0.3956,0.0865,0.4475,0.0843,0.5,0.0831,0.5524,0.0843,0.6043,0.0866,0.6548,0.0904,0.7017,0.0966,0.7477,0.103,0.7874,0.1119,0.8256,0.1209,0.8586,0.1313,0.8848,0.1429,0.9077,0.1549]}; // 풍등 앞면(가로·세로 n칸)이 그림 위에서 놓이는 자리
const GB_FRONT = 1.1; // 풍등 앞면의 가로:세로 비율
// 세로로 찍은 셀피에서 풍등 앞면에 담기는 부분 (얼굴이 오는 가운데보다 살짝 위를 기준으로 자름)
function gbFrontCrop(vw, vh) {
  if (vw / vh < GB_FRONT) { const sh = vw / GB_FRONT; return [0, (vh - sh) * .42, vw, sh]; }
  const sw = vh * GB_FRONT; return [(vw - sw) / 2, 0, sw, vh];
}
const gbImg = (src) => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });
const gbClamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const gbSmooth = (a, b, x) => { const t = gbClamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const gbMix = (a, b, t) => a + (b - a) * t;

// 풍등 앞면에 들어갈 그림 한 장 (셀피 영상·사진 + 손글씨 한마디)
class GbFront {
  constructor(W, message) {
    this.c = document.createElement('canvas'); this.c.width = W; this.c.height = Math.round(W / GB_FRONT);
    this.g = this.c.getContext('2d'); this.message = message || ''; this.msg = null; this.dirty = true;
  }
  resize(W) { if (this.c.width === W) return; this.c.width = W; this.c.height = Math.round(W / GB_FRONT); this.msg = null; this.dirty = true; }
  drawMessage() {
    const W = this.c.width, H = this.c.height, c = this.msg = document.createElement('canvas'); c.width = W; c.height = H;
    if (!this.message) return;
    const g = c.getContext('2d'), maxW = W * .8;
    const sh = g.createLinearGradient(0, H * .5, 0, H); sh.addColorStop(0, 'rgba(12,6,2,0)'); sh.addColorStop(.55, 'rgba(12,6,2,.42)'); sh.addColorStop(1, 'rgba(12,6,2,.62)');
    g.fillStyle = sh; g.fillRect(0, H * .5, W, H * .5);
    let size = W * .135, lines = [];
    const wrap = () => { g.font = `${size}px NanumPen, cursive`; lines = []; let ln = '';
      for (const w of this.message.split(/\s+/)) { const t = ln ? ln + ' ' + w : w; if (ln && g.measureText(t).width > maxW) { lines.push(ln); ln = w; } else ln = t; } if (ln) lines.push(ln);
      return lines.length <= 2 && lines.every(l => g.measureText(l).width <= maxW); };
    while (!wrap() && size > W * .07) size *= .94;
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fffaf0'; g.shadowColor = 'rgba(0,0,0,.65)'; g.shadowBlur = size * .16;
    g.translate(W / 2, H * .83 - (lines.length - 1) * size * .42); g.rotate(-.035);
    lines.forEach((l, i) => g.fillText(l, 0, i * size * .88));
  }
  // src: <video>·<img>·<canvas>, mirror: 전면 카메라는 거울처럼
  paint(src, mirror) {
    const g = this.g, W = this.c.width, H = this.c.height, vw = src && (src.videoWidth || src.naturalWidth || src.width), vh = src && (src.videoHeight || src.naturalHeight || src.height);
    if (!this.msg) this.drawMessage();
    if (vw && vh) { const [x, y, w, h] = gbFrontCrop(vw, vh); g.save(); if (mirror) { g.translate(W, 0); g.scale(-1, 1); } g.drawImage(src, x, y, w, h, 0, 0, W, H); g.restore(); }
    else { g.fillStyle = '#1a1009'; g.fillRect(0, 0, W, H); }
    if (this.msg.width) g.drawImage(this.msg, 0, 0);
    this.dirty = true;
  }
}

class GbStage {
  // X·Y·K: 이제부터 그리는 것의 시작 자리와 크기 배율 (외벽 전체 화면에서 벽마다 자리와 크기가 다름). at()으로 바꿈
  constructor(canvas, smooth = true, alpha = true) {
    this.c = canvas; this.at(0, 0); this.ok = false; this.textures = new Map();
    const opt = { alpha, premultipliedAlpha: true, antialias: smooth, powerPreference: 'high-performance' };
    const gl = this.gl = canvas.getContext('webgl2', opt) || canvas.getContext('webgl', opt); if (!gl) return;
    this.gl2 = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); // 미리 곱한 알파: a=0 이면 '빛 더하기', 아니면 보통 겹치기
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(o)); return o; };
    const prog = this.prog = (vs, fs, attrs) => { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, 'precision mediump float;' + fs));
      attrs.forEach((a, i) => gl.bindAttribLocation(p, i, a)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) console.error(gl.getProgramInfoLog(p));
      const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const k = gl.getActiveUniform(p, i).name; u[k] = gl.getUniformLocation(p, k); } return { p, u }; };
    this.pSprite = prog('attribute vec2 p;attribute vec2 t;attribute vec4 k;uniform vec2 R;varying vec2 v;varying vec4 c;void main(){v=t;c=k;gl_Position=vec4(p.x/R.x*2.-1.,1.-p.y/R.y*2.,0.,1.);}',
      'varying vec2 v;varying vec4 c;uniform sampler2D T;void main(){gl_FragColor=texture2D(T,v)*c;}', ['p', 't', 'k']);
    const warpVS = 'attribute vec2 p;attribute vec2 t;uniform vec2 R;uniform vec4 B;uniform vec2 O;varying vec2 v;varying vec2 s;uniform vec4 Q;uniform mediump float M;' +
      'void main(){v=t;s=p;vec2 d=(p-.5)*B.zw;d=vec2(d.x*O.x-d.y*O.y,d.x*O.y+d.y*O.x);vec2 q=mix(Q.xy+vec2(t.x,1.-t.y)*Q.zw,B.xy+d,M);gl_Position=vec4(q.x/R.x*2.-1.,1.-q.y/R.y*2.,0.,1.);}';
    // 불이 붙으면 아래에서 위로 밝아짐
    const LIT = 'uniform float L;uniform float F;uniform float A;float lit(float y){return smoothstep(0.,1.,L*1.9-(1.-y)*.9);}';
    this.pBody = prog(warpVS, 'varying vec2 s;uniform sampler2D T;uniform sampler2D U;' + LIT +
      'void main(){vec4 a=texture2D(T,s),b=texture2D(U,s);float l=lit(s.y);vec4 c=mix(b*vec4(.92,.9,.92,1.),a*vec4(vec3(F),1.),l);' +
      'vec2 d=(s-vec2(.5,.93))*vec2(1.,1.35);float g=exp(-dot(d,d)*26.)*L*F;c.rgb+=vec3(1.,.62,.24)*g*.26*c.a;gl_FragColor=c*A;}', ['p', 't']);
    this.pFront = prog(warpVS, 'varying vec2 v;varying vec2 s;uniform float M;uniform sampler2D T;uniform sampler2D U;' + LIT +
      'void main(){vec3 c=texture2D(T,vec2(v.x,1.-v.y)).rgb;float l=lit(s.y),r=texture2D(U,s).r;c*=mix(1.,r,M);c=mix(c,c*mix(.72,1.03*F,l)+vec3(.055,.03,.004)*l*F,M);' +
      'vec2 e=smoothstep(vec2(0.),vec2(.03),v)*smoothstep(vec2(0.),vec2(.03),1.-v);float a=mix(1.,e.x*e.y,M)*A;gl_FragColor=vec4(c*a,a);}', ['p', 't']);
    this.pHaze = prog('attribute vec2 p;varying vec2 v;void main(){v=vec2(p.x,1.-p.y);gl_Position=vec4(p*2.-1.,0.,1.);}',
      'varying vec2 v;uniform sampler2D T;uniform sampler2D U;uniform vec4 O;uniform vec2 S;uniform float A;void main(){float a=texture2D(T,v*S+O.xy).r,b=texture2D(U,v*S*.83+O.zw).r;' +
      'float h=a*b*1.7+.10*b;float y=v.y;float w=.12+.88*smoothstep(.08,.62,y)*(1.-smoothstep(.78,1.,y)*.8);vec3 c=vec3(.5,.245,.085)*h*w+vec3(.075,.03,.012)*smoothstep(0.,.5,y)*(1.-smoothstep(.75,1.,y));' +
      'gl_FragColor=vec4(c*A,0.);}', ['p']);
    const n = GB_LANTERN.n, P = GB_LANTERN.p, vtx = [], idx = [];
    for (let r = 0; r <= n; r++) for (let q = 0; q <= n; q++) { const k = (r * (n + 1) + q) * 2; vtx.push(P[k], P[k + 1], q / n, r / n); }
    for (let r = 0; r < n; r++) for (let q = 0; q < n; q++) { const a = r * (n + 1) + q; idx.push(a, a + 1, a + n + 1, a + 1, a + n + 2, a + n + 1); }
    const buf = (t, d) => { const b = gl.createBuffer(); gl.bindBuffer(t, b); gl.bufferData(t, d, gl.STATIC_DRAW); return b; };
    this.bGrid = buf(gl.ARRAY_BUFFER, new Float32Array(vtx)); this.bIdx = buf(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx)); this.nIdx = idx.length;
    this.bQuad = buf(gl.ARRAY_BUFFER, new Float32Array([0, 0, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 1, 1, 1, 1]));
    this.bUnit = buf(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]));
    this.bDyn = gl.createBuffer(); this.data = new Float32Array(6 * 8 * 1200); this.k = 0;
    this.ok = true;
  }
  async load(haze) {
    if (!this.ok) return this;
    const names = ['lit', 'unlit', 'rib', 'small'].concat(haze ? ['hazeA', 'hazeB'] : []);
    const im = await Promise.all(names.map(n => gbImg(`assets/lantern/${n}.webp`)));
    if (im.some(i => !i)) { this.ok = false; return this; }
    names.forEach((n, i) => { if (n !== 'small') this['t_' + n] = this.tex(im[i], true); });
    // 작은 풍등·번짐·불씨를 한 장에 모아 한 번에 그림
    const a = document.createElement('canvas'); a.width = a.height = 512; const g = a.getContext('2d'), s = im[3];
    g.drawImage(s, 0, 0, 252, 252 * s.height / s.width * 1); this.smallV = 252 * s.height / s.width / 512;
    const dot = (x, y, r, st) => { const q = g.createRadialGradient(x, y, 0, x, y, r); st.forEach(([o, c]) => q.addColorStop(o, c)); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); };
    dot(384, 128, 126, [[0, 'rgba(255,164,72,.62)'], [.28, 'rgba(255,140,48,.34)'], [.6, 'rgba(255,110,24,.1)'], [1, 'rgba(255,90,10,0)']]);
    dot(320, 384, 62, [[0, 'rgba(255,252,236,1)'], [.14, 'rgba(255,214,140,.9)'], [.42, 'rgba(255,150,50,.24)'], [1, 'rgba(255,120,20,0)']]);
    this.atlas = this.tex(a, true);
    return this;
  }
  tex(src, mip) {
    const gl = this.gl, t = gl.createTexture(); t.mip = mip && this.gl2; this.upload(t, src);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, t.mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    return t;
  }
  upload(t, src) { const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); if (t.mip) gl.generateMipmap(gl.TEXTURE_2D); }
  free(front) { const t = this.textures.get(front); if (t) { this.gl.deleteTexture(t); this.textures.delete(front); } }
  // soft: 풍등 그림을 화면보다 작은 별도 그림에 그릴 때의 크기 배율. compose()에서 배경과 합쳐 화면에 그림 (없으면 화면에 바로 그림)
  begin(W, H, scale = 1, soft = 0) {
    const gl = this.gl, cw = Math.round(W * scale), ch = Math.round(H * scale); if (this.c.width !== cw || this.c.height !== ch) { this.c.width = cw; this.c.height = ch; }
    this.W = W; this.H = H; this.S = scale; this.vw = cw; this.vh = ch;
    if (soft) {
      this.S = scale * soft; this.vw = Math.round(W * this.S); this.vh = Math.round(H * this.S);
      if (!this.fb) { this.fb = gl.createFramebuffer(); this.fbT = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.fbT); for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v); }
      if (this.fbW !== this.vw || this.fbH !== this.vh) { this.fbW = this.vw; this.fbH = this.vh; gl.bindTexture(gl.TEXTURE_2D, this.fbT); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, this.vw, this.vh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.fbT, 0); }
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb);
    }
    gl.viewport(0, 0, this.vw, this.vh); gl.disable(gl.SCISSOR_TEST); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); this.k = 0;
  }
  at(X, Y, K = 1) { this.X = X; this.Y = Y; this.K = K; }
  clip(x, y, w, h) { const gl = this.gl, s = this.S, K = this.K; x = x * K + this.X; y = y * K + this.Y; w *= K; h *= K; this.flush(); gl.enable(gl.SCISSOR_TEST); gl.scissor(Math.round(x * s), Math.round((this.H - y - h) * s), Math.round(w * s), Math.round(h * s)); }
  noClip() { this.flush(); this.gl.disable(this.gl.SCISSOR_TEST); }
  quad(x, y, w, h, u0, v0, u1, v1, r, g, b, a, rot = 0) {
    if (this.k + 48 > this.data.length) this.flush();
    const c = Math.cos(rot), s = Math.sin(rot), K = this.K, hw = w * K / 2, hh = h * K / 2, d = this.data; let k = this.k; x = x * K + this.X; y = y * K + this.Y;
    for (const [i, j] of GB_QUAD) { const X = (i ? hw : -hw), Y = (j ? hh : -hh); d[k++] = x + X * c - Y * s; d[k++] = y + X * s + Y * c; d[k++] = i ? u1 : u0; d[k++] = j ? v1 : v0; d[k++] = r; d[k++] = g; d[k++] = b; d[k++] = a; }
    this.k = k;
  }
  small(x, y, w, a = 1, rot = 0, b = 1) { this.quad(x, y, w, w * GB_LANTERN.h, 0, 0, 252 / 512, this.smallV, a * b, a * b, a * b, a, rot); }
  glow(x, y, r, a) { this.quad(x, y, r * 2, r * 2, .502, .002, .998, .498, a, a, a, 0); }
  spark(x, y, r, a) { this.quad(x, y, r * 2, r * 2, .502, .627, .748, .873, a, a, a, 0); }
  // begin(…, soft) 다음에: 여기부터는 화면에 바로 그림. rects: [{ r:[x,y,w,h], sky:[x,y,w,h], a }] 밤하늘 위에 풍등 그림을 합쳐 한 번에 그림
  compose(scale, base, skyT, rects) {
    this.noClip(); const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, null); this.S = scale; this.vw = this.c.width; this.vh = this.c.height; gl.viewport(0, 0, this.vw, this.vh); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); this.at(0, 0);
    const P = this.pSky || (this.pSky = this.prog('attribute vec2 p;uniform vec2 R;uniform vec4 B;uniform vec4 K;varying vec2 v;varying vec2 q;void main(){vec2 d=B.xy+p*B.zw;v=(d-K.xy)/K.zw;q=vec2(d.x/R.x,1.-d.y/R.y);gl_Position=vec4(q*2.-1.,0.,1.);}',
      'varying vec2 v;varying vec2 q;uniform sampler2D T;uniform sampler2D U;uniform vec3 C;uniform float A;void main(){vec3 s=texture2D(T,v).rgb;vec4 g=texture2D(U,q);gl_FragColor=vec4(mix(C,C+s-C*s,A)*(1.-g.a)+g.rgb,1.);}', ['p']));
    gl.useProgram(P.p); gl.uniform2f(P.u.R, this.W, this.H); gl.uniform3f(P.u.C, ...base); gl.uniform1i(P.u.T, 0); gl.uniform1i(P.u.U, 1); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.fbT); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, skyT);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.bUnit); gl.enableVertexAttribArray(0); gl.disableVertexAttribArray(1); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    for (const o of rects) { gl.uniform4f(P.u.B, ...o.r); gl.uniform4f(P.u.K, ...o.sky); gl.uniform1f(P.u.A, o.a); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
    gl.bindTexture(gl.TEXTURE_2D, null); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null); gl.activeTexture(gl.TEXTURE0);
  }
  sprite(t, x, y, w, h, a = 1) { this.flush(); this.quad(x + w / 2, y + h / 2, w, h, 0, 0, 1, 1, a, a, a, a); this.flush(t); } // 미리 그려 둔 그림(글·QR·로고) 한 장
  // 금빛 글자를 훑는 빛: 글자 그림(t)의 모양대로만 보임. pos는 CSS background-position(%)과 같은 값
  sheen(t, x, y, w, h, pos, a) {
    this.flush(); const gl = this.gl, P = this.pSheen || (this.pSheen = this.prog('attribute vec2 p;uniform vec2 R;uniform vec4 B;varying vec2 v;void main(){v=p;vec2 d=B.xy+p*B.zw;gl_Position=vec4(d.x/R.x*2.-1.,1.-d.y/R.y*2.,0.,1.);}',
      'varying vec2 v;uniform sampler2D T;uniform vec2 D;uniform float O;uniform float A;void main(){float W=D.x,H=D.y;float L=3.*W*.9848+H*.1736;float t=((v.x*W+2.*W*O-1.5*W)*.9848+(v.y-.5)*H*.1736)/L;float a=texture2D(T,v).a*.85*max(0.,1.-abs(t)/.08)*A;gl_FragColor=vec4(vec3(1.,.98,.922)*a,a);}', ['p']));
    gl.useProgram(P.p); gl.uniform2f(P.u.R, this.W, this.H); gl.uniform4f(P.u.B, x, y, w, h); gl.uniform2f(P.u.D, w, h); gl.uniform1f(P.u.O, pos / 100); gl.uniform1f(P.u.A, a); gl.uniform1i(P.u.T, 0); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.bUnit); gl.enableVertexAttribArray(0); gl.disableVertexAttribArray(1); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  flush(tex = this.atlas) {
    if (!this.k) return; const gl = this.gl, P = this.pSprite; gl.useProgram(P.p); gl.uniform2f(P.u.R, this.W, this.H); gl.uniform1i(P.u.T, 0); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.bDyn); gl.bufferData(gl.ARRAY_BUFFER, this.data.subarray(0, this.k), gl.DYNAMIC_DRAW);
    for (let i = 0; i < 3; i++) gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 32, 0); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 32, 8); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 32, 16);
    gl.drawArrays(gl.TRIANGLES, 0, this.k / 8); gl.disableVertexAttribArray(2); this.k = 0;
  }
  haze(x, y, w, h, t, a = 1) { // 금빛 연기가 천천히 흐르는 배경
    this.clip(x, y, w, h); const gl = this.gl, P = this.pHaze, s = this.S, K = this.K; gl.viewport(Math.round((x * K + this.X) * s), Math.round((this.H - y * K - this.Y - h * K) * s), Math.round(w * K * s), Math.round(h * K * s));
    gl.useProgram(P.p); gl.uniform1i(P.u.T, 0); gl.uniform1i(P.u.U, 1); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.t_hazeA); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.t_hazeB);
    gl.uniform2f(P.u.S, .34, .6); gl.uniform4f(P.u.O, .25 + .2 * Math.sin(t * .043 + x), .18 + .14 * Math.cos(t * .031), .28 - .2 * Math.sin(t * .037 + 1.3), .22 - .16 * Math.cos(t * .027 + x)); gl.uniform1f(P.u.A, a);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.bUnit); gl.enableVertexAttribArray(0); gl.disableVertexAttribArray(1); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.viewport(0, 0, this.vw, this.vh); this.noClip();
  }
  // 큰 풍등 하나. front: GbFront(없으면 빈 풍등), lit 0~1, from/morph: 촬영 화면의 네모(from=[x,y,w,h])에서 풍등 앞면으로 변해 가는 정도
  lantern({ x, y, w, rot = 0, lit = 1, flick = 1, alpha = 1, body = 1, front = null, from = null, morph = 1, glow = 1 }) {
    if (alpha <= .003) return;
    if (lit > 0 && glow > 0) { this.glow(x, y + w * .1, w * 1.12, .62 * lit * flick * alpha * glow); this.glow(x, y + w * .55, w * .7, .3 * lit * flick * alpha * glow); }
    this.flush();
    const gl = this.gl, h = w * GB_LANTERN.h;
    const run = (P, t0, t1, a, grid) => {
      gl.useProgram(P.p); gl.uniform2f(P.u.R, this.W, this.H); gl.uniform4f(P.u.B, x * this.K + this.X, y * this.K + this.Y, w * this.K, h * this.K); gl.uniform2f(P.u.O, Math.cos(rot), Math.sin(rot));
      const q = from || [0, 0, 0, 0]; if (P.u.Q) gl.uniform4f(P.u.Q, q[0], q[1], q[2], q[3]); gl.uniform1f(P.u.M, grid ? morph : 1);
      gl.uniform1f(P.u.L, lit); gl.uniform1f(P.u.F, flick); gl.uniform1f(P.u.A, a); gl.uniform1i(P.u.T, 0); gl.uniform1i(P.u.U, 1);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, t1); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t0);
      gl.bindBuffer(gl.ARRAY_BUFFER, grid ? this.bGrid : this.bQuad); gl.enableVertexAttribArray(0); gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 16, 0); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 16, 8);
      if (grid) { gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.bIdx); gl.drawElements(gl.TRIANGLES, this.nIdx, gl.UNSIGNED_SHORT, 0); } else gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
    if (body > 0) run(this.pBody, this.t_lit, this.t_unlit, alpha * body, false);
    if (front) {
      let t = this.textures.get(front); gl.activeTexture(gl.TEXTURE0);
      if (!t) { t = this.tex(front.c, true); this.textures.set(front, t); front.dirty = false; }
      else if (front.dirty) { this.upload(t, front.c); front.dirty = false; }
      run(this.pFront, t, this.t_rib, alpha, true);
    }
  }
}
const GB_QUAD = [[0, 0], [1, 0], [0, 1], [1, 0], [1, 1], [0, 1]];
const gbFlick = (t, k = 0) => 1 + .035 * Math.sin(t * 9.1 + k * 3) + .025 * Math.sin(t * 21.7 + k) + .02 * Math.sin(t * 5.3 + k * 7); // 촛불 흔들림
