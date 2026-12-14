// Palco 3D do Garden Studio. Tudo procedural: vasos nas medidas reais do catálogo (1 unidade = 1 metro),
// plantas geradas por arquétipo, kit em camadas e luz por ambiente.
// V2.1: vista frontal, sem giro de 360°, e posições fixas para 1 a 5 vasos.
import * as THREE from '../vendor/three.module.min.js';

const V2 = THREE.Vector2, V3 = THREE.Vector3;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const outBack = t => { const c1 = 1.4, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
const outCubic = t => 1 - Math.pow(1 - t, 3);
const GRAU = Math.PI / 180;

function rng32(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
function semente(s) { let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }

/* ---------- Vasos ---------- */
const barriga = (b, tb, topo) => t => t < tb
  ? b + (1 - b) * Math.sin(Math.PI / 2 * t / tb)
  : topo + (1 - topo) * Math.cos(Math.PI / 2 * (t - tb) / (1 - tb));

const PERFIS = {
  'vaso-oriental': { r: barriga(.5, .55, .7), labio: .05 },
  'bacia-oriental': { r: barriga(.46, .5, .84), labio: .035 },
  'cone-moderno': { r: barriga(.6, .68, .86) },
  'cone-oval': { r: barriga(.56, .7, .92) },
  'cone-liso': { r: t => .62 + .38 * t },
  'cilindro': { r: () => 1 },
  'bacia-lisa': { r: t => .34 + .66 * Math.sqrt(1 - (1 - t) * (1 - t)) },
};

// Medidas úteis de um vaso (em metros) para quem monta a cena e para quem posiciona plantas e camadas.
function medidas(v) {
  const H = v.a / 100;
  if (v.forma === 'jardineira') {
    const C = v.c / 100, L = v.l / 100, e = .022, pe = .025;
    return { jard: true, C, L, H, e, pe, fundo: pe + e, ySolo: H - .03, largX: C, prof: L, boca: L };
  }
  const R = v.l / 200, P = PERFIS[v.forma] || PERFIS.cilindro;
  const esp = Math.max(.012, .045 * R), fundo = Math.max(.02, .05 * H);
  const rExt = y => R * P.r(clamp(y / H, 0, 1));
  const rInt = y => Math.max(.012, rExt(y) - esp);
  const ySolo = H - Math.max(.02, .06 * H);
  return { jard: false, R, H, P, esp, fundo, rExt, rInt, ySolo, largX: 2 * R, prof: 2 * R, boca: 2 * rInt(ySolo) };
}

function geoVaso(m) {
  const n = 30, pts = [new V2(0, 0), new V2(Math.max(.01, m.rExt(0) - .006), 0)];
  for (let i = 0; i <= n; i++) {
    const t = i / n; let r = m.R * m.P.r(t);
    if (m.P.labio && t > .92) r += m.R * m.P.labio * Math.sin((t - .92) / .08 * Math.PI / 2);
    pts.push(new V2(r, Math.max(.005, t * m.H)));
  }
  const rTopo = pts[pts.length - 1].x;
  pts.push(new V2(rTopo - m.esp * .2, m.H + .002), new V2(rTopo - m.esp * .8, m.H + .002), new V2(rTopo - m.esp, m.H - .003));
  for (let i = n - 1; i >= 0; i--) { const y = m.fundo + (i / n) * (m.H - m.fundo); pts.push(new V2(m.rInt(y), y)); }
  pts.push(new V2(0, m.fundo));
  return new THREE.LatheGeometry(pts, 64);
}

function pecasJardineira(m) {
  const { C, L, H, e, pe } = m, hp = H - pe, y = pe + hp / 2, cx = [];
  const caixa = (w, h, d, x, yy, z) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, yy, z); cx.push(g); };
  caixa(C, hp, e, 0, y, L / 2 - e / 2); caixa(C, hp, e, 0, y, -L / 2 + e / 2);
  caixa(e, hp, L - 2 * e, C / 2 - e / 2, y, 0); caixa(e, hp, L - 2 * e, -C / 2 + e / 2, y, 0);
  caixa(C - 2 * e, e, L - 2 * e, 0, pe + e / 2, 0);
  const px = Math.max(.08, C / 2 - .12);
  caixa(.05, pe, L * .92, px, pe / 2, 0); caixa(.05, pe, L * .92, -px, pe / 2, 0);
  return cx;
}

function camadaGeo(m, y0, y1) {
  if (m.jard) { const g = new THREE.BoxGeometry(m.C - 2 * m.e - .004, y1 - y0, m.L - 2 * m.e - .004); g.translate(0, (y0 + y1) / 2, 0); return g; }
  const n = Math.max(2, Math.round((y1 - y0) / m.H * 30)), pts = [new V2(0, y0)];
  for (let i = 0; i <= n; i++) { const y = lerp(y0, y1, i / n); pts.push(new V2(m.rInt(y) - .002, y)); }
  pts.push(new V2(0, y1));
  return new THREE.LatheGeometry(pts, 48);
}

/* ---------- Texturas ---------- */
function texConcreto() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d'), r = rng32(7);
  x.fillStyle = '#dcdcd8'; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 46; i++) { const g = 150 + r() * 95 | 0; x.fillStyle = `rgba(${g},${g},${g},.06)`; x.beginPath(); x.arc(r() * 256, r() * 256, 8 + r() * 34, 0, 7); x.fill(); }
  for (let i = 0; i < 5200; i++) { const g = 140 + r() * 100 | 0, s = r() < .07 ? 2 + r() * 2 : 1; x.fillStyle = `rgba(${g},${g},${g - 4},${.1 + r() * .2})`; x.fillRect(r() * 256, r() * 256, s, s); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 2); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function texPoca() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d'), g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(.45, 'rgba(255,255,255,.4)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/* ---------- Plantas ---------- */
