// Reconhecimento dos elementos da peça para a cotagem automática do desenho (fase B):
// cilindros (Ø), faces, chanfros, cones, raios, roscas e furos, a partir do contorno técnico
// (partContour em shared/drawing.js). Sem interface: testado no Node.
//
// O contorno vem da peça simulada, então as medidas herdam a resolução da simulação
// (~0,05 mm em Z): as cotas saem ao décimo (`nice`).

import { METRIC_COARSE } from './cycles.js';

const H_TOL = 0.01; // reta horizontal / vertical
const NOSE_MAX = 1.0; // raio côncavo menor que isto é o raio da ponta da ferramenta, não cota
const CHAMFER_MAX = 3.2; // chanfro: até ~3 mm em cada direção
const KEY_MERGE = 0.2; // posições em Z mais próximas que isto contam como uma só

/**
 * Valor de cota, ao décimo de milímetro: as faces medidas na peça simulada ficam entre duas
 * amostras (±0,05 mm), então os centésimos seriam ruído. Metade arredondada para longe do
 * zero (Math.round(-359.5) daria -359: -35,9 em vez de -36).
 */
export function nice(v) {
  return (Math.sign(v) * Math.round(Math.abs(v) * 10 + 1e-9)) / 10 + 0;
}

/** Texto da cota com a vírgula ou o ponto decimal. */
export const fmtDim = (v, dec = ',') => String(nice(v)).replace('.', dec);

// circunferência pelos três pontos (centro e raio) ou null se alinhados
function circle3(a, b, c) {
  const d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]));
  if (Math.abs(d) < 1e-12) return null;
  const s = (p) => p[0] * p[0] + p[1] * p[1];
  const cz = (s(a) * (b[1] - c[1]) + s(b) * (c[1] - a[1]) + s(c) * (a[1] - b[1])) / d;
  const cr = (s(a) * (c[0] - b[0]) + s(b) * (a[0] - c[0]) + s(c) * (b[0] - a[0])) / d;
  return { c: [cz, cr], R: Math.hypot(a[0] - cz, a[1] - cr) };
}

/** Circunferência por mínimos quadrados (Kåsa): { c, R, err (maior desvio), ss (soma dos quadrados) }. */
export function lsqCircle(P) {
  let mx = 0;
  let my = 0;
  for (const [x, y] of P) {
    mx += x;
    my += y;
  }
  mx /= P.length;
  my /= P.length;
  let suu = 0, svv = 0, suv = 0, suuu = 0, svvv = 0, suvv = 0, svuu = 0;
  for (const [x, y] of P) {
    const u = x - mx;
    const v = y - my;
    suu += u * u;
    svv += v * v;
    suv += u * v;
    suuu += u * u * u;
    svvv += v * v * v;
    suvv += u * v * v;
    svuu += v * u * u;
  }
  const det = suu * svv - suv * suv;
  if (Math.abs(det) < 1e-12) return null;
  const b1 = (suuu + suvv) / 2;
  const b2 = (svvv + svuu) / 2;
  const uc = (b1 * svv - b2 * suv) / det;
  const vc = (b2 * suu - b1 * suv) / det;
  const c = [uc + mx, vc + my];
  const R = Math.sqrt(uc * uc + vc * vc + (suu + svv) / P.length);
  let err = 0;
  let ss = 0;
  for (const p of P) {
    const d = Math.abs(Math.hypot(p[0] - c[0], p[1] - c[1]) - R);
    err = Math.max(err, d);
    ss += d * d;
  }
  return { c, R, err, ss };
}

const angOf = (p, q) => Math.atan2(q[1] - p[1], q[0] - p[0]);
const turn = (a, b) => {
  let t = b - a;
  while (t > Math.PI) t -= 2 * Math.PI;
  while (t < -Math.PI) t += 2 * Math.PI;
  return t;
};

/**
 * Elementos de um contorno (pontos [z, raio] com z crescente). `outer`: true para o perfil
 * externo (material abaixo dele), false para o furo (material acima).
 * Devolve [{ type: 'cyl'|'face'|'chamfer'|'cone'|'arc'|'nose', a, b (pontos), … }].
 */
