// Photographs in 3D space, tied by threads to places and subjects ("hubs").
// mode: web (everything) | ring (one hub gathered around you) | wall (the archive).
// `inside` is the photograph you have stepped into, or null.
(async () => {
const $ = s => document.querySelector(s), canvas = $('#gl'), calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(2 - 2 * t, 3) / 2;
const two = n => String(n).padStart(2, '0');
const gl = canvas.getContext('webgl2', { antialias: true, alpha: false });
const say = (t, p) => { $('#ot').textContent = t; $('#op').textContent = p; };
if (!gl) { $('#title').className = 'on'; $('#in').className = 'off'; say('', 'This site needs WebGL 2, which this browser has turned off.'); return; }

// ---- the photographs and what connects them
let P;
try { P = await (await fetch('photos.json', { cache: 'no-cache' })).json(); } catch (e) { say('', 'The photographs did not load. Reload the page to try again.'); return; }
// added by scripts/instagram.py: each photograph has its own files in ig/ and a small thumbnail on a sheet in mini/.
// "<post>.2" and so on are the rest of a post (`of`); they share its caption and date, and its place and subjects unless they have their own
const SHEETS = Math.ceil(P.length / 30);
P.forEach((p, n) => p.slot = n);
const MINI = 1e4, POOL = 2e4, BW = 'Black and white', lead = Object.fromEntries(P.map(p => [p.id, p]));
try {
  const { photos } = await (await fetch('instagram.json', { cache: 'no-cache' })).json();
  for (const q of photos) {
    const own = `ig/${q.id}`, slot = q.i >= 0 ? MINI + q.i : -1, of = lead[q.id.split('.')[0]];
    if (!q.id.includes('.')) P.push(lead[q.id] = { ...q, own, slot });
    else if (of) P.push({ ...q, own, slot, of, c: of.c, p: of.p, d: of.d, t: of.t, g: q.g ?? of.g, s: q.s ?? [...of.s.filter(x => x !== BW), ...(q.h === 9 ? [BW] : [])] });
  }
} catch (e) { console.error(e); }
canvas.setAttribute('aria-label', canvas.getAttribute('aria-label').replace(/\d+/, P.length));
// photos with a larger file in walk/, in walking order, with the point each opens from
const BIG = { Dd8u6zNERx8: [.5, .6], Dejfamnke_Y: [.48, .5], DQNaV5zEeJr: [.5, .6], DQHCGynkb24: [.5, .45], DSUoGCPEQvR: [.5, .5], DTnLAwTkSO_: [.5, .55], DUgEkNVkTw: [.42, .5] };
const ORDER = ['Dd8u6zNERx8','Dejfamnke_Y','DQNaV5zEeJr','DQHCGynkb24','DSUoGCPEQvR','DTnLAwTkSO_','DUgEkNVkTw-','DVEiTwukTCB','DSkdKV1ET3c','DWM0yLlANa0','DXSgkxJADQk','DYKBX_ZkQPx','DZtKvDsGFVd','DdAaC7wkYsO','DZ5dDaNkVJ2','DOOIClAkSdo','DcQlfUHEf5_','DcoZ91qETIW','DcmBshwGMpO','DUOQtg9EUp-','Dc8ypTwkXxx','DOQpyMqkZ6Z','DSM9TZ0kWFe','DSBZC7-kRoX','DeDl5drEXDj','DZKoITYkZzh','DZDXQBHEdjX','DcBJlUFkQz4','DN8_bQKkRFt','DZNNZr_EXlI','DWd8PmDkez6'];
const hubs = [], hub = {};
const tie = (name, kind, p) => { const h = hub[name] ||= (hubs.push({ name, kind, of: [] }), hubs.at(-1)); h.of.push(p); p.ties.push(h); };
let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
P.forEach((p, n) => {
  p.n = n; p.ties = []; p.walk = ORDER.indexOf(p.id); p.focus = BIG[p.id] || [.5, .5];
  p.rgb = [1, 3, 5].map(i => parseInt(p.k.slice(i, i + 2), 16) / 255);
  p.h1 = Math.sqrt(6.6 / p.r); p.w1 = p.h1 * p.r;
  if (p.g) tie(p.g, 'p', p); p.s.forEach(s => tie(s, 's', p));
  p.dim = 1; p.glow = 0; p.have = 0; p.size = 1; p.seen = 0;
});
const edges = P.filter(p => !p.of).flatMap(p => p.ties.map(h => ({ p, h, a: 0 })));
const rank = (a, b) => (a.walk < 0) - (b.walk < 0) || a.walk - b.walk || b.t - a.t;
hubs.forEach(h => h.of.sort(rank));

// ---- search: every word typed must be in a photograph's caption, place, date, subjects or description. An unfinished word matches by how it begins
const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’]/g, ''), split = s => plain(s).match(/[\p{L}\p{N}]+/gu) || [];
const SKIP = new Set(['a', 'an', 'and', 'at', 'by', 'in', 'of', 'on', 'the', 'to', 'with']);
// other ways to ask for something: these come after the photographs that match as typed
const ALSO = { autumn: ['fall'], fall: ['autumn'], beach: ['sea'], ocean: ['sea'], sea: ['ocean'], sunset: ['low sun'], sunrise: ['low sun'], night: ['after dark'], fog: ['mist'], foggy: ['mist', 'fog'], mist: ['fog'], misty: ['mist', 'fog'], bw: ['black white'], monochrome: ['black white'], nyc: ['new york'], manhattan: ['new york'], xmas: ['christmas'], forest: ['woods', 'trees'], woods: ['forest', 'trees'], animal: ['birds animals'], bird: ['birds animals'], water: ['sea', 'river', 'harbor'], city: ['cities'], town: ['towns'], boat: ['ship', 'sailboat'], street: ['road'], road: ['street'] };
P.forEach(p => p.words = [...new Set(split([p.c, p.p, p.d, p.g, ...p.s, p.w || ''].join(' ')))]);
const seek = q => {
  let L = split(q); const kept = L.filter(w => !SKIP.has(w)); if (kept.length) L = kept;
  const ends = /^(s|es|y|gy|ny|ing|ed)?$/, whole = {}, is = (p, w) => p.words.some(x => x.startsWith(w) && ends.test(x.slice(w.length))), has = (p, w) => (whole[w] ??= P.some(p => p.words.includes(w) || p.words.includes(w + 's'))) ? is(p, w) : p.words.some(x => x.startsWith(w)), one = w => w.length < 4 || !/[^s]s$/.test(w) ? w : w.length > 4 && w.endsWith('ies') ? w.slice(0, -3) + 'y' : w.replace(/((ch|sh|x|ss|bus)(?=es$))?e?s$/, (m, k) => k ? k : m === 'es' ? 'e' : '');
  const near = L.map(w => ALSO[w] || ALSO[one(w)] || []);
  return P.flatMap(p => { let tier = 0; for (let i = 0; i < L.length; i++) { if (has(p, one(L[i]))) continue; if (!near[i].some(s => s.split(' ').every(w => has(p, w)))) return []; tier = 1; } p.tier = tier; return [p]; });
};