const sinPos = v => Math.max(0, Math.sin(v));
const LARG = {
  lanca: t => Math.pow(sinPos(Math.PI * Math.pow(t, .8)), .85),
  coracao: t => Math.pow(sinPos(Math.PI * Math.pow(t, .5)), .75) * (1 - .1 * t),
  espada: t => Math.min(1, .55 + 1.6 * t) * (1 - Math.pow(t, 5)),
  fita: t => 1 - Math.pow(t, 2.5),
  pa: t => Math.pow(sinPos(Math.PI * Math.pow(t, 1.35)), .6),
  monstera: t => Math.pow(sinPos(Math.PI * Math.pow(t, .5)), .7),
};
const recorte = t => (t > .2 && t < .96) ? 1 - .5 * Math.pow(Math.abs(Math.sin(t * Math.PI * 4.5)), 2.2) : 1;
const _c = new THREE.Color();

function corFolha(o, s, t, rnd) {
  const as = Math.abs(s); let k = 0;
  switch (o.padrao) {
    case 'centro': k = 1 - THREE.MathUtils.smoothstep(as, .1, .8); break;
    case 'borda': k = THREE.MathUtils.smoothstep(as, .45, .95); break;
    case 'pintas': k = rnd() < .38 ? .85 : .05; break;
    case 'faixas': k = (.5 + .5 * Math.sin(t * 15 + o.fase)) * .7; break;
    case 'marmore': k = Math.pow(rnd(), 1.6); break;
    case 'listras': k = as > .25 && as < .75 ? .7 : .1; break;
    default: k = .28 * t;
  }
  _c.copy(o.c1).lerp(o.c2, k).multiplyScalar(o.tom * (.62 + .38 * Math.sqrt(t)));
  return _c;
}