export function elementsOf(input, outer = true) {
  const pts = cleanup(input);
  const n = pts.length;
  if (n < 2) return [];
  // 1) arcos: trechos de 4 ou mais pontos que cabem numa circunferência (desvio ≤ 0,04 mm),
  // virando pelo menos 15°; o maior trecho possível a partir de cada ponto
  const fitArc = (s, e, tol = 0.05) => fitPts(pts.slice(s, e + 1), tol);
  const fitPts = (P, tol) => {
    const fit = circle3(P[0], P[Math.floor(P.length / 2)], P[P.length - 1]);
    if (!fit || fit.R > 500) return null;
    const maxChord = Math.min(2.5, 0.6 * fit.R);
    for (let q = 1; q < P.length; q++) if (Math.hypot(P[q][0] - P[q - 1][0], P[q][1] - P[q - 1][1]) > maxChord) return null;
    for (const p of P) if (Math.abs(Math.hypot(p[0] - fit.c[0], p[1] - fit.c[1]) - fit.R) > tol) return null;
    let sweep = 0;
    let sign = 0;
    for (let q = 1; q < P.length - 1; q++) {
      const t = turn(angOf(P[q - 1], P[q]), angOf(P[q], P[q + 1]));
      if (Math.abs(t) > 0.53) return null; // > 30° num vértice é canto, não arco
      if (Math.abs(t) > 1e-3) {
        if (sign && Math.sign(t) !== sign) return null;
        sign = Math.sign(t);
      }
      sweep += t;
    }
    if (Math.abs(sweep) < 0.26) return null;
    return { ...fit, P };
  };

  // 2) elementos
  const raw = [];
  for (let s = 0; s < n - 1; ) {
    let best = null;
    for (let e = s + 3; e < n; e++) {
      const f = fitArc(s, e);
      if (f) best = { e, f };
      else if (best && e > best.e + 2) break;
    }
    if (best) {
      const { P, R, c } = best.f;
      raw.push({ type: 'arc', a: P[0], b: P[P.length - 1], pts: P, R, c });
      s = best.e;
      continue;
    }
    const a = pts[s];
    const b = pts[s + 1];
    const dz = b[0] - a[0];
    const dr = b[1] - a[1];
    const deg = (Math.atan2(Math.abs(dr), Math.abs(dz)) * 180) / Math.PI;
    if (deg < 1 || Math.abs(dr) < H_TOL) raw.push({ type: 'cyl', a, b, r: (a[1] + b[1]) / 2 });
    else if (deg > 84 || Math.abs(dz) < H_TOL) raw.push({ type: 'face', a, b, z: (a[0] + b[0]) / 2 });
    else raw.push({ type: 'slope', a, b });
    s++;
  }

  // arcos vizinhos (com pedaços curtos no meio) que cabem na mesma circunferência viram um
  for (let i = 0; i < raw.length - 1; i++) {
    const A = raw[i];
    if (A.type !== 'arc' && !(A.type === 'slope' && Math.hypot(A.b[0] - A.a[0], A.b[1] - A.a[1]) <= 1.3)) continue;
    for (let j = i + 1; j < Math.min(raw.length, i + 4); j++) {
      const group = raw.slice(i, j + 1);
      const shortOrArc = (el) => el.type === 'arc' || (el.type === 'slope' && Math.hypot(el.b[0] - el.a[0], el.b[1] - el.a[1]) <= 1.3);
      if (!group.every(shortOrArc) || !group.some((el) => el.type === 'arc')) continue;
      const P = [group[0].a];
      for (const el of group) P.push(...(el.pts ? el.pts.slice(1) : [el.b]));
      const f = fitPts(P, 0.08);
      if (!f) continue;
      raw.splice(i, j - i + 1, { type: 'arc', a: P[0], b: P[P.length - 1], pts: P, R: f.R, c: f.c });
      i--;
      break;
    }
  }

  // dois arcos seguidos virando para o mesmo lado (raios tangentes, como numa gola):
  // redivide os pontos onde os dois ajustes ficam melhores; e cada arco ganha o centro e o
  // raio por mínimos quadrados
  const turnSign = (P) => Math.sign(turn(angOf(P[0], P[1]), angOf(P[P.length - 2], P[P.length - 1])));
  for (let i = 0; i < raw.length - 1; i++) {
    const A = raw[i];
    const B = raw[i + 1];
    if (A.type !== 'arc' || B.type !== 'arc' || turnSign(A.pts) !== turnSign(B.pts)) continue;
    const P = [...A.pts, ...B.pts.slice(1)];
    let best = null;
    for (let k = 3; k <= P.length - 4; k++) {
      const fa = lsqCircle(P.slice(0, k + 1));
      const fb = lsqCircle(P.slice(k));
      if (!fa || !fb) continue;
      const e = fa.ss + fb.ss; // soma dos quadrados: um ponto ruim não decide a divisão
      if (!best || e < best.e) best = { k, e };
    }
    if (best) {
      const PA = P.slice(0, best.k + 1);
      const PB = P.slice(best.k);
      raw[i] = { type: 'arc', a: PA[0], b: PA[PA.length - 1], pts: PA };
      raw[i + 1] = { type: 'arc', a: PB[0], b: PB[PB.length - 1], pts: PB };
    }
  }
  for (const el of raw) {
    if (el.type !== 'arc') continue;
    const f = lsqCircle(el.pts);
    if (f) Object.assign(el, { c: f.c, R: f.R });
  }
  // ponta do arco tangente a um cilindro (ou a uma face): vai para o ponto de tangência
  raw.forEach((el, i) => {
    if (el.type !== 'arc') return;
    for (const [nb, end] of [[raw[i - 1], 'a'], [raw[i + 1], 'b']]) {
      if (nb?.type === 'cyl' && Math.abs(Math.abs(nb.r - el.c[1]) - el.R) < 0.1) {
        el[end] = [el.c[0], nb.r];
        nb[end === 'a' ? 'b' : 'a'] = [el.c[0], nb.r];
      } else if (nb?.type === 'face' && Math.abs(Math.abs(nb.z - el.c[0]) - el.R) < 0.1) {
        el[end] = [nb.z, el.c[1]];
      }
    }
  });

  // 3) chanfro × cone; raio de ponta × raio do desenho. O canto "teórico" Q (cruzamento das
  // retas vizinhas) fica fora do material num chanfro/arredondamento (canto quebrado) e dentro
  // dele num canto côncavo (concordância).
  const lineAt = (el, end) => (end ? [el.pts?.at(-2) ?? el.a, el.b] : [el.a, el.pts?.[1] ?? el.b]);
  // vizinho "de verdade": pula pedacinhos (raio de ponta, rebarba) com menos de 0,6 mm
  const elLen = (el) => Math.hypot(el.b[0] - el.a[0], el.b[1] - el.a[1]);
  const neighbor = (i, dir) => {
    let j = i + dir;
    while (raw[j] && elLen(raw[j]) < 0.6 && raw[j].type !== 'cyl' && raw[j].type !== 'face') j += dir;
    return raw[j];
  };
  const cornerOutside = (i) => {
    const el = raw[i];
    const prev = neighbor(i, -1);
    const next = neighbor(i, 1);
    if (!prev || !next) return true; // na ponta da peça: canto quebrado
    const [p1, p2] = lineAt(prev, true);
    const [q1, q2] = lineAt(next, false);
    const d1 = [p2[0] - p1[0], p2[1] - p1[1]];
    const d2 = [q2[0] - q1[0], q2[1] - q1[1]];
    const den = d1[0] * d2[1] - d1[1] * d2[0];
    // vizinhos paralelos (entre dois cilindros: flanco de canal, cone): não é canto quebrado
    if (Math.abs(den) < 0.035 * Math.hypot(...d1) * Math.hypot(...d2)) return false; // < 2°
    const t = ((q1[0] - p1[0]) * d2[1] - (q1[1] - p1[1]) * d2[0]) / den;
    const Q = [p1[0] + t * d1[0], p1[1] + t * d1[1]];
    // altura do elemento na posição de Q (reta entre as pontas)
    const { a, b } = el;
    const f = Math.abs(b[0] - a[0]) < 1e-9 ? 0.5 : (Q[0] - a[0]) / (b[0] - a[0]);
    const rAt = a[1] + f * (b[1] - a[1]);
    return outer ? Q[1] > rAt : Q[1] < rAt;
  };
  const typed = raw.map((el, i) => {
    if (el.type === 'slope') {
      const dz = Math.abs(el.b[0] - el.a[0]);
      const dr = Math.abs(el.b[1] - el.a[1]);
      const angle = (Math.atan2(dr, dz) * 180) / Math.PI;
      const out = cornerOutside(i);
      if (Math.max(dz, dr) < 0.45 && (i === 0 || i === raw.length - 1 || out)) return { ...el, type: 'burr' }; // rebarba do corte
      if (dz <= CHAMFER_MAX && dr <= CHAMFER_MAX) {
        if (out) return { ...el, type: 'chamfer', size: nice(dz), angle };
        if (Math.hypot(dz, dr) <= 1.3) return { ...el, type: 'nose' };
        // canto de dentro chanfrado (base de um ressalto): chanfro, se encosta numa face
        const nb = [neighbor(i, -1), neighbor(i, 1)];
        if (nb.some((x) => !x || x.type === 'face')) return { ...el, type: 'chamfer', size: nice(dz), angle };
      }
      return { ...el, type: 'cone', angle };
    }
    if (el.type === 'arc' && el.R < NOSE_MAX && !cornerOutside(i)) return { ...el, type: 'nose' };
    return el;
  });
  // chanfro encurtado pelo raio da ponta (ou por uma rebarba na ponta da peça): as pontas do
  // chanfro vão até o fim desses pedacinhos
  typed.forEach((el, i) => {
    if (el.type !== 'chamfer') return;
    let { a, b } = el;
    for (let j = i - 1; j >= 0 && ['nose', 'burr'].includes(typed[j].type); j--) a = typed[j].a;
    for (let j = i + 1; j < typed.length && ['nose', 'burr'].includes(typed[j].type); j++) b = typed[j].b;
    const dz = Math.abs(b[0] - a[0]);
    const dr = Math.abs(b[1] - a[1]);
    Object.assign(el, { a, b, size: nice(dz), angle: (Math.atan2(dr, dz) * 180) / Math.PI });
  });
  return typed;
}