// ---- the web: a small force simulation, the same every visit. The rest of a post hangs around its first photograph
const ROOM = Math.max(1, Math.cbrt(P.length / 250) * .8); // more photographs, more space
{
  const N = [...hubs, ...P.filter(p => !p.of)], F = N.map(() => [0, 0, 0]);
  N.forEach((o, i) => { const u = rnd() * 2 - 1, a = rnd() * 6.283, r = (i < hubs.length ? 20 : 26) * Math.cbrt(rnd()), q = Math.sqrt(1 - u * u); o.web = [r * q * Math.cos(a), r * u, r * q * Math.sin(a)]; o.i = i; });
  for (let k = 0; k < 260; k++) {
    const cool = .9 * (1 - k / 260) + .05;
    F.forEach(f => f[0] = f[1] = f[2] = 0);
    for (let i = 0; i < N.length; i++) for (let j = i + 1; j < N.length; j++) {
      const a = N[i].web, b = N[j].web, x = a[0] - b[0], y = a[1] - b[1], z = a[2] - b[2], d2 = x * x + y * y + z * z + .1;
      const f = (j < hubs.length ? 60 : 9) / d2 + (d2 < 13 ? .35 : 0), fx = x * f, fy = y * f, fz = z * f;
      F[i][0] += fx; F[i][1] += fy; F[i][2] += fz; F[j][0] -= fx; F[j][1] -= fy; F[j][2] -= fz;
    }
    for (const { p, h } of edges) for (let c = 0; c < 3; c++) {
      const f = (h.web[c] - p.web[c]) * (h.kind === 'p' ? .13 : .1) / Math.sqrt(p.ties.length);
      F[p.i][c] += f; F[h.i][c] -= f / Math.sqrt(h.of.length);
    }
    N.forEach((o, i) => { const l = Math.hypot(...F[i]) || 1, s = Math.min(l, 1.6) / l * cool; for (let c = 0; c < 3; c++) o.web[c] += F[i][c] * s - o.web[c] * .006; });
  }
  const m = [0, 1, 2].map(c => N.reduce((s, o) => s + o.web[c], 0) / N.length), R = N.map(o => Math.hypot(...o.web.map((v, c) => v - m[c]))).sort((a, b) => a - b)[Math.floor(N.length * .9)];
  N.forEach(o => { o.web = o.web.map((v, c) => (v - m[c]) * 30 * ROOM / R * (c === 1 ? .7 : 1.08)); o.pos = [...o.web]; o.to = o.web; });
  const count = new Map();
  for (const p of P) if (p.of) { const k = (count.get(p.of) || 0) + 1, y = 1 - 2 * ((k * .618 + p.of.n * .37) % 1), a = k * 2.4 + p.of.n, q = Math.sqrt(1 - y * y), r = 3.2 * Math.cbrt(k + 1); count.set(p.of, k); p.web = [q * Math.cos(a) * r * 1.2, y * r * .9, q * Math.sin(a) * r * 1.2].map((v, c) => v + p.of.web[c]); p.pos = [...p.web]; p.to = p.web; }
}

// ---- WebGL
const prog = (v, f) => {
  const p = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) {
    const o = gl.createShader(t); gl.shaderSource(o, '#version 300 es\nprecision highp float;precision highp sampler2DArray;\n' + s); gl.compileShader(o);
    if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(o));
    gl.attachShader(p, o);
  }
  gl.linkProgram(p); const u = {};
  for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); }
  return { p, u };
};
const NIGHT = 'const vec3 N=vec3(.043,.051,.047);';
const cards = prog(`layout(location=0) in vec4 a; layout(location=1) in vec4 b; layout(location=2) in vec4 c;
  uniform mat4 V; uniform vec3 eye; uniform float far,flatten; out vec2 v; out vec2 e; flat out float n; out float k; out float g; flat out vec4 col;
  void main(){ vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1); vec3 f=normalize(mix(normalize(eye-a.xyz),vec3(0,0,1),flatten)), r=normalize(cross(vec3(0,1,0),f)), u=cross(f,r);
    float d=distance(eye,a.xyz); vec3 w=a.xyz+r*(q.x-.5)*b.x+u*(q.y-.5)*b.y; gl_Position=V*vec4(w,1);
    vec2 s=min(vec2(1),vec2(b.x/b.y,b.y/b.x)); v=vec2(q.x,1.-q.y)*(s-.012)+.006; e=q; n=a.w; g=b.w; col=c;
    k=b.z*exp(-pow(max(0.,d-far*.35)/far,1.4)*1.15); }`, `
  in vec2 v; in vec2 e; flat in float n; in float k; in float g; flat in vec4 col; out vec4 o; uniform sampler2DArray T,S,Q; ${NIGHT}
  vec3 at(sampler2DArray A,int i,ivec2 g,vec2 dx,vec2 dy){ int m=g.x*g.y,c=i%m; vec2 z=vec2(g); return textureGrad(A,vec3((vec2(c%g.x,c/g.x)+v)/z,i/m),dx/z,dy/z).rgb; }
  void main(){ int i=int(n+.5); vec2 dx=dFdx(v),dy=dFdy(v); vec3 x=col.rgb*.6;
    if(col.a>0.) x=mix(x,i<${MINI}?at(T,i,ivec2(6,5),dx,dy):i<${POOL}?at(S,i-${MINI},ivec2(12,10),dx,dy):at(Q,i-${POOL},ivec2(6,5),dx,dy),col.a);
    o=vec4(mix(N,x*(1.+g*.12),clamp(k,0.,1.)),1); }`);
const lines = prog(`layout(location=0) in vec3 a; layout(location=1) in vec3 b; layout(location=2) in vec2 c; uniform mat4 V; uniform vec3 eye; uniform float far; out float s; out float k; out float r;
  void main(){ s=float(gl_VertexID)/20.; vec3 m=(a+b)*.5*.86+vec3(0,-.6,0); vec3 w=mix(mix(a,m,s),mix(m,b,s),s); gl_Position=V*vec4(w,1); k=c.x*exp(-pow(max(0.,distance(eye,w)-far*.35)/far,1.4)*1.3); r=c.y; }`, `
  in float s; in float k; in float r; out vec4 o; uniform float T;
  void main(){ float p=fract(T*.07+r)*1.5-.25; float g=exp(-pow((s-p)*16.,2.)); o=vec4(vec3(.93,.9,.82),k*(1.+g*2.2)); }`);
const scene = prog(`out vec2 v; void main(){ vec2 p=vec2(gl_VertexID&1,gl_VertexID>>1)*2.; v=vec2(p.x,1.-p.y); gl_Position=vec4(p*2.-1.,0,1); }`, `
  in vec2 v; out vec4 o; uniform sampler2D A,B; uniform vec2 sa,sb,fa,fb,la,lb,m; uniform float t,alpha;
  float L(vec3 c){ return dot(c,vec3(.299,.587,.114)); }
  vec2 fit(vec2 p,vec2 s,vec2 f,float z){ vec2 q=(1.-s)*f+p*s,c=(1.-s)*f+f*s; return c+(q-c)/z; }
  float near(sampler2D T,vec2 u,vec2 l){ return 1.-clamp((L(textureLod(T,u,6.).rgb)-l.x)/(l.y-l.x),0.,1.); }
  void main(){ float za=1.03+t*t*1.5; vec2 ua=fit(v,sa,fa,za); float n=near(A,ua,la);
    ua=fit(v,sa,fa,za*(1.+n*(.02+.09*t)))+m*(n-.4)*.012*sa;
    vec2 ub=fit(v,sb,fb,1.03+.10*(1.-t)*(1.-t)); float nb=near(B,ub,lb); ub=fit(v,sb,fb,(1.03+.10*(1.-t)*(1.-t))*(1.+nb*.02))+m*(nb-.4)*.012*sb;
    vec3 a=texture(A,ua).rgb,b=texture(B,ub).rgb;
    float fine=1.-clamp((L(textureLod(A,ua,2.6).rgb)-la.x)/(la.y-la.x),0.,1.);
    float key=fine*.62+clamp(length((v-fa)*vec2(1.,.8)),0.,1.)*.38, open=smoothstep(key-.12,key+.12,t*1.28-.13);
    o=vec4(mix(a*(1.-.35*t),b,open),alpha); }`);