function folhaGeo(o, rnd) {
  const nl = o.linhas || 7, nc = 4, pos = [], cor = [], idx = [], a = o.curva || 1e-4, f = LARG[o.forma];
  for (let i = 0; i <= nl; i++) {
    const t = i / nl, w = f(t) * o.larg / 2;
    const cy = o.len * Math.sin(a * t) / a, cz = o.len * (1 - Math.cos(a * t)) / a, ny = Math.sin(a * t), nz = -Math.cos(a * t);
    for (let j = 0; j <= nc; j++) {
      const s = j / nc * 2 - 1; let ww = w;
      if (o.forma === 'monstera' && Math.abs(s) === 1) ww *= recorte(t);
      const sobe = o.dobra * Math.abs(s) * ww;
      pos.push(s * ww, cy + ny * sobe, cz + nz * sobe);
      const c = corFolha(o, s, t, rnd); cor.push(c.r, c.g, c.b);
    }
  }
  for (let i = 0; i < nl; i++) for (let j = 0; j < nc; j++) { const p = i * (nc + 1) + j, q = p + 1, r = p + nc + 1, u = r + 1; idx.push(p, q, r, q, u, r); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(cor, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

function talo(base, ponta, r, cor) {
  const d = new V3().subVectors(ponta, base), h = d.length();
  const g = new THREE.CylinderGeometry(r * .55, r, h, 5, 1, true); g.translate(0, h / 2, 0);
  const q = new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), d.normalize());
  g.applyMatrix4(new THREE.Matrix4().compose(base, q, new V3(1, 1, 1)));
  const n = g.attributes.position.count, col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { col[i * 3] = cor.r; col[i * 3 + 1] = cor.g; col[i * 3 + 2] = cor.b; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.deleteAttribute('uv');
  return g;
}

function fundir(geos) {
  let nv = 0, ni = 0;
  for (const g of geos) { nv += g.attributes.position.count; ni += g.index.count; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), idx = new (nv > 65535 ? Uint32Array : Uint16Array)(ni);
  let ov = 0, oi = 0;
  for (const g of geos) {
    pos.set(g.attributes.position.array, ov * 3); nor.set(g.attributes.normal.array, ov * 3); col.set(g.attributes.color.array, ov * 3);
    const ix = g.index.array; for (let i = 0; i < ix.length; i++) idx[oi + i] = ix[i] + ov;
    ov += g.attributes.position.count; oi += ix.length; g.dispose();
  }
  const m = new THREE.BufferGeometry();
  m.setAttribute('position', new THREE.BufferAttribute(pos, 3)); m.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); m.setAttribute('color', new THREE.BufferAttribute(col, 3));
  m.setIndex(new THREE.BufferAttribute(idx, 1));
  return m;
}

const ARQ = {
  roseta: { tipo: 'tufo', n: 13, forma: 'espada', len: [.55, 1], larg: .17, pec: [0, 0], tp: [3, 20], tf: [0, 4], curva: [.1, .32], dobra: .28 },
  capim: { tipo: 'tufo', n: 44, forma: 'fita', len: [.6, 1.05], larg: .035, pec: [0, 0], tp: [4, 52], tf: [0, 6], curva: [.7, 1.6], dobra: .2 },
  lanca: { tipo: 'tufo', n: 18, forma: 'lanca', len: [.34, .46], larg: .42, pec: [.24, .6], tp: [5, 40], tf: [24, 44], curva: [.45, .95], dobra: .26 },
  coracao: { tipo: 'tufo', n: 17, forma: 'coracao', len: [.28, .38], larg: .78, pec: [.3, .72], tp: [8, 50], tf: [34, 58], curva: [.45, .8], dobra: .14 },
  monstera: { tipo: 'tufo', n: 11, forma: 'monstera', len: [.36, .46], larg: .95, pec: [.36, .7], tp: [10, 50], tf: [38, 55], curva: [.4, .6], dobra: .1, linhas: 14 },
  estrela: { tipo: 'hastes', h: 4, por: 20, de: .35, forma: 'lanca', len: [.17, .23], larg: .2, th: [3, 14], tf: [42, 74], curva: [.4, .8], dobra: .2 },
  arbusto: { tipo: 'hastes', h: 6, por: 12, de: .2, forma: 'lanca', len: [.09, .13], larg: .5, th: [4, 28], tf: [48, 80], curva: [.2, .5], dobra: .12 },
  clusia: { tipo: 'hastes', h: 4, por: 10, de: .25, forma: 'pa', len: [.14, .19], larg: .62, th: [4, 24], tf: [42, 70], curva: [.15, .3], dobra: .05 },
};

// Devolve folhas e talos de uma muda, já posicionados em torno da origem, com a ordem em que brotam (0 = miolo).
function gerarMuda(p, Hp, rnd) {
  const A = ARQ[p.arq] || ARQ.lanca, itens = [], rr = (a, b) => lerp(a, b, rnd());
  const base = { c1: new THREE.Color(p.c1), c2: new THREE.Color(p.c2), padrao: p.padrao, forma: A.forma, dobra: A.dobra, linhas: A.linhas };
  const corTalo = new THREE.Color(p.c1).multiplyScalar(.5).lerp(new THREE.Color('#5d6b3a'), .45);
  const mat = new THREE.Matrix4(), rx = new THREE.Matrix4(), ry = new THREE.Matrix4(), tr = new THREE.Matrix4();
  const por = (pos, phi, theta) => mat.copy(tr.makeTranslation(pos.x, pos.y, pos.z)).multiply(ry.makeRotationY(phi)).multiply(rx.makeRotationX(theta));
  if (A.tipo === 'tufo') {
    for (let i = 0; i < A.n; i++) {
      const u = (i + .5) / A.n, phi = i * 2.39996 + rr(-.25, .25), tp = lerp(A.tp[0], A.tp[1], Math.pow(u, .8)) * GRAU;
      const pec = Hp * lerp(A.pec[1], A.pec[0], u) * rr(.88, 1.1), len = Hp * rr(A.len[0], A.len[1]) * (A.pec[1] ? 1 : lerp(1, .72, u));
      const b = new V3(Math.sin(phi) * .012, 0, Math.cos(phi) * .012);
      const dir = new V3(Math.sin(tp) * Math.sin(phi), Math.cos(tp), Math.sin(tp) * Math.cos(phi));
      const ponta = b.clone().addScaledVector(dir, pec);
      if (pec > .01) itens.push({ g: talo(b, ponta, Math.max(.0035, Hp * .008), corTalo), ordem: u });
      const g = folhaGeo({ ...base, len, larg: len * A.larg * rr(.9, 1.1), curva: rr(A.curva[0], A.curva[1]), tom: rr(.84, 1.12), fase: rr(0, 6) }, rnd);
      g.applyMatrix4(por(ponta, phi, tp + rr(A.tf[0], A.tf[1]) * GRAU));
      itens.push({ g, ordem: u });
    }
  } else {
    for (let h = 0; h < A.h; h++) {
      const phiH = h / A.h * Math.PI * 2 + rr(-.3, .3), th = rr(A.th[0], A.th[1]) * GRAU * (h === 0 ? .3 : 1), alt = Hp * rr(.68, 1);
      const b = new V3(Math.sin(phiH) * .02, 0, Math.cos(phiH) * .02);
      const dir = new V3(Math.sin(th) * Math.sin(phiH), Math.cos(th), Math.sin(th) * Math.cos(phiH));
      const topo = b.clone().addScaledVector(dir, alt), ord = h / A.h;
      itens.push({ g: talo(b, topo, Math.max(.005, Hp * .012), corTalo), ordem: ord * .5 });
      for (let k = 0; k < A.por; k++) {
        const f = lerp(A.de, 1, (k + .5) / A.por), pos = b.clone().addScaledVector(dir, alt * f), ponta = f > .93;
        const len = Hp * rr(A.len[0], A.len[1]) * (ponta ? .8 : 1);
        const g = folhaGeo({ ...base, len, larg: len * A.larg * rr(.9, 1.1), curva: rr(A.curva[0], A.curva[1]), tom: rr(.82, 1.12), fase: rr(0, 6) }, rnd);
        g.applyMatrix4(por(pos, k * 2.39996 + h, (ponta ? 18 : rr(A.tf[0], A.tf[1])) * GRAU));
        itens.push({ g, ordem: clamp(ord * .4 + f * .6, 0, .999) });
      }
    }
  }
  return itens;
}

/* ---------- Cena ---------- */
const LUZES = {
  sol: { cor: '#fff0d2', i: 3.6, pos: [2.6, 4.6, 2.2], hemi: 1.05, ceu: '#fff4dc', chao: '#7d8f63', fill: .55 },
  meia: { cor: '#fff7ea', i: 2.1, pos: [-3.6, 2.7, 2.6], hemi: .9, ceu: '#f4f6ea', chao: '#74855f', fill: .5 },
  sombra: { cor: '#d5e3f2', i: .8, pos: [-1.2, 4, 3], hemi: .68, ceu: '#cfdfee', chao: '#5c6b5d', fill: .22 },
};
const BALANCO = 4.5 * GRAU, ARRASTO = 14 * GRAU; // a câmera só se mexe poucos graus em torno da vista frontal
const FOCO = { vasos: 1, plantas: 1, kit: 1 };
// Posições fixas por quantidade, da esquerda para a direita: [índice do vaso, fileira]. Fileira -1 = atrás, 1 = frente, 0 = única.
// 1 no centro; 2 lado a lado; 3 = 2 atrás + 1 à frente; 4 = 2 atrás + 2 à frente, em diagonal; 5 = 3 atrás + 2 à frente.
const ARRANJO = {
  1: [[0, 0]],
  2: [[0, 0], [1, 0]],
  3: [[0, -1], [2, 1], [1, -1]],
  4: [[2, 1], [0, -1], [3, 1], [1, -1]],
  5: [[0, -1], [2, 1], [1, -1], [3, 1], [4, -1]],
};
const COR_ACAB = { c: '#A8704D', p: '#5C3B27' };
const K = 3; // grupos de folhas que brotam em sequência

export function criarCena(canvas, opcoes = {}) {
  const calmo = !!opcoes.calmo;
  let renderer;
  try { const t = document.createElement('canvas'); if (!(t.getContext('webgl2') || t.getContext('webgl'))) return null; } catch (e) { return null; }
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }); }
  catch (e) { return null; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.02;
  renderer.setClearColor(0x000000, 0); renderer.localClippingEnabled = true;

  const cena = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, .05, 60);
  const hemi = new THREE.HemisphereLight('#f4f6ea', '#4a5a3c', .9), sol = new THREE.DirectionalLight('#fff7ea', 2.1), fill = new THREE.DirectionalLight('#dfeccf', .4);
  fill.position.set(3, 1.5, -3); cena.add(hemi, sol, fill, sol.target);
  const lamp = new THREE.PointLight('#ffd6a0', 0, 6, 2), lampG = new THREE.Group();
  const bulbo = new THREE.Mesh(new THREE.SphereGeometry(.035, 16, 12), new THREE.MeshBasicMaterial({ color: '#ffe2b0' }));
  const cupula = new THREE.Mesh(new THREE.ConeGeometry(.09, .08, 24, 1, true), new THREE.MeshStandardMaterial({ color: '#2a2f2a', roughness: .6, side: THREE.DoubleSide }));
  cupula.position.y = .05; const fio = new THREE.Mesh(new THREE.CylinderGeometry(.003, .003, 3, 5), new THREE.MeshBasicMaterial({ color: '#1c221c' })); fio.position.y = 1.59;
  lampG.add(bulbo, cupula, fio, lamp); lampG.visible = false; cena.add(lampG);

  const tConc = texConcreto(), tPoca = texPoca();
  const poca = new THREE.Mesh(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tPoca, color: '#a9e06a', transparent: true, opacity: .2, depthWrite: false }));
  poca.position.y = -.002; cena.add(poca);
  const matFolha = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .58, metalness: 0, emissive: '#16301a', emissiveIntensity: .55 });
  const geoAnel = new THREE.RingGeometry(.94, 1, 64).rotateX(-Math.PI / 2);
  const geoAdubo = new THREE.SphereGeometry(1, 8, 6);
  const geoCina = new THREE.SphereGeometry(1, 7, 5), geoPinus = new THREE.BoxGeometry(1, 1, 1);
  const matGrao = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .95, metalness: 0 });
  const corSolo = new THREE.Color('#3a2a1f'), corCina = new THREE.Color('#8a5a3d'), corPinus = new THREE.Color('#47301f'), corNatural = new THREE.Color('#cbccc6');
  const plano = new THREE.Plane(new V3(0, 0, -1), 0);

  const slots = [];
  let modo = 'inicio', ativo = 0, luz = 'meia', semNatural = false, camadaSel = null, defCamadas = [];
  let az = 0, desvio = 0, pol = 72 * GRAU, dist = 4, alvo = new V3(0, .4, 0);
  let arrastando = false, pausaAuto = 0, tempo = 0, kitDesde = -9, onPick = null, onGiro = null, margem = { topo: 70, base: 54 };
  const luzAtual = { i: 2.1, hemi: .9, fill: .4, lamp: 0, pos: new V3(-3.6, 2.7, 2.6), cor: new THREE.Color('#fff7ea'), ceu: new THREE.Color('#f4f6ea'), chao: new THREE.Color('#4a5a3c') };

  function limpar(obj) { obj.traverse(o => { if (o.geometry && o.geometry !== geoAnel && o.geometry !== geoAdubo && o.geometry !== geoCina && o.geometry !== geoPinus) o.geometry.dispose(); }); obj.parent && obj.parent.remove(obj); }

  function criarSlot() {
    const g = new THREE.Group(); cena.add(g);
    const mat = new THREE.MeshStandardMaterial({ color: corNatural.clone(), map: tConc, bumpMap: tConc, bumpScale: 1.4, roughness: .93, metalness: 0, side: THREE.DoubleSide });
    const matSolo = new THREE.MeshStandardMaterial({ color: corSolo.clone(), roughness: 1 });
    const anel = new THREE.Mesh(geoAnel, new THREE.MeshBasicMaterial({ color: '#8bd14e', transparent: true, opacity: .4, depthWrite: false }));
    cena.add(anel);
    return { g, mat, matSolo, anel, corAlvo: corNatural.clone(), rugAlvo: .93, soloAlvo: corSolo.clone(), x: 0, z: 0, nasc: tempo, salto: -9, mudas: [], forrMudas: [], camadas: [] };
  }

  function montarVaso(s, v) {
    if (s.vaso) limpar(s.vaso); if (s.kitG) limpar(s.kitG);
    const m = s.m = medidas(v), vaso = s.vaso = new THREE.Group();
    if (m.jard) for (const geo of pecasJardineira(m)) vaso.add(new THREE.Mesh(geo, s.mat));
    else vaso.add(new THREE.Mesh(geoVaso(m), s.mat));
    const solo = m.jard ? new THREE.PlaneGeometry(m.C - 2 * m.e, m.L - 2 * m.e).rotateX(-Math.PI / 2) : new THREE.CircleGeometry(m.rInt(m.ySolo), 40).rotateX(-Math.PI / 2);
    const ms = new THREE.Mesh(solo, s.matSolo); ms.position.y = m.ySolo; vaso.add(ms);
    s.g.add(vaso); s.nasc = tempo;
    // camadas do kit
    const kg = s.kitG = new THREE.Group(); kg.visible = false; s.camadas = [];
    const h0 = m.fundo + .001, h1 = m.ySolo, at = f => lerp(h0, h1, f), faixas = { drenagem: [0, .17], manta: [.17, .2], substrato: [.2, .92], acabamento: [.92, 1] };
    for (const c of defCamadas) {
      if (!c.cor) continue;
      const mt = new THREE.MeshStandardMaterial({ color: c.cor, roughness: .95, transparent: true, opacity: 0, emissive: c.cor, emissiveIntensity: 0 });
      let obj;
      if (c.id === 'adubo') {
        obj = new THREE.Group(); const r = rng32(semente(v.chave) + 3);
        for (let i = 0; i < 22; i++) {
          const y = at(lerp(.3, .86, r())), e = new THREE.Mesh(geoAdubo, mt), ang = lerp(-1.15, 1.15, r());
          if (m.jard) e.position.set(lerp(-.46, .46, r()) * m.C, y, m.L / 2 - m.e - .003);
          else { const rad = m.rInt(y) - .002; e.position.set(Math.sin(ang) * rad, y, Math.cos(ang) * rad); }
          e.scale.setScalar(lerp(.006, .011, r())); obj.add(e);
        }
      } else if (faixas[c.id]) obj = new THREE.Mesh(camadaGeo(m, at(faixas[c.id][0]), at(faixas[c.id][1])), mt);
      else continue;
      kg.add(obj); s.camadas.push({ id: c.id, obj, mt, ordem: s.camadas.length });
    }
    s.g.add(kg);
    const sx = m.jard ? m.C / 2 + .05 : m.rExt(0) + .05, sz = m.jard ? m.L / 2 + .05 : m.rExt(0) + .05;
    s.anel.scale.set(sx, 1, sz);
  }

  function montarPlanta(s, v) {
    if (s.plantaG) limpar(s.plantaG); s.plantaG = null; s.mudas = []; s.altPlanta = 0;
    if (!v.planta) return;
    const m = s.m, p = v.planta, qtd = clamp(v.qtd || 1, 1, 9), pg = s.plantaG = new THREE.Group(); pg.position.y = m.ySolo;
    const ref = { P: .3, M: .4, G: .5 }[p.porte] || .35, altBase = { P: .36, M: .58, G: .86 }[p.porte] || .4;
    let Hp = altBase * clamp((v.l / 100) / ref, .8, 1.35);
    if (!m.jard && qtd > 1) Hp *= qtd > 2 ? .76 : .86;
    if (m.jard) Hp *= .9;
    s.altPlanta = Hp;
    for (let q = 0; q < qtd; q++) {
      const rnd = rng32(semente(p.id + v.chave) + q * 97), sub = new THREE.Group();
      if (m.jard) sub.position.x = ((q + .5) / qtd - .5) * (m.C - 2 * m.e - .04);
      else if (qtd > 1) { const centro = qtd >= 5 && q === 0, n = qtd >= 5 ? qtd - 1 : qtd, k = qtd >= 5 ? q - 1 : q, a = k / n * Math.PI * 2 + .6, rad = centro ? 0 : m.boca / 2 * .52; sub.position.set(Math.sin(a) * rad, 0, Math.cos(a) * rad); }
      sub.rotation.y = rnd() * 6.28;
      const grupos = Array.from({ length: K }, () => []);
      for (const it of gerarMuda(p, Hp * lerp(.9, 1.08, rnd()), rnd)) grupos[Math.min(K - 1, Math.floor(it.ordem * K))].push(it.g);
      grupos.forEach((gs, k) => {
        if (!gs.length) return;
        const mesh = new THREE.Mesh(fundir(gs), matFolha); mesh.scale.setScalar(.001);
        mesh.userData = { t0: tempo + .12 + k * .22 + q * .09, fase: q * 1.7 + k * 2.1 }; sub.add(mesh); s.mudas.push(mesh);
      });
      pg.add(sub);
    }
    s.g.add(pg);
  }

  // Acabamento do kit por cima do substrato: grãos de cinasita ou lascas de casca de pinus.
  function montarAcab(s, v) {
    if (s.acabG) limpar(s.acabG); s.acabG = null;
    if (v.kit !== 'c' && v.kit !== 'p') return;
    const m = s.m, r = rng32(semente(v.chave + v.kit) + 11), cina = v.kit === 'c';
    const area = m.jard ? (m.C - 2 * m.e) * (m.L - 2 * m.e) : Math.PI * Math.pow(m.rInt(m.ySolo), 2);
    const n = clamp(Math.round(area * (cina ? 950 : 560)), 26, cina ? 240 : 150);
    const im = new THREE.InstancedMesh(cina ? geoCina : geoPinus, matGrao, n), o = new THREE.Object3D(), cor = new THREE.Color();
    for (let i = 0; i < n; i++) {
      let x, z;
      if (m.jard) { x = lerp(-.5, .5, r()) * (m.C - 2 * m.e - .03); z = lerp(-.5, .5, r()) * (m.L - 2 * m.e - .03); }
      else { const rad = Math.sqrt(r()) * (m.rInt(m.ySolo) - .016), a = r() * 6.283; x = Math.sin(a) * rad; z = Math.cos(a) * rad; }
      o.position.set(x, r() * .006, z); o.rotation.set(r() * 3, r() * 6.283, r() * 3);
      if (cina) o.scale.setScalar(lerp(.011, .018, r())); else { o.rotation.x *= .12; o.rotation.z *= .12; o.scale.set(lerp(.024, .042, r()), lerp(.004, .008, r()), lerp(.012, .022, r())); }
      o.updateMatrix(); im.setMatrixAt(i, o.matrix);
      im.setColorAt(i, cor.set(COR_ACAB[v.kit]).multiplyScalar(lerp(.7, 1.2, r())));
    }
    im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
    const g = s.acabG = new THREE.Group(); g.position.y = m.ySolo + .004; g.add(im); g.userData.t0 = tempo; g.scale.setScalar(.001); s.g.add(g);
  }

  // Forração vegetal do kit: mudas baixas em volta da planta principal.
  function montarForr(s, v) {
    if (s.forrG) limpar(s.forrG); s.forrG = null; s.forrMudas = [];
    if (v.kit !== 'f' || !v.forr) return;
    const m = s.m, p = v.forr, fg = s.forrG = new THREE.Group(), pts = []; fg.position.y = m.ySolo;
    if (m.jard) { const n = clamp(Math.round(m.C / .16), 3, 7); for (let i = 0; i < n; i++) pts.push([((i + .5) / n - .5) * (m.C - 2 * m.e - .05), (i % 2 ? -1 : 1) * (m.L / 2 - m.e) * .5]); }
    else {
      const rb = m.boca / 2, n = rb < .13 ? 3 : rb < .2 ? 4 : rb < .3 ? 5 : 7, rad = rb * (v.planta ? .66 : .52);
      for (let i = 0; i < n; i++) { const a = i / n * 6.283 + .9; pts.push([Math.sin(a) * rad, Math.cos(a) * rad]); }
      if (!v.planta) pts.push([0, 0]);
    }
    const Hf = clamp(m.boca * .5, .1, .2);
    pts.forEach(([x, z], q) => {
      const rnd = rng32(semente(p.id + v.chave + 'f') + q * 131), sub = new THREE.Group(); sub.position.set(x, 0, z); sub.rotation.y = rnd() * 6.28;
      const mesh = new THREE.Mesh(fundir(gerarMuda(p, Hf * lerp(.85, 1.1, rnd()), rnd).map(it => it.g)), matFolha); mesh.scale.setScalar(.001);
      mesh.userData = { t0: tempo + .1 + q * .07, fase: q * 1.3 + 4 }; sub.add(mesh); s.forrMudas.push(mesh); fg.add(sub);
    });
    s.g.add(fg);
  }

  function setComposicao(lista, o = {}) {
    if (o.camadas) defCamadas = o.camadas;
    if (o.ativo != null) ativo = o.ativo;
    while (slots.length > lista.length) { const s = slots.pop(); limpar(s.g); cena.remove(s.anel); s.mat.dispose(); s.matSolo.dispose(); s.anel.material.dispose(); }
    lista.forEach((v, i) => {
      let s = slots[i]; if (!s) { s = slots[i] = criarSlot(); s.g.scale.setScalar(.001); }
      const gk = [v.forma, v.c, v.l, v.a, v.chave].join('|'), pk = v.planta ? [v.planta.id, v.qtd, gk].join('|') : '';
      const novoVaso = s.gk !== gk;
      if (novoVaso) { montarVaso(s, v); s.gk = gk; s.pk = s.ak = s.fk = null; }
      if (s.pk !== pk) { montarPlanta(s, v); s.pk = pk; }
      const ak = (v.kit || '') + '|' + gk, fk = v.kit === 'f' && v.forr ? [v.forr.id, v.planta ? 1 : 0, gk].join('|') : '';
      if (s.ak !== ak) { montarAcab(s, v); s.ak = ak; }
      if (s.fk !== fk) { montarForr(s, v); s.fk = fk; }
      const ca = s.camadas.find(c => c.id === 'acabamento');
      if (ca) { ca.mt.color.set(COR_ACAB[v.kit] || (v.kit === 'f' ? '#4F8A2E' : '#B9B3A3')); ca.mt.emissive.copy(ca.mt.color); }
      s.corAlvo.set(v.cor || '#cbccc6'); s.rugAlvo = v.cor ? (v.acet ? .4 : .84) : .93;
      s.mat.bumpScale = v.cor ? .7 : 1.4;
      s.kit = !!v.kit; s.soloAlvo.copy(v.kit === 'c' ? corCina : v.kit === 'p' ? corPinus : corSolo);
    });
    posicionar();
    if (ativo >= slots.length) ativo = Math.max(0, slots.length - 1);
  }

  function posicionar() {
    const arr = ARRANJO[slots.length]; if (!arr) return;
    let pt = 0, pf = 0;
    arr.forEach(([i, f]) => { const p = slots[i].m.prof; if (f < 0) pt = Math.max(pt, p); else if (f > 0) pf = Math.max(pf, p); });
    const zo = (pt + pf) / 4 + .035; // as duas fileiras nunca se tocam
    let x = 0, ant = null;
    arr.forEach(([i, f]) => {
      const s = slots[i], w = s.m.largX;
      if (ant) x += (ant.w + w) / 2 + (ant.f === f ? .14 : -Math.min(ant.w, w) * .3); // fileiras diferentes se encaixam um pouco
      s.x = x; s.z = f * zo; ant = { w, f };
    });
    const pri = slots[arr[0][0]], ult = slots[arr[arr.length - 1][0]], meio = (pri.x - pri.m.largX / 2 + ult.x + ult.m.largX / 2) / 2;
    slots.forEach(s => { s.x -= meio; if (s.g.scale.x < .01 && !s.posto) { s.g.position.set(s.x, 0, s.z); s.posto = true; } });
  }

  function caixa(todos) {
    const lista = todos || !slots[ativo] ? slots : [slots[ativo]];
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, alt = .2;
    for (const s of lista) {
      const folga = s.altPlanta ? s.altPlanta * .3 : 0;
      x0 = Math.min(x0, s.x - s.m.largX / 2 - folga); x1 = Math.max(x1, s.x + s.m.largX / 2 + folga);
      z0 = Math.min(z0, s.z - s.m.prof / 2 - folga); z1 = Math.max(z1, s.z + s.m.prof / 2 + folga);
      alt = Math.max(alt, s.m.H + (s.altPlanta || 0) * .84);
    }
    if (!lista.length) { x0 = -.3; x1 = .3; z0 = -.1; z1 = .1; }
    return { cx: (x0 + x1) / 2, larg: x1 - x0, alt, prof: Math.max(.2, z1 - z0), cz: (z0 + z1) / 2 };
  }

  function quadro(dt) {
    tempo += dt;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const focado = modo === 'kit' && slots.length > 1, tv = Math.tan(cam.fov * GRAU / 2); // fora do corte do kit, a composição inteira fica sempre à vista
    let b = caixa(true);
    if (focado) b = caixa(false); // no corte do kit só o vaso em edição fica no palco, para nenhum outro tapar as camadas
    const util = clamp(1 - (margem.topo + margem.base) / h, .5, 1);
    const raio = (Math.abs(Math.cos(az)) * b.larg / 2 + Math.abs(Math.sin(az)) * b.prof / 2) * (focado ? 1.35 : 1.06) + b.prof * .12;
    const dAlvo = Math.max((raio + .06) / (tv * cam.aspect), (b.alt / 2 + .05) / (tv * util)) + b.prof * .35;
    const k = 1 - Math.pow(.002, dt);
    dist = lerp(dist, clamp(dAlvo, 1.2, 30), k);
    const desloc = (margem.topo - margem.base) / h * dist * tv;
    alvo.x = lerp(alvo.x, b.cx, k); alvo.z = lerp(alvo.z, b.cz, k); alvo.y = lerp(alvo.y, b.alt * .5 + desloc, k);
    const fileiras = slots.length > 2;
    const polAlvo = (modo === 'kit' ? 78 : fileiras ? 68 : modo === 'plantas' ? 70 : 73) * GRAU;
    // vista frontal: nada de giro de 360°. Só um balanço leve e o arrasto, limitados a poucos graus, e a câmera volta sozinha.
    if (!arrastando && tempo > pausaAuto) desvio = lerp(desvio, 0, 1 - Math.pow(.06, dt));
    const azAlvo = desvio + (calmo || arrastando ? 0 : Math.sin(tempo * .42) * BALANCO);
    az = lerp(az, azAlvo, 1 - Math.pow(.0005, dt));
    pol = lerp(pol, polAlvo, k * .5);
    cam.position.set(alvo.x + dist * Math.sin(pol) * Math.sin(az), alvo.y + dist * Math.cos(pol), alvo.z + dist * Math.sin(pol) * Math.cos(az));
    cam.lookAt(alvo);

    // luz
    const L = LUZES[luz], kl = 1 - Math.pow(.02, dt), nat = semNatural ? .28 : 1;
    luzAtual.i = lerp(luzAtual.i, L.i * nat, kl); luzAtual.hemi = lerp(luzAtual.hemi, L.hemi * (semNatural ? .5 : 1), kl); luzAtual.fill = lerp(luzAtual.fill, L.fill * nat, kl);
    luzAtual.lamp = lerp(luzAtual.lamp, semNatural ? 2.6 : 0, kl);
    luzAtual.pos.lerp(_v.set(L.pos[0], L.pos[1], L.pos[2]), kl); luzAtual.cor.lerp(_c2.set(L.cor), kl); luzAtual.ceu.lerp(_c2.set(L.ceu), kl); luzAtual.chao.lerp(_c2.set(L.chao), kl);
    sol.intensity = luzAtual.i; sol.color.copy(luzAtual.cor); sol.position.copy(luzAtual.pos).add(alvo); sol.target.position.copy(alvo);
    hemi.intensity = luzAtual.hemi; hemi.color.copy(luzAtual.ceu); hemi.groundColor.copy(luzAtual.chao); fill.intensity = luzAtual.fill;
    lamp.intensity = luzAtual.lamp; lampG.visible = luzAtual.lamp > .05;
    const todos = caixa(true);
    lampG.position.set(todos.cx + .12, todos.alt + .42, .25); bulbo.material.color.setScalar(clamp(luzAtual.lamp / 2.6, 0, 1)).multiply(_c2.set('#ffe2b0'));
    poca.position.x = todos.cx; poca.scale.setScalar(todos.larg / 2 + .9);
    poca.material.opacity = lerp(poca.material.opacity, luz === 'sol' ? .3 : luz === 'meia' ? .2 : .11, kl);

    // vasos, plantas e kit
    slots.forEach((s, i) => {
      const idade = tempo - s.nasc, e = calmo ? 1 : outBack(clamp(idade / .7, 0, 1));
      s.vis = lerp(s.vis ?? 1, focado && i !== ativo ? 0 : 1, calmo ? 1 : 1 - Math.pow(.0008, dt));
      const ev = e * s.vis;
      s.g.scale.setScalar(Math.max(.001, ev)); s.g.visible = s.vis > .02;
      s.g.position.x = lerp(s.g.position.x, s.x, k); s.g.position.z = lerp(s.g.position.z, s.z, k);
      const ps = clamp((tempo - s.salto) / .62, 0, 1);
      s.g.position.y = ps < 1 ? Math.sin(ps * Math.PI) * .09 * (1 - ps * .3) : 0;
      if (s.vaso && !calmo) s.vaso.rotation.y = (1 - outCubic(clamp(idade / .9, 0, 1))) * -.3;
      s.mat.color.lerp(s.corAlvo, 1 - Math.pow(.004, dt)); s.mat.roughness = lerp(s.mat.roughness, s.rugAlvo, kl);
      s.matSolo.color.lerp(s.soloAlvo, kl);
      const sel = i === ativo && !!FOCO[modo] && slots.length > 1, pulso = ps < 1 ? 1 + Math.sin(ps * Math.PI) * .35 : 1;
      s.anel.position.set(s.g.position.x, .003, s.g.position.z);
      s.anel.material.opacity = lerp(s.anel.material.opacity, sel ? .95 : modo === 'instalacao' ? .7 : .34, kl);
      const m = s.m, sx = (m.jard ? m.C / 2 : m.rExt(0)) + .05, sz = (m.jard ? m.L / 2 : m.rExt(0)) + .05;
      s.anel.scale.set(sx * pulso * ev, 1, sz * pulso * ev); s.anel.visible = s.vis > .02;
      for (const lista of [s.mudas, s.forrMudas]) for (const f of lista) {
        const p = calmo ? 1 : clamp((tempo - f.userData.t0) / .95, 0, 1);
        f.scale.setScalar(Math.max(.001, outBack(p)));
        if (!calmo) { f.rotation.z = Math.sin(tempo * .9 + f.userData.fase) * .014; f.rotation.x = Math.cos(tempo * .7 + f.userData.fase) * .011; }
      }
      if (s.acabG) s.acabG.scale.setScalar(Math.max(.001, calmo ? 1 : outCubic(clamp((tempo - s.acabG.userData.t0) / .55, 0, 1))));
      const corte = modo === 'kit' && i === ativo;
      s.mat.clippingPlanes = corte ? [plano] : null;
      if (corte) plano.constant = s.g.position.z;
      if (s.kitG) {
        s.kitG.visible = corte;
        if (corte) for (const c of s.camadas) {
          const p = calmo ? 1 : clamp((tempo - kitDesde - c.ordem * .16) / .6, 0, 1), cheio = s.kit ? 1 : .24;
          const op = camadaSel ? (camadaSel === c.id ? 1 : .2 * cheio + .08) : cheio;
          c.obj.position.y = (1 - outCubic(p)) * .3; c.mt.opacity = lerp(c.mt.opacity, op * p, 1 - Math.pow(.001, dt));
          c.mt.emissiveIntensity = lerp(c.mt.emissiveIntensity, camadaSel === c.id ? .35 + Math.sin(tempo * 4) * .12 : 0, kl);
        }
      }
      const some = corte && camadaSel;
      if (s.plantaG) s.plantaG.visible = !some; if (s.forrG) s.forrG.visible = !some; if (s.acabG) s.acabG.visible = !some;
    });
    renderer.render(cena, cam);
  }
  const _v = new V3(), _c2 = new THREE.Color();

  function redimensionar() {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
  }

  // gesto: arrastar inclina a vista poucos graus; toque curto escolhe o vaso
  let px = 0, py = 0, andou = 0, pid = null;
  const raio = new THREE.Raycaster(), ponto = new V2();
  canvas.addEventListener('pointerdown', e => { pid = e.pointerId; px = e.clientX; py = e.clientY; andou = 0; arrastando = true; });
  canvas.addEventListener('pointermove', e => {
    if (!arrastando || e.pointerId !== pid) return;
    const dx = e.clientX - px, dy = e.clientY - py; px = e.clientX; py = e.clientY; andou += Math.abs(dx) + Math.abs(dy);
    desvio = clamp(desvio - dx * .0042, -ARRASTO, ARRASTO);
    if (andou > 12 && onGiro) { onGiro(); onGiro = null; }
  });
  const soltar = e => {
    if (!arrastando || (e.pointerId != null && e.pointerId !== pid)) return;
    arrastando = false; pausaAuto = tempo + 1.4;
    if (e.type === 'pointerup' && andou < 8 && onPick) {
      const r = canvas.getBoundingClientRect(); ponto.set((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      raio.setFromCamera(ponto, cam);
      const hit = raio.intersectObjects(slots.map(s => s.g), true)[0];
      if (hit) { let o = hit.object; while (o && !slots.some(s => s.g === o)) o = o.parent; const i = slots.findIndex(s => s.g === o); if (i >= 0) onPick(i); }
    }
  };
  canvas.addEventListener('pointerup', soltar); canvas.addEventListener('pointercancel', soltar); canvas.addEventListener('pointerleave', soltar);

  // laço: só desenha com a aba e o palco visíveis
  let raf = 0, antes = 0, visivel = true, naTela = true;
  const laco = t => { raf = requestAnimationFrame(laco); const dt = Math.min(.05, (t - antes) / 1000 || .016); antes = t; quadro(dt); };
  const ligar = () => { if (!raf && visivel && naTela) { antes = performance.now(); raf = requestAnimationFrame(laco); } };
  const desligar = () => { if (raf) cancelAnimationFrame(raf); raf = 0; };
  document.addEventListener('visibilitychange', () => { visivel = !document.hidden; visivel ? ligar() : desligar(); });
  if ('IntersectionObserver' in window) new IntersectionObserver(es => { naTela = es[0].isIntersecting; naTela ? ligar() : desligar(); }).observe(canvas);
  if ('ResizeObserver' in window) new ResizeObserver(redimensionar).observe(canvas); else window.addEventListener('resize', redimensionar);
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); desligar(); });
  canvas.addEventListener('webglcontextrestored', ligar);
  redimensionar(); ligar();

  return {
    setComposicao,
    setAtivo(i) { if (i !== ativo) { ativo = i; kitDesde = tempo; } },
    setModo(m) { if (m === modo) return; if (m === 'kit') kitDesde = tempo; if (m === 'instalacao') this.saltar(); modo = m; },
    setLuz(l, sem) { luz = LUZES[l] ? l : 'meia'; semNatural = !!sem; },
    setCamada(id) { camadaSel = id || null; },
    setMargem(topo, base) { margem = { topo, base }; },
    reiniciarKit() { kitDesde = tempo; },
    saltar(i) { if (i != null) { if (slots[i]) slots[i].salto = tempo; return; } slots.forEach((s, k) => s.salto = tempo + k * .16); },
    aoEscolher(f) { onPick = f; }, aoGirar(f) { onGiro = f; },
    quadroUnico(dt = .016) { quadro(dt); },
    get total() { return slots.length; },
  };
}