/**
 * Tira os trechos menores que `min` (rebarbas do corte, degraus de uma amostra): apaga o
 * vértice que menos muda a forma (o mais perto da reta entre os vizinhos).
 */
function cleanup(input, min = 0.25) {
  const P = input.map((p) => p.slice());
  const len = (k) => Math.hypot(P[k + 1][0] - P[k][0], P[k + 1][1] - P[k][1]);
  const dev = (k) => {
    if (k <= 0 || k >= P.length - 1) return Infinity;
    const [a, b, c] = [P[k - 1], P[k], P[k + 1]];
    const l = Math.hypot(c[0] - a[0], c[1] - a[1]);
    if (l < 1e-12) return 0;
    return Math.abs((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / l;
  };
  for (let guard = 0; guard < 10000 && P.length > 2; guard++) {
    let k = -1;
    for (let q = 0; q < P.length - 1; q++) if (len(q) < min) { k = q; break; }
    if (k < 0) break;
    // nas pontas, a ponta fica e some o vértice de dentro
    const drop = k === 0 ? 1 : k === P.length - 2 ? k : dev(k) <= dev(k + 1) ? k : k + 1;
    if (P.length <= 2) break;
    P.splice(drop, 1);
  }
  return P;
}

/** Rosca métrica: "M20" (passo grosso), "M20×1,5" (fino) ou "M24×Ph4P2" (várias entradas). */
export function threadLabel(major, lead, starts = 1, dec = ',') {
  const d = nice(major);
  const pitch = lead / starts;
  const f = (v) => fmtDim(v, dec);
  if (starts > 1) return `M${f(d)}×Ph${f(lead)}P${f(pitch)}`;
  if (Number.isInteger(d) && Math.abs((METRIC_COARSE[d] ?? -1) - pitch) < 1e-6) return `M${d}`;
  return `M${f(d)}×${f(pitch)}`;
}

/**
 * Elementos e posições a cotar: { outer, inner, keys (Z das faces e mudanças do perfil
 * externo), innerKeys (fundos e degraus do furo), threads } a partir do contorno técnico e
 * das roscas (threadFeatures). profileThreads: [{ kind, lead }] (uma por hélice).
 */
export function recognize(contour, threads = [], profileThreads = []) {
  const outer = elementsOf(contour.outer, true);
  const inner = contour.inner ? elementsOf(contour.inner, false) : [];
  const z0 = contour.z0;
  const z1 = contour.z1;

  const keys = [z0, z1];
  // raio de ponta e rebarba não contam: os vizinhos "de verdade" de cada elemento
  const sig = outer.filter((el) => el.type !== 'nose' && el.type !== 'burr');
  sig.forEach((el, i) => {
    if (el.type === 'face') keys.push(el.z);
    if (el.type === 'cone') {
      // ponta do cone no canto teórico: onde a reta do cone encontra o cilindro vizinho (o raio
      // da ponta da ferramenta arredonda o canto e afasta a ponta medida)
      const zAtR = (r) => el.a[0] + ((r - el.a[1]) * (el.b[0] - el.a[0])) / (el.b[1] - el.a[1]);
      const prev = sig[i - 1];
      const next = sig[i + 1];
      // (num cone raso, o cruzamento é sensível ao ruído do raio: vale a ponta medida)
      const steep = el.angle >= 15;
      keys.push(steep && prev?.type === 'cyl' && Math.abs(zAtR(prev.r) - el.a[0]) < 1 ? zAtR(prev.r) : el.a[0]);
      keys.push(steep && next?.type === 'cyl' && Math.abs(zAtR(next.r) - el.b[0]) < 1 ? zAtR(next.r) : el.b[0]);
    }
    // arco grande ligando cilindros/cones (esfera, gola): as pontas são posições cotadas;
    // arredondamento num canto com face (RND) não
    if (el.type === 'arc') {
      const nearFace = [sig[i - 1], sig[i + 1]].some((x) => x?.type === 'face');
      if (!nearFace) keys.push(el.a[0], el.b[0]);
    }
  });

  // furo: as faces (degraus e fundo reto) e o fim do furo cego (ponta da broca); o furo
  // passante não ganha profundidade
  const innerKeys = [];
  const isig = inner.filter((el) => el.type !== 'nose' && el.type !== 'burr');
  isig.forEach((el, i) => {
    if (el.type === 'face') innerKeys.push(el.z);
    if (el.type === 'cyl' && el.r > 0.05 && i > 0 && isig[i - 1].type !== 'face' && el.a[0] > z0 + KEY_MERGE) innerKeys.push(el.a[0]);
  });

  const th = threads.map((t) => {
    const starts = Math.max(1, profileThreads.filter((p) => p.kind === t.kind).length);
    const lead = profileThreads.find((p) => p.kind === t.kind)?.lead ?? 0;
    const major = t.kind === 'ext' ? t.crestR * 2 : t.rootR * 2;
    return { ...t, major, lead, starts };
  });

  // posições ao décimo quando a diferença é só a resolução das amostras (faces entre duas
  // amostras): assim as cotas somam certo (30, não 29,95)
  const e0 = nice(z0);
  const e1 = nice(z1);
  // perto de uma ponta da peça vale a ponta (a ponta de uma esfera em Z-0,1 é a face Z0)
  const snap = (list) => mergeKeys(list.map((z) => (Math.abs(z - e0) <= KEY_MERGE ? e0 : Math.abs(z - e1) <= KEY_MERGE ? e1 : nice(z))));
  return { outer, inner, keys: snap(keys), innerKeys: snap(innerKeys.filter((z) => z < z1 - KEY_MERGE)), threads: th, z0: e0, z1: e1 };
}

function mergeKeys(list) {
  const s = [...list].sort((a, b) => a - b);
  const out = [];
  for (const z of s) if (!out.length || z - out[out.length - 1] > KEY_MERGE) out.push(z);
  return out;
}