const buf = (n, layout) => {
  const va = gl.createVertexArray(), b = gl.createBuffer(), w = layout.reduce((s, x) => s + x, 0), d = new Float32Array(n * w);
  gl.bindVertexArray(va); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d.byteLength, gl.DYNAMIC_DRAW);
  layout.reduce((o, x, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, x, gl.FLOAT, false, w * 4, o * 4); gl.vertexAttribDivisor(i, 1); return o + x; }, 0);
  return { va, b, d, w };
};
const TRAIL = 60, cardBuf = buf(P.length, [4, 4, 4]), lineBuf = buf(edges.length + TRAIL, [3, 3, 2]), none = gl.createVertexArray();

// thumbnails, in three texture arrays: contact sheets of the first photographs, sheets of small ones for the rest,
// and a pool of larger ones, filled with whichever of the rest are big on screen
const small = Math.min(innerWidth, innerHeight) < 700, TW = small ? 1260 : 1680, TH = small ? 1050 : 1400, SW = small ? 1080 : 1680, SH = small ? 900 : 1400;
const layers = (unit, w, h, n) => {
  const t = gl.createTexture(), A = { t, unit, wait: [] }; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 4, gl.RGBA8, w, h, Math.max(1, n));
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, k, gl.CLAMP_TO_EDGE);
  // a picture shows once the smaller copies of its layer are made, which `settle` does for several at a time
  A.put = (im, x, y, z, then) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, x, y, z, im.width, im.height, 1, gl.RGBA, gl.UNSIGNED_BYTE, im); im.close(); A.wait.push(then); };
  A.settle = () => { if (!A.wait.length) return; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); A.wait.splice(0).forEach(f => f()); };
  return A;
};
const rest = P.filter(p => p.own), onSheet = Map.groupBy ? Map.groupBy(rest.filter(p => p.slot >= 0), p => (p.slot - MINI) / 120 | 0) : rest.filter(p => p.slot >= 0).reduce((m, p) => { const k = (p.slot - MINI) / 120 | 0; m.has(k) ? m.get(k).push(p) : m.set(k, [p]); return m; }, new Map());
const CELLS = rest.length ? small ? 90 : 180 : 0, arr = layers(0, TW, TH, SHEETS), minis = layers(2, SW, SH, Math.max(0, ...onSheet.keys()) + 1), pool = layers(3, TW, TH, CELLS / 30);
const sheet = async (A, url, w, h, z, L) => { const im = await createImageBitmap(await (await fetch(url)).blob(), { resizeWidth: w, resizeHeight: h, resizeQuality: 'high' }); A.put(im, 0, 0, z, () => L.forEach(p => { p.thumb = true; p.have ||= .001; })); };
const sheets = Promise.all([...Array(SHEETS).keys()].map(i => sheet(arr, `thumb/${two(i)}.webp`, TW, TH, i, P.slice(i * 30, i * 30 + 30).filter(p => !p.own)))).catch(e => console.error(e));
sheets.then(async () => { for (const [i, L] of onSheet) await sheet(minis, `mini/${two(i)}.webp?${L.length}`, SW, SH, i, L).catch(e => console.error(e)); });
// the pool: called a few times a second
const cells = Array(CELLS).fill(null); let loading = 0;
const sharpen = () => {
  const px = canvas.height / (2 * TAN), big = [];
  rest.forEach(p => { const s = sc[p.n]; if (!s || p.dim < .3 || s[0] < -80 || s[0] > W + 80 || s[1] < -80 || s[1] > H + 80) return; const d = px * p.size * Math.max(p.w1, p.h1) / s[2]; if (d > SW / 12 * 1.15) big.push([d, p]); });
  const want = new Set(big.sort((a, b) => b[0] - a[0]).slice(0, CELLS).map(b => b[1]));
  for (const p of want) {
    if (loading > 7) break; if (p.cell >= 0 || p.lost) continue;
    let k = cells.indexOf(null); if (k < 0) k = cells.findIndex(o => !want.has(o) && o.sharp); if (k < 0) break;
    const o = cells[k]; if (o) { o.cell = -1; o.sharp = false; if (!o.thumb) o.have = 0; }
    cells[k] = p; p.cell = k; loading++; const C = TW / 6;
    fetch(p.own + '-s.webp').then(r => { if (!r.ok) throw Error(r.status); return r.blob(); }).then(b => createImageBitmap(b, { resizeWidth: Math.round(C * Math.min(1, p.r)), resizeHeight: Math.round(C * Math.min(1, 1 / p.r)), resizeQuality: 'high' }))
      .then(im => pool.put(im, k % 6 * C, (k % 30 / 6 | 0) * C, k / 30 | 0, () => { p.sharp = true; p.have ||= .001; })).catch(e => { console.error(e); cells[k] = null; p.cell = -1; p.lost = true; }).finally(() => loading--);
  }
};

// full-size photographs, a handful kept at a time
const file = p => p.own ? p.own + '.webp' : p.walk >= 0 ? `walk/${two(p.walk)}.webp` : null; // null: in a full/ sheet
const big = new Map(), blobs = new Map();
const load = p => {
  if (big.has(p)) { const v = big.get(p); big.delete(p); big.set(p, v); return v.ready; }
  const e = { tex: null }; big.set(p, e);
  e.ready = (async () => {
    let im;
    if (file(p)) im = await createImageBitmap(await (await fetch(file(p))).blob());
    else {
      const s = p.n >> 2, k = p.n % 4; if (!blobs.has(s)) { blobs.set(s, fetch(`full/${two(s)}.webp`).then(r => r.blob())); if (blobs.size > 12) blobs.delete(blobs.keys().next().value); }
      im = await createImageBitmap(await blobs.get(s), k % 2 * 1400, (k >> 1) * 1400, Math.round(1400 * Math.min(1, p.r)) - 1, Math.round(1400 * Math.min(1, 1 / p.r)) - 1);
    }
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    im.close(); e.tex = t;
    for (const [q, o] of big) if (big.size > 13 && q !== inside && q !== onward && q !== ahead && q !== p && o.tex) { gl.deleteTexture(o.tex); big.delete(q); }
  })().catch(x => { big.delete(p); throw x; });
  e.ready.catch(() => {});
  return e.ready;
};

// ---- where you are
const FOV = 50 * Math.PI / 180, TAN = Math.tan(FOV / 2);
let W = 1, H = 1, asp = 1, mode = 'web', ring = null, sort = 'date', wallH = 0, around = 21, tilt = .35, found = null; // found: { q, list } while the wall shows a search
let inside = null, onward = null, f = 0, goal = 0, fly = null, enter = 0, trail = [], branches = [], hover = null, seenAt = 0;
const cam = { flat: 0, off: 0, yaw: .5, pitch: .12, dist: 74, at: [0, 0, 0], y: 0 }, want = { yaw: .5, pitch: .12, dist: 74, at: [0, 0, 0], y: 0 };
let pose = null, set = null, wallList = [], touched = 0, outBox = null;
const size = () => { const d = Math.min(devicePixelRatio || 1, small ? 2 : 1.75); W = innerWidth; H = innerHeight; asp = W / H; canvas.width = W * d; canvas.height = H * d; if (mode === 'wall') hang(); if (mode === 'ring') gather(ring); };
const wide = () => (asp > 1.3 ? 66 : 60) * ROOM * Math.max(1, .95 / asp);
const dirOf = (yaw, pitch) => [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
// a pose is an eye point and the direction looked from (target = eye - dir)
const free = () => { const d = dirOf(cam.yaw, cam.pitch); return { eye: cam.at.map((v, i) => v + d[i] * cam.dist), yaw: cam.yaw, pitch: cam.pitch }; };
const fill = (p, yaw, pitch) => { const d = Math.min(p.h1, p.w1 / asp) / (2 * TAN) * .97, v = dirOf(yaw, pitch); return { eye: p.pos.map((x, i) => x + v[i] * d), yaw, pitch }; };
const turn = (a, b) => { let d = (b - a) % 6.28318; if (d > 3.14159) d -= 6.28318; if (d < -3.14159) d += 6.28318; return a + d; };
const between = (a, b, t) => ({ eye: a.eye.map((v, i) => mix(v, b.eye[i], t)), yaw: mix(a.yaw, turn(a.yaw, b.yaw), t), pitch: mix(a.pitch, b.pitch, t) });

const nav = () => {
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', mode === 'wall' ? 'wall' in b.dataset && !found : mode === 'ring' && b.dataset.hub === ring.name));
  document.querySelectorAll('#sort button').forEach(b => { b.classList.toggle('on', b.dataset.s === sort); b.setAttribute('aria-pressed', b.dataset.s === sort); });
  $('#sort').hidden = mode !== 'wall'; $('#index').hidden = $('#zoom').hidden = mode !== 'web'; requestAnimationFrame(() => outBox = $('#out').getBoundingClientRect()); $('#out').classList.toggle('wall', mode === 'wall'); $('#all').hidden = mode === 'web';
  if (mode === 'web') say('And some more.', 'Scroll into any photograph, or pick a place or a subject.');
  if (mode === 'ring') say(ring.name, `${ring.of.length} photographs around you. Scroll into any one.`);
  if (mode === 'wall' && !found) say('The archive', `${P.length} photographs. Scroll down for more.`);
  if (found) { const n = found.list.length; say(`“${found.q}”`, n ? `${n} photograph${n > 1 ? 's' : ''}.${wallH > 2 * want.dist * TAN ? ' Scroll down for more.' : ''}` : 'Nothing found. Try one simple word, like bridge, snow or lantern.'); }
  $('#sort').hidden ||= !!found && found.list.length < 2; if (!found && $('#q').value) $('#q').value = '';
};
const show = () => { $('#out').classList.toggle('off', !!inside || intro); $('#in').classList.toggle('off', !inside || intro); $('#zoom').classList.toggle('off', !!inside || intro); $('#turn').classList.toggle('off', intro || mode !== 'ring' && !inside);
  $('#prev').ariaLabel = inside ? 'Previous photograph' : 'Look left'; $('#fwd').ariaLabel = inside ? 'Next photograph' : 'Look right';
  $('#back').textContent = mode === 'web' ? 'All photographs' : mode === 'wall' ? found ? 'Back to the search' : 'Back to the archive' : `Back to ${(set?.hub && !set.free && !ring.of.includes(inside) ? set.hub : ring).name}`; if (!inside) whole(false); sync(); $('#shade').classList.remove('off'); };
const web = () => {
  mode = 'web'; ring = found = null; P.forEach(p => { p.to = p.web; p.dimTo = 1; }); hubs.forEach(h => { h.to = h.web; });
  want.at = [0, 0, 0]; want.dist = wide(); want.pitch = .12; nav();
};
// one hub gathered into a ring, with you at its center
const gather = h => {
  mode = 'ring'; ring = h; found = null; const L = h.of, gap = .9; let rows = L.length > 44 ? 4 : L.length > 18 ? 3 : L.length > 6 ? 2 : 1, hh = rows === 1 ? 7.5 : rows === 2 ? 5.6 : rows === 3 ? 4.5 : 3.7, R = 21;
  // too many for that ring: a larger one, taller too
  const long = L.reduce((s, p) => s + p.r * hh + gap, 0); if (long > rows * 6.2 * R) { rows = Math.max(4, Math.round(Math.sqrt(long * 1.5 / (6.2 * (hh + gap))))); R = Math.max(21, long / rows / 6.2 * 1.02); }
  around = R; tilt = Math.max(.35, Math.atan(rows * (hh + gap) / 2 / R) - .2);
  const w = L.reduce((s, p) => s + p.r * hh + gap, 0) / rows; let row = 0, x = 0; const lay = [[]];
  L.forEach(p => { if (x > w * (row + 1) && row < rows - 1) lay[++row] = []; lay[row].push(p); x += p.r * hh + gap; });
  lay.forEach((q, i) => { const tot = q.reduce((s, p) => s + p.r * hh + gap, 0), squeeze = Math.min(1, 6.2 * R / tot); let a = -tot / 2; for (const p of q) { const c = (a + (p.r * hh + gap) / 2) * squeeze / R; a += p.r * hh + gap; p.to = [Math.sin(c) * R, ((rows - 1) / 2 - i) * (hh + gap), -Math.cos(c) * R]; p.sizeTo = hh / p.h1 * squeeze; p.dimTo = 1; } });
  const on = new Set(L); for (const p of P) if (!on.has(p)) { const l = Math.hypot(...p.web) || 1; p.to = p.web.map(v => v / l * (R + 41 + l)); p.dimTo = .35; }
  for (const o of hubs) o.to = o === h ? [0, -11, 0] : o.web.map(v => v * 2.6);
  want.at = [0, 0, 0]; want.dist = .1; want.yaw = turn(want.yaw, 0) ; want.pitch = 0; nav();
};
// the archive: justified rows on one long wall
const hang = () => {
  mode = 'wall'; ring = null; const tier = (a, b) => found && sort === 'date' ? a.tier - b.tier : 0, by = { date: (a, b) => b.t - a.t, light: (a, b) => b.l - a.l, color: (a, b) => a.h - b.h || b.l - a.l }[sort], L = [...(found ? found.list : P)].sort((a, b) => tier(a, b) || by(a, b));
  if (found) { const on = new Set(L); for (const p of P) if (!on.has(p)) { p.to = [p.web[0] * 2, p.web[1] * 2, -140]; p.dimTo = 0; } }
  const span = asp < .8 ? 17 : asp < 1.3 ? 34 : 52, hh = asp < .8 ? 5.4 : 7.4, gap = .7; let y = 0, row = [], sum = 0;
  const flush = full => { const h = full ? (span - gap * (row.length - 1)) / sum : hh; let x = -span / 2; for (const p of row) { p.to = [x + p.r * h / 2, -y - h / 2, 0]; p.sizeTo = h / p.h1; p.dimTo = 1; x += p.r * h + gap; } y += h + gap; row = []; sum = 0; };
  for (const p of L) { row.push(p); sum += p.r; if (sum * hh + gap * (row.length - 1) >= span) flush(true); } if (row.length) flush(false);
  wallH = y; wallList = L; hubs.forEach(h => { h.to = h.web.map((v, i) => i === 2 ? v - 70 : v * 2); });
  const margin = asp < 1.3 ? 0 : .22; want.dist = span * 1.07 / (1 - margin) / (2 * TAN * asp); const shift = -span * margin / (1 - margin) / 2; want.yaw = turn(want.yaw, 0); want.pitch = 0; const half = want.dist * TAN; want.at = [shift, clamp(want.at[1], -y + half * .7, -half * .72), 0]; nav();
};
// the search bar: the wall, with only what matches
const search = q => { q = q.trim(); if (!split(q).length) return found && go(web); if (found?.q === q && !inside) return; const box = $('#q'), typing = document.activeElement === box; go(() => { found = { q, list: seek(q) }; if (!typing) box.value = q; want.at[1] = 0; hang(); }); if (typing) box.focus({ preventScroll: true }); };
const go = fn => { endIntro(); if (inside) leave(); fn(); show(); };

// ---- which photographs a photograph leads to
const apart = (a, b) => Math.hypot(...a.rgb.map((v, i) => v - b.rgb[i]));
const kin = p => {
  const used = new Set([p]), out = [], pick = (label, list, score, h) => { const c = list.filter(q => !used.has(q)); if (!c.length) return; const q = c.reduce((m, x) => score(x) < score(m) ? x : m); used.add(q); out.push({ p: q, label, h }); };
  const fresh = q => trail.includes(q) ? 5 : 0;
  const L = set.list, at = L.indexOf(p); [1, -1].forEach(d => used.add(L[(at + d + L.length) % L.length]));
  if (p.g) pick(`Same place`, hub[p.g].of, q => fresh(q) + apart(p, q) - q.s.filter(s => p.s.includes(s)).length * .12, hub[p.g]);
  const s = p.ties.filter(h => h.kind === 's' && h !== ring).sort((a, b) => a.of.length - b.of.length)[0];
  if (s) pick(s.name, s.of, q => fresh(q) + apart(p, q) + (q.g === p.g ? .3 : 0), s);
  pick('Similar light', P.filter(q => q.g !== p.g || !p.g), q => fresh(q) + apart(p, q) + (q.s.some(s => p.s.includes(s)) ? .15 : 0));
  return out.slice(0, 3);
};
// what the arrows leaf through: the ring or wall you came from, else the photograph's own place
const choose = (p, h) => {
  if (h && h.of.includes(p)) set = { hub: h, name: h.name, list: h.of };
  else if (set && set.list.includes(p)) return;
  else { h = p.ties[0]; set = h ? { hub: h, name: h.name, list: h.of, free: true } : { name: 'all photographs', list: P, free: true }; }
};
// the endless walk: always on to the closest relative you have not just seen
let ahead = null, push = 0, aim = null; const steps = [];
const beyond = p => {
  const lately = new Set(steps.slice(-150)); let best = null, bs = 1e9;
  for (const q of P) { if (q === p || lately.has(q)) continue; const shared = p.ties.filter(h => q.ties.includes(h)).length, v = apart(p, q) - shared * .11 + (shared ? 0 : .35); if (v < bs) { bs = v; best = q; } }
  return best;
};
const keepGoing = () => { if (inside && ahead) walkTo(ahead); };
const retrace = () => { if (!inside || onward || fly || document.body.classList.contains('move')) return; if (trail.length < 2) return leave(); trail.pop(); walkBack(trail.pop()); };
const turnTo = d => { if (!inside) { touched = performance.now(); want.yaw += d * (mode === 'ring' ? -.7 : .7); return; } const L = set.list, q = L[(L.indexOf(inside) + d + L.length) % L.length]; if (q !== inside) d > 0 ? walkTo(q) : walkBack(q); };
const thumb = (el, p) => { if (p.own) { el.style.cssText = `aspect-ratio:${clamp(p.r, .8, 1.8)};background:url(${p.own}-s.webp) center/cover`; if (p.r < .8) el.style.aspectRatio = p.r; return; } const w = Math.min(1, p.r), h = Math.min(1, 1 / p.r), k = p.n % 30; el.style.cssText = `aspect-ratio:${clamp(p.r, .8, 1.8)};background-image:url(thumb/${two(p.n / 30 | 0)}.webp);background-size:${600 / w}% ${500 / h}%;background-position:${k % 6 / (6 - w) * 100}% ${(k / 6 | 0) / (5 - h) * 100}%`; if (p.r < .8) el.style.aspectRatio = p.r; };
const arrive = p => {
  p.seen = 1; choose(p); whole(false); f = goal = 0; onward = null; seenAt = performance.now();
  $('#ct').textContent = p.c || p.g || 'Untitled'; $('#cp').textContent = [p.p !== p.c && p.p, p.d].filter(Boolean).join(', ');
  $('#cn').textContent = `${set.list.indexOf(p) + 1} of ${set.list.length} in ${set.name}`;
  $('#cs').replaceChildren(...p.ties.map(h => { const b = document.createElement('button'); b.textContent = h.name; b.onclick = () => go(() => gather(h)); return b; }));
  branches = kin(p);
  $('#next').replaceChildren(...branches.map(b => { const e = document.createElement('button'), i = document.createElement('i'); thumb(i, b.p); e.append(i, b.label); e.setAttribute('aria-label', `${b.label}: ${b.p.c || b.p.g || 'Untitled'}`); e.onclick = () => walkTo(b.p, b.h); return e; }));
  steps.push(p); ahead = beyond(p); push = 0; load(ahead); branches.forEach(b => load(b.p)); { const L = set.list, k = L.indexOf(p); load(L[(k + 1) % L.length]); load(L[(k - 1 + L.length) % L.length]); } document.body.classList.remove('move');
};
const stepIn = p => { if (fly) return; hover = null; set = mode === 'ring' && ring.of.includes(p) ? { hub: ring, name: ring.name, list: ring.of } : mode === 'wall' ? { name: found ? `“${found.q}”` : 'the archive', list: wallList } : null; load(p); inside = p; trail.push(p); arrive(p); fly = { t: 0, from: pose, dir: 1, s: 1.9 }; const d = pose.eye.map((v, i) => v - p.pos[i]), l = Math.hypot(...d) || 1; fly.yaw = Math.atan2(d[0], d[2]); fly.pitch = clamp(Math.asin(d[1] / l), -.9, .9); show(); };
const leave = (slow = 1.9) => {
  if (!inside) return; const p = inside; onward = null; f = goal = 0; document.body.classList.remove('move');
  if (mode === 'web') { want.at = p.web.map(v => v * .55); want.dist = Math.max(30, wide() * .8); }
  if (mode === 'ring') { if (!ring.of.includes(p) && !set.free) gather(set.hub); if (mode === 'ring' && ring.of.includes(p)) { want.yaw = turn(want.yaw, Math.atan2(-p.to[0], -p.to[2])); want.pitch = clamp(Math.atan(-p.to[1] / around), -tilt, tilt); } }
  if (mode === 'wall') want.at[1] = p.to[1];
  Object.assign(cam, { at: [...want.at], dist: want.dist, yaw: want.yaw, pitch: want.pitch });
  fly = { t: 0, dir: -1, s: slow, p, yaw: cam.yaw, pitch: cam.pitch }; inside = null; show(); if (document.activeElement !== $('#q')) canvas.focus({ preventScroll: true });
};
const walk = async (p, h, ahead) => {
  if (!inside || onward || fly || p === inside) return; const cur = inside; document.body.classList.add('move'); whole(false);
  try { await load(p); } catch (e) { document.body.classList.remove('move'); return; }
  if (inside !== cur || onward) return; if (h !== undefined) { set = null; choose(p, h); }
  if (ahead) { onward = p; f = 0; goal = 1; } else { inside = p; trail.push(p); onward = cur; f = 1; goal = 0; }
};
const walkTo = (p, h) => walk(p, h, true), walkBack = p => walk(p, undefined, false);

// the whole photograph, uncropped
const whole = async on => {
  const c = $('#whole'), was = !c.hidden; if (!on) { c.hidden = true; $('#full').textContent = 'Whole photograph'; document.body.classList.remove('bare'); return; }
  const p = inside, w = Math.round(1400 * Math.min(1, p.r)) - 1, h = Math.round(1400 * Math.min(1, 1 / p.r)) - 1; let im;
  if (file(p)) im = await createImageBitmap(await (await fetch(file(p))).blob());
  else { const s = p.n >> 2, k = p.n % 4; im = await createImageBitmap(await (blobs.get(s) || fetch(`full/${two(s)}.webp`).then(r => r.blob())), k % 2 * 1400, (k >> 1) * 1400, w, h); }
  if (inside !== p || onward) return; c.width = im.width; c.height = im.height; c.getContext('2d').drawImage(im, 0, 0); im.close(); c.hidden = false; $('#full').textContent = 'Fill the screen'; document.body.classList.add('bare');
};

// the address follows you, so the browser's back button works
const slug = n => n.toLowerCase().replace(/ /g, '-'), here = () => inside ? `photo-${inside.n + 1}` : found ? 'search=' + encodeURIComponent(found.q) : mode === 'wall' ? 'archive' : mode === 'ring' ? slug(ring.name) : 'all';
let syncing = 0; const sync = swap => { clearTimeout(syncing); syncing = setTimeout(() => { if (intro || location.hash === '#' + here()) return; swap || !inside && found && location.hash.startsWith('#search=') ? location.replace('#' + here()) : location.hash = here(); }, 0); };
const route = () => {
  const h = location.hash.slice(1); if (!h || h === here()) return; const m = h.match(/^photo-(\d+)$/), p = m && P[m[1] - 1], g = hubs.find(x => slug(x.name) === h);
  if (p) inside ? walkTo(p, null) : fly ? 0 : stepIn(p); else if (h === 'archive') go(() => { found = null; hang(); }); else if (h.startsWith('search=')) { let q = ''; try { q = decodeURIComponent(h.slice(7)); } catch (e) {} search(q); } else if (g && !(inside && ring === g)) go(() => gather(g)); else if (inside) leave(); else go(web);
};
addEventListener('hashchange', () => { if (!intro) route(); });

// ---- opening: inside one photograph, then the long step back
let intro = true;
const endIntro = () => { if (!intro) return; intro = false; trail = []; $('#title').classList.add('off'); show(); };
const first = P.find(p => p.walk === 0);

// ---- hands
const pts = new Map(); let moved = 0, pinch = 0, sx = 0, sy = 0, mx = 0, my = 0, tx = 0, ty = 0, px = -1, py = -1, vel = 0, lastWheel = 0;
const zoom = k => { if (mode === 'web') want.dist = clamp(want.dist * k, 6, wide() * 1.5); };
const pan = d => { const half = want.dist * TAN; want.at[1] = clamp(want.at[1] - d, Math.min(-wallH + half * .7, -half * .72), -half * .72); };
canvas.addEventListener('pointerdown', e => { if (intro) { endIntro(); if (inside) leave(); return; } canvas.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 1) { moved = 0; sx = e.clientX; sy = e.clientY; } px = e.clientX; py = e.clientY; });
canvas.addEventListener('pointermove', e => {
  touched = performance.now(); px = e.clientX; py = e.clientY; if (e.pointerType === 'mouse') { tx = px / W * 2 - 1; ty = py / H * 2 - 1; }
  const o = pts.get(e.pointerId); if (!o) return; const dx = px - o[0], dy = py - o[1]; pts.set(e.pointerId, [px, py]); moved += Math.abs(dx) + Math.abs(dy);
  if (inside) return;
  if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoom(pinch / d); pinch = d; return; }
  if (moved > 6) canvas.classList.add('drag');
  if (mode === 'wall') return pan(-dy / H * 2 * TAN * want.dist);
  const s = mode === 'ring' ? .0022 : .005; want.yaw += (mode === 'ring' ? 1 : -1) * dx * s; if (mode === 'ring') want.yaw -= 0; want.pitch = clamp(want.pitch + (mode === 'ring' ? -1 : 1) * -dy * -s, mode === 'ring' ? -tilt : -1.1, mode === 'ring' ? tilt : 1.1);
});
const up = e => {
  if (!pts.delete(e.pointerId)) return; pinch = 0; canvas.classList.remove('drag'); if (pts.size || e.type === 'pointercancel') return;
  const dy = e.clientY - sy, dx = e.clientX - sx;
  if (inside && !fly) { if (Math.max(Math.abs(dx), Math.abs(dy)) > 50) { if (Math.abs(dy) > Math.abs(dx)) dy < 0 ? keepGoing() : retrace(); else turnTo(dx < 0 ? 1 : -1); } return; }
  if (moved < 8) { const p = pick(e.clientX, e.clientY, e.pointerType === 'mouse' ? 4 : 12); if (p) stepIn(p); }
  if (e.pointerType !== 'mouse') px = py = -1;
};
canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('pointerleave', () => { px = py = -1; });
addEventListener('wheel', e => {
  if ($('#who').open) return; e.preventDefault(); const d = e.deltaY * (e.deltaMode ? 30 : 1) + (e.ctrlKey ? e.deltaY * 6 : 0), now = performance.now(), quiet = now - lastWheel > 160; lastWheel = now;
  if (intro) { endIntro(); if (inside) leave(); return; }
  // down (or a spreading pinch) is always forward: toward a photograph, into it, and on through the next
  const go1 = e.ctrlKey ? -d : d; touched = now; if (quiet || push * go1 < 0) push = 0;
  if (!inside && mode === 'wall') return pan(d * .02);
  if (fly || onward || document.body.classList.contains('move') || now - seenAt < 250) { push = 0; return; }
  push += go1;
  if (!inside && mode === 'web') {
    if (go1 > 0) { if (quiet || !aim) aim = pick(e.clientX, e.clientY, 60) || pick(W * .62, H / 2, 400); if (aim) { const k = clamp(go1 * .003); want.at = want.at.map((v, c) => mix(v, aim.web[c], k)); } }
    else { aim = null; want.at = want.at.map(v => v * (1 - clamp(-go1 * .002))); }
    want.dist = clamp(want.dist * Math.exp(-go1 * .0016), 9, wide() * 1.2);
    if (go1 > 0 && aim && cam.dist < 17) { push = 0; const p = aim; aim = null; stepIn(p); }
    return;
  }
  if (!inside) { if (push > 60) { const p = pick(e.clientX, e.clientY, 30); push = 0; if (p) stepIn(p); } else if (push < -160) { push = 0; go(web); } return; }
  if (push > 40) { push = 0; keepGoing(); } else if (push < -40) { push = 0; retrace(); } // a small nudge is not a step
}, { passive: false });
addEventListener('keydown', e => {
  if (e.target === $('#q')) { if (e.key === 'Escape') { e.preventDefault(); $('#q').value = ''; search(''); canvas.focus({ preventScroll: true }); } return; }
  if (e.key === '/' && !e.metaKey && !e.ctrlKey && !$('#who').open) { e.preventDefault(); $('#q').focus(); $('#q').select(); return; }
  if ($('#who').open || e.target.closest?.('button') && (e.key === 'Enter' || e.key === ' ')) return;
  if (intro) { endIntro(); if (inside) leave(); return; }
  const k = e.key;
  if (inside) { if (k === 'Escape') $('#whole').hidden ? leave() : whole(false); if (k === 'ArrowRight') turnTo(1); if (k === 'ArrowLeft') turnTo(-1); if (k === 'ArrowDown' || k === ' ') keepGoing(); if (k === 'ArrowUp') retrace(); return; }
  if (k === 'Escape' && mode !== 'web') return go(web);
  if (mode === 'wall') { if (k === 'ArrowDown') pan(6); if (k === 'ArrowUp') pan(-6); return; }
  if (k === 'ArrowLeft') turnTo(-1); if (k === 'ArrowRight') turnTo(1); if (k === 'ArrowUp') mode === 'web' ? zoom(.85) : 0; if (k === 'ArrowDown') zoom(1.18);
  if (k === 'Enter' && document.activeElement === canvas) { const p = pick(W / 2, H / 2, 1e4); if (p) stepIn(p); }
});
document.querySelectorAll('[data-hub]').forEach(b => b.onclick = () => go(() => gather(hub[b.dataset.hub])));
$('[data-wall]').onclick = () => go(() => { found = null; want.at[1] = 0; hang(); });
{ let wait = 0; const box = $('#q'), now = () => { clearTimeout(wait); search(box.value); }; box.oninput = () => { clearTimeout(wait); wait = setTimeout(now, 220); }; $('#find').onsubmit = e => { e.preventDefault(); now(); canvas.focus({ preventScroll: true }); }; $('#find').onclick = () => box.focus(); }
document.querySelectorAll('#sort button').forEach(b => b.onclick = () => { sort = b.dataset.s; want.at[1] = 0; hang(); });
$('#home').onclick = $('#all').onclick = () => go(web); $('#back').onclick = () => leave();
$('#about').onclick = () => $('#who').showModal(); $('#shut').onclick = () => $('#who').close(); $('#who').onclick = e => { if (e.target === e.currentTarget) e.currentTarget.close(); };

const tags = hubs.map(h => { const b = document.createElement('button'); b.textContent = h.name; b.className = h.kind; b.tabIndex = -1; b.onclick = () => { hotHub = null; go(() => gather(h)); }; b.onpointerenter = () => hotHub = h; b.onpointerleave = () => hotHub = null; $('#labels').append(b); return b; });
let hotHub = null;
for (const [k, box] of [['p', '#places'], ['s', '#subjects']]) $(box).append(...hubs.filter(h => h.kind === k).sort((a, b) => b.of.length - a.of.length).map(h => { const b = document.createElement('button'); b.textContent = h.name; b.title = `${h.of.length} photographs`; b.onclick = () => { hotHub = null; go(() => gather(h)); }; b.onpointerenter = e => { if (e.pointerType === 'mouse') hotHub = h; }; b.onpointerleave = () => hotHub = null; return b; }));
$('#hint').textContent = matchMedia('(hover:hover)').matches ? 'Scroll to keep going' : 'Swipe up to keep going'; $('#hint').onclick = keepGoing;
$('#prev').onclick = () => turnTo(-1); $('#fwd').onclick = () => turnTo(1); $('#full').onclick = () => whole($('#whole').hidden); $('#whole').onclick = () => whole(false);
$('#near').onclick = () => { touched = performance.now(); zoom(.7); }; $('#far').onclick = () => { touched = performance.now(); zoom(1.4); };
canvas.addEventListener('webglcontextlost', () => location.reload());

// ---- drawing
const M = new Float32Array(16); let sc = [];
const view = q => {
  const d = dirOf(q.yaw, q.pitch), r = [Math.cos(q.yaw), 0, -Math.sin(q.yaw)], u = [d[1] * r[2] - d[2] * r[1], d[2] * r[0] - d[0] * r[2], d[0] * r[1] - d[1] * r[0]], e = q.eye, y = 1 / TAN, x = y / asp, n = .1, z = 400;
  const dot = a => -(a[0] * e[0] + a[1] * e[1] + a[2] * e[2]), A = (z + n) / (n - z), B = 2 * z * n / (n - z);
  for (let i = 0; i < 3; i++) { M[i * 4] = r[i] * x; M[i * 4 + 1] = u[i] * y; M[i * 4 + 2] = d[i] * A; M[i * 4 + 3] = -d[i]; }
  const o1 = fly ? (fly.dir > 0 ? 1 - ease(fly.t) : ease(fly.t)) : inside ? 0 : 1, o = cam.off * o1;
  M[12] = dot(r) * x; M[13] = dot(u) * y; M[14] = dot(d) * A + B; M[15] = -dot(d); for (let i = 0; i < 4; i++) { M[i * 4] += o * M[i * 4 + 3]; M[i * 4 + 1] += (asp < .8 && mode === 'web' ? .24 * o1 : 0) * M[i * 4 + 3]; }
};
const project = p => { const w = M[3] * p[0] + M[7] * p[1] + M[11] * p[2] + M[15]; return w < .2 ? null : [((M[0] * p[0] + M[4] * p[1] + M[8] * p[2] + M[12]) / w * .5 + .5) * W, (.5 - (M[1] * p[0] + M[5] * p[1] + M[9] * p[2] + M[13]) / w * .5) * H, w]; };
const pick = (x, y, slack = 4) => { let best = null, bd = 1e9; P.forEach((p, i) => { const s = sc[i]; if (!s || p.dim < .3 && mode !== 'web') return; const k = H / (2 * TAN * s[2]) * p.size / 2, dx = Math.abs(x - s[0]) - p.w1 * k, dy = Math.abs(y - s[1]) - p.h1 * k; if (dx < slack && dy < slack && s[2] < bd && (mode !== 'ring' || ring.of.includes(p))) { bd = s[2]; best = p; } }); return best; };
const near = (o, k, to, r) => { o[k] += (to - o[k]) * r; };

let last = performance.now(), idle = 0, tidy = 0;
const frame = now => {
  requestAnimationFrame(frame);
  const dt = Math.min(.05, (now - last) / 1000), T = now / 1000; last = now; const q = calm ? 1 : 1 - Math.exp(-dt * 3.2), qq = calm ? 1 : 1 - Math.exp(-dt * 6);
  if (mode === 'web' && !inside && !pts.size && !calm && !hotHub && now - touched > 5000) want.yaw += dt * .025;
  for (const o of [...P, ...hubs]) for (let c = 0; c < 3; c++) o.pos[c] += (o.to[c] - o.pos[c]) * q;
  near(cam, 'yaw', want.yaw, qq); near(cam, 'pitch', want.pitch, qq); near(cam, 'dist', want.dist, q); near(cam, 'off', mode === 'web' && asp > 1.3 ? .24 : 0, q); for (let c = 0; c < 3; c++) near(cam.at, c, want.at[c], mode === 'wall' ? qq : q);
  near({ get v() { return mx; }, set v(x) { mx = x; } }, 'v', tx, qq * .5); near({ get v() { return my; }, set v(x) { my = x; } }, 'v', ty, qq * .5);

  // the flight in or out
  if (fly) {
    fly.t = Math.min(1, fly.t + (calm ? 1 : dt / fly.s)); const e = ease(fly.t);
    if (fly.dir > 0) { const end = fill(inside, fly.yaw, fly.pitch); pose = between(fly.from, end, e); enter = big.get(inside)?.tex ? smooth(.8, 1, fly.t) : 0; }
    else { pose = between(fill(fly.p, fly.yaw, fly.pitch), free(), e); enter = 1 - smooth(0, .22, fly.t); }
    if (fly.t === 1) { if (fly.dir < 0) enter = 0; fly = null; }
  } else if (inside) { pose = fill(inside, pose.yaw, pose.pitch); if (big.get(inside)?.tex) enter = Math.min(1, enter + dt * 3); }
  else pose = free();
  // walking from one photograph into the next
  if (onward) {
    f = calm ? goal : clamp(f + (goal ? 1 : -1) * dt / 2.1);
    if (f === goal) { if (goal) { inside = onward; trail.push(inside); } while (trail.length > TRAIL) trail.shift(); arrive(inside); show(); sync(true); }
  }

  gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(.043, .051, .047, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.depthMask(true);
  const out = enter < 1 || fly; view(pose); sc = P.map(p => project(p.pos)); if (now - tidy > 250) { tidy = now; for (const A of [arr, minis, pool]) A.settle(); if (out && !fly) sharpen(); }
  if (out) {
    const free0 = !inside && !fly && !intro; hover = free0 && !pts.size && px >= 0 && document.elementFromPoint(px, py) === canvas ? pick(px, py) : null; canvas.classList.toggle('hit', !!hover);
    const focus = hotHub && free0 ? hotHub : null, far = mode === 'wall' ? 300 : mode === 'ring' ? 70 * around / 21 : Math.max(52, cam.dist * 1.5);
    P.forEach((p, i) => {
      const lit = hover ? p === hover || p.ties.some(h => hover.ties.includes(h)) : focus ? focus.of.includes(p) : true;
      near(p, 'dim', p.dimTo * (lit ? 1 : .32), qq); near(p, 'glow', p === hover ? 1 : 0, qq); near(p, 'size', (mode === 'web' ? 1 : p.dimTo === 1 ? p.sizeTo || 1 : 1) * (p === hover ? 1.08 : 1), q);
      const d = Math.hypot(p.pos[0] - pose.eye[0], p.pos[1] - pose.eye[1], p.pos[2] - pose.eye[2]), s = p.size * (fly && (p === inside || p === fly.p) ? mix(p.size, 1, fly.dir > 0 ? ease(fly.t) : 1 - ease(fly.t)) / p.size : fly || mode === 'web' ? smooth(1, 5, d) : 1);
      const j = i * 12, D = cardBuf.d; D[j] = p.pos[0]; D[j + 1] = p.pos[1] + (calm || mode === 'wall' ? 0 : Math.sin(T * .5 + i) * .12 * (inside || fly ? 0 : 1)); D[j + 2] = p.pos[2]; D[j + 3] = p.sharp ? POOL + p.cell : p.slot; D[j + 4] = p.w1 * s; D[j + 5] = p.h1 * s; D[j + 6] = p.dim; D[j + 7] = p.glow; D[j + 8] = p.rgb[0]; D[j + 9] = p.rgb[1]; D[j + 10] = p.rgb[2]; if (p.have) p.have = Math.min(1, p.have + dt * 1.2); D[j + 11] = p.have;
    });
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.useProgram(cards.p); gl.uniformMatrix4fv(cards.u.V, false, M); gl.uniform3fv(cards.u.eye, pose.eye); gl.uniform1f(cards.u.far, far); near(cam, 'flat', mode === 'wall' && !inside && !(fly && fly.dir > 0) ? 1 : 0, q); gl.uniform1f(cards.u.flatten, cam.flat);
    for (const [A, u] of [[arr, 'T'], [minis, 'S'], [pool, 'Q']]) { gl.activeTexture(gl.TEXTURE0 + A.unit); gl.bindTexture(gl.TEXTURE_2D_ARRAY, A.t); gl.uniform1i(cards.u[u], A.unit); }
    gl.bindVertexArray(cardBuf.va); gl.bindBuffer(gl.ARRAY_BUFFER, cardBuf.b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, cardBuf.d); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, P.length);

    const D = lineBuf.d; let n = 0; const put = (a, b, al, r) => { D.set(a, n * 8); D.set(b, n * 8 + 3); D[n * 8 + 6] = al; D[n * 8 + 7] = r; n++; };
    edges.forEach((e, i) => { const base = mode === 'wall' ? 0 : mode === 'ring' ? (e.h === ring ? .09 : 0) : .3; near(e, 'a', mode !== 'web' ? base : hover ? (hover.ties.includes(e.h) ? (e.p === hover ? .95 : .3) : base * .25) : focus ? (e.h === focus ? .7 : base * .25) : base, qq); if (e.a > .004) put(e.h.pos, e.p.pos, e.a, i * .618 % 1); });
    if (mode === 'web') for (let i = 1; i < trail.length; i++) put(trail[i - 1].pos, trail[i].pos, .8, i * .3); // the way you have come
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.useProgram(lines.p); gl.uniformMatrix4fv(lines.u.V, false, M); gl.uniform3fv(lines.u.eye, pose.eye); gl.uniform1f(lines.u.far, far); gl.uniform1f(lines.u.T, calm ? 0 : T);
    gl.bindVertexArray(lineBuf.va); gl.bindBuffer(gl.ARRAY_BUFFER, lineBuf.b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, D.subarray(0, n * 8)); gl.drawArraysInstanced(gl.LINE_STRIP, 0, 21, n); gl.depthMask(true);
  }
  // names of places and subjects, nearest first, never on top of each other
  const placed = [[0, 0, W, W < 760 ? 100 : 60], outBox ? [0, outBox.top - 10, outBox.right + 10, H] : [0, H - 200, 520, H]];
  const quiet = inside || fly || intro || mode !== 'web';
  hubs.map((h, i) => ({ h, i, s: quiet ? null : project(h.pos) })).sort((a, b) => (a.s ? a.s[2] : 1e9) - (b.s ? b.s[2] : 1e9)).forEach(({ h, i, s }) => {
    const b = tags[i]; let o = 0;
    if (s) { const z = clamp(17 + h.of.length * .12 + (cam.dist - s[2]) * .12, 15, 32), w = h.name.length * z * .5 + 20, y = z * 1.5 + 20, x0 = s[0] - w / 2, y0 = s[1] - y / 2, hit = placed.some(r => x0 < r[2] && x0 + w > r[0] && y0 < r[3] && y0 + y > r[1]);
      if ((h.of.length > 14 || cam.dist < 40 || hotHub === h || hover?.ties.includes(h)) && !hit && x0 > 0 && x0 + w < W) { placed.push([x0, y0, x0 + w, y0 + y]); o = hover ? (hover.ties.includes(h) ? 1 : .12) : hotHub ? (hotHub === h ? 1 : .3) : clamp(1.25 - s[2] / (cam.dist * 1.7), .7, 1); }
      b.style.transform = `translate(${s[0]}px,${s[1]}px) translate(-50%,-50%)`; b.style.fontSize = z.toFixed(1) + 'px'; }
    b._o = (b._o || 0) + (o - (b._o || 0)) * qq; b.style.opacity = b._o.toFixed(3); b.style.visibility = b._o < .02 ? 'hidden' : 'visible'; b.style.pointerEvents = o ? 'auto' : 'none';
  });
  const tip = $('#tip'); if (hover) { tip.textContent = hover.c || hover.g || 'Untitled'; tip.style.transform = `translate(${Math.min(px + 18, W - 240)}px,${py + 20}px)`; } tip.style.opacity = hover ? 1 : 0;

  if (enter > 0) {
    const a = inside || fly?.p, A = big.get(a)?.tex, b = onward || a, B = big.get(b)?.tex || A;
    if (A) { const u = scene.u, cov = p => p.r > asp ? [asp / p.r, 1] : [1, p.r / asp], lum = p => [p.lo, Math.max(p.hi, p.lo + .15)];
      gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.useProgram(scene.p); gl.bindVertexArray(none);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, B); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, A); gl.uniform1i(u.A, 0); gl.uniform1i(u.B, 1);
      gl.uniform2fv(u.sa, cov(a)); gl.uniform2fv(u.sb, cov(b)); gl.uniform2fv(u.fa, a.focus); gl.uniform2fv(u.fb, b.focus); gl.uniform2fv(u.la, lum(a)); gl.uniform2fv(u.lb, lum(b));
      const k = fly ? 0 : 1; gl.uniform2f(u.m, mx * k, my * k); gl.uniform1f(u.t, onward ? smooth(0, 1, f) : 0); gl.uniform1f(u.alpha, enter); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  }
};
size(); web(); cam.dist = want.dist; addEventListener('resize', () => { size(); if (mode === 'web') want.dist = Math.max(want.dist, wide() * .5); });
pose = free();
if (calm || location.hash.length > 1) { intro = false; $('#title').classList.add('off'); if (location.hash.length > 1) route(); show(); requestAnimationFrame(frame); }
else {
  inside = first; trail = [first]; enter = 0; pose = fill(first, cam.yaw, cam.pitch); show(); $('#shade').classList.remove('off');
  const ready = load(first); requestAnimationFrame(frame);
  await Promise.all([ready, sheets]).catch(() => {}); $('#title').classList.add('on');
  setTimeout(() => { if (!intro) return; leave(4); want.at = [0, 0, 0]; want.dist = wide(); cam.at = [0, 0, 0]; cam.dist = wide(); setTimeout(() => { endIntro(); trail = []; }, 2800); }, 2400);
}
{ const n = $('#maudslay'); if (n && hub.Maudslay) n.textContent = hub.Maudslay.of.length; }
window.ficht = { P, hubs, cells, get state() { return { mode, inside: inside?.c, f, goal, fly: !!fly, enter, trail: trail.length }; } };
})();
