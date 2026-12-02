// Desenho técnico da peça pronta (sem interface): folha A4 deitada em SVG, com
//  - vista frontal em meio corte (metade de cima em vista, de baixo cortada e hachurada);
//    peça maciça sai em vista completa, sem corte (eixo não se corta no sentido longitudinal);
//  - vista lateral direita (círculos), à esquerda da frontal: 1º diedro (ABNT). É o lado
//    da face usinada (Z0): os degraus que diminuem para a direita aparecem como linhas cheias;
//  - margem e carimbo (programa, aluno, turma, data, escala, material, bruto);
//  - roscas na representação convencional (NBR 8404 / ISO 6410): crista em linha larga,
//    fundo do filete em linha estreita, limite da rosca em linha larga e, na vista lateral,
//    o fundo como arco estreito de 3/4 de volta.
// O PDF é a impressão do navegador (public/js/main.js). Ainda sem cotas.
//
// O perfil vem do modelo da peça: raio externo r e raio do furo ri a cada amostra em z
// (StockModel na placa ou a peça separada { z[], r[], ri[] } de stock.separate()).

const GONE = 0.02; // mesma espessura mínima de shared/stock-model.js
const JUMP = 0.3; // salto de raio entre duas amostras que vira face (degrau)
const TOL = 0.02; // tolerância da simplificação do contorno (mm)
const THREAD_MIN = 0.02; // profundidade mínima do filete para contar como rosca (mm)

// ---------------------------------------------------------------- contorno

/**
 * Perfil { z[], r[], ri[], rootO[], rootI[], threads[] } só no trecho com material, de um
 * StockModel ou de uma peça separada. Na rosca, r/ri são a crista (o diâmetro nominal, como
 * no desenho) e rootO/rootI o fundo do filete (NaN fora da rosca). threads: um registro por
 * hélice ({ kind, lead }) para as cotas.
 */
export function profileOf(src) {
  if (!src) return null;
  const n = src.z ? src.z.length : src.N;
  const zAt = src.z ? (i) => src.z[i] : (i) => src.zAt(i);
  const solid = (i) => src.r[i] - src.ri[i] >= GONE;
  // crista de cada amostra: o raio de antes da rosca (o modelo guarda só o fundo)
  const crestAt = (i, kind) => {
    let best = NaN;
    for (const t of src.threads || []) {
      if (t.kind !== kind) continue;
      const k = Math.round((zAt(i) - t.zLeft) / t.h);
      const b = k >= 0 && k < t.before.length ? t.before[k] : NaN;
      if (Number.isNaN(b)) continue;
      if (Number.isNaN(best) || (kind === 'ext' ? b > best : b < best)) best = b;
    }
    return best;
  };
  let a = 0;
  let b = n - 1;
  while (a < n && !solid(a)) a++;
  while (b > a && !solid(b)) b--;
  if (a >= n) return null;
  const z = [];
  const r = [];
  const ri = [];
  const rootO = [];
  const rootI = [];
  for (let i = a; i <= b; i++) {
    z.push(zAt(i));
    if (!solid(i)) {
      r.push(0);
      ri.push(0);
      rootO.push(NaN);
      rootI.push(NaN);
      continue;
    }
    const ro = src.r[i];
    const rin = Math.max(0, src.ri[i]);
    const co = crestAt(i, 'ext');
    const ci = crestAt(i, 'int');
    const thO = co - ro > THREAD_MIN;
    const thI = rin - ci > THREAD_MIN && ci < ro;
    r.push(thO ? co : ro);
    ri.push(thI ? Math.max(0, ci) : rin);
    rootO.push(thO ? ro : NaN);
    rootI.push(thI ? rin : NaN);
  }
  // as faces das pontas ficam entre a última amostra com material e a vizinha vazia
  // (como em shared/measure.js), arredondadas ao passo de 0,05 mm do modelo
  if (z.length > 1) {
    const h = (z[z.length - 1] - z[0]) / (z.length - 1);
    const snap = (v) => Math.round(v / 0.05) * 0.05 + 0;
    z[0] = snap(z[0] - h / 2);
    z[z.length - 1] = snap(z[z.length - 1] + h / 2);
  }
  const threads = (src.threads || []).map((t) => ({ kind: t.kind, lead: t.lead }));
  return { z, r, ri, rootO, rootI, threads };
}

// pontos (z, raio) de uma borda; saltos grandes viram face vertical no meio das amostras
function edgePoints(z, v) {
  const pts = [];
  for (let i = 0; i < z.length; i++) {
    if (i > 0 && Math.abs(v[i] - v[i - 1]) > JUMP) {
      const zm = (z[i - 1] + z[i]) / 2;
      pts.push([zm, v[i - 1]], [zm, v[i]]);
    } else pts.push([z[i], v[i]]);
  }
  return pts;
}

/** Douglas–Peucker: menos pontos, mesma forma (desvio máximo tol). */
export function simplify(pts, tol = TOL) {
  if (pts.length < 3) return pts.slice();
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [i0, i1] = stack.pop();
    const [ax, ay] = pts[i0];
    const [bx, by] = pts[i1];
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy);
    let best = -1;
    let dmax = tol;
    for (let k = i0 + 1; k < i1; k++) {
      const [px, py] = pts[k];
      const d = len > 1e-12 ? Math.abs(dx * (py - ay) - dy * (px - ax)) / len : Math.hypot(px - ax, py - ay);
      if (d > dmax) {
        dmax = d;
        best = k;
      }
    }
    if (best >= 0) {
      keep[best] = 1;
      stack.push([i0, best], [best, i1]);
    }
  }
  return pts.filter((_, k) => keep[k]);
}

const round3 = (v) => Math.round(v * 1000) / 1000 + 0; // + 0 evita -0

/**
 * Vértices que são arestas (mudança de direção nítida): viram linha na vista frontal e
 * círculo na vista lateral. Trechos de arco (muitos segmentos curtos com pouca mudança
 * de direção) não geram aresta: a superfície é concordante.
 */
function edgeVertices(pts) {
  const out = [];
  for (let k = 0; k < pts.length; k++) {
    if (k === 0 || k === pts.length - 1) {
      out.push(pts[k]);
      continue;
    }
    const [x0, y0] = pts[k - 1];
    const [x1, y1] = pts[k];
    const [x2, y2] = pts[k + 1];
    const l1 = Math.hypot(x1 - x0, y1 - y0);
    const l2 = Math.hypot(x2 - x1, y2 - y1);
    if (l1 < 1e-9 || l2 < 1e-9) continue;
    const cos = ((x1 - x0) * (x2 - x1) + (y1 - y0) * (y2 - y1)) / (l1 * l2);
    const ang = (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI;
    const smooth = l1 < 1.5 && l2 < 1.5 && ang < 40;
    if (ang > 12 && !smooth) out.push(pts[k]);
  }
  return out;
}

/**
 * Contorno técnico do perfil: bordas externa e interna simplificadas (z crescente),
 * arestas e medidas gerais. inner = null se a peça é maciça.
 */
export function partContour(profile, tol = TOL) {
  const { z, r, ri } = profile;
  const outer = simplify(edgePoints(z, r), tol).map(([a, b]) => [round3(a), round3(b)]);
  const hollow = ri.some((v) => v > 0.05);
  const inner = hollow ? simplify(edgePoints(z, ri), tol).map(([a, b]) => [round3(a), round3(b)]) : null;
  const z0 = outer[0][0];
  const z1 = outer[outer.length - 1][0];
  return {
    outer,
    inner,
    z0,
    z1,
    length: z1 - z0,
    rMax: Math.max(...outer.map((p) => p[1])),
    outerEdges: edgeVertices(outer),
    innerEdges: inner ? edgeVertices(inner).filter((p) => p[1] > 0.05) : [],
  };
}

/** Altura das linhas de aresta na vista: o maior raio dos vértices com o mesmo z. */
function edgeLines(edges) {
  const m = new Map();
  for (const [ez, er] of edges) {
    const key = Math.round(ez * 1000);
    if (!m.has(key) || m.get(key)[1] < er) m.set(key, [ez, er]);
  }
  return [...m.values()];
}

/**
 * Círculos da vista lateral direita (olhando a peça pelo lado de z maior, a face Z0).
 * Um círculo de raio ρ na posição z fica oculto (tracejado) se houver material
 * entre ele e quem olha (z' > z) cobrindo esse raio.
 */
function coveredFromRight(profile, ez, rho) {
  const { z, r, ri } = profile;
  for (let i = z.length - 1; i >= 0 && z[i] > ez + 1e-6; i--) {
    if (ri[i] < rho - 0.01 && r[i] > rho + 0.01) return true;
  }
  return false;
}

export function sideCircles(profile, contour, minGap = 0.01) {
  const hidden = (ez, rho) => coveredFromRight(profile, ez, rho);
  const circles = new Map();
  for (const [ez, er] of [...contour.outerEdges, ...contour.innerEdges]) {
    if (er < 0.05) continue;
    const key = Math.round(er * 100);
    const h = hidden(ez, er);
    const prev = circles.get(key);
    if (!prev || (prev.hidden && !h)) circles.set(key, { r: er, hidden: h });
  }
  // círculos quase iguais (no papel) viram um só; o visível prevalece
  const out = [];
  for (const ci of [...circles.values()].sort((a, b) => b.r - a.r)) {
    const prev = out.at(-1);
    if (prev && prev.r - ci.r < minGap) prev.hidden &&= ci.hidden;
    else out.push({ ...ci });
  }
  return out;
}

/**
 * Roscas do perfil, para a representação convencional: um item por trecho contínuo de
 * filete ({ kind, z0, z1, root: [[z, raio]…] (fundo, simplificado), crest (raio da crista
 * no trecho de filete completo), limits: [z…] (fim do filete completo que não é a ponta
 * da peça) }).
 */
export function threadFeatures(profile) {
  const { z, r, ri } = profile;
  const out = [];
  for (const kind of ['ext', 'int']) {
    const root = kind === 'ext' ? profile.rootO : profile.rootI;
    const crest = kind === 'ext' ? r : ri;
    if (!root || root.every((v) => Number.isNaN(v))) continue;
    let i = 0;
    while (i < z.length) {
      if (Number.isNaN(root[i])) {
        i++;
        continue;
      }
      const a = i;
      while (i < z.length && !Number.isNaN(root[i])) i++;
      const b = i - 1;
      // sobra da saída da ferramenta (bem menor que um passo) não é rosca
      const lead = profile.threads.find((t) => t.kind === kind)?.lead || 1;
      if (z[b] - z[a] < Math.min(1, lead)) continue;
      const depth = (k) => Math.abs(crest[k] - root[k]);
      let dMax = 0;
      for (let k = a; k <= b; k++) dMax = Math.max(dMax, depth(k));
      // filete completo: profundidade perto da máxima (fora das saídas e chanfros)
      let fa = a;
      let fb = b;
      while (fa < fb && depth(fa) < 0.8 * dMax) fa++;
      while (fb > fa && depth(fb) < 0.8 * dMax) fb--;
      const pts = [];
      for (let k = a; k <= b; k++) pts.push([z[k], root[k]]);
      // limite: fim do filete completo, salvo quando a rosca corre até a ponta da peça
      // (só chanfro entre ela e a face)
      const free = (from, dir) => {
        let k = from;
        const reach = Math.max(3, 2 * lead);
        while (k >= 0 && k < z.length && Math.abs(z[k] - z[from]) <= reach) {
          if (r[k] - ri[k] < GONE) return true;
          k += dir;
        }
        return k < 0 || k >= z.length;
      };
      const limits = [];
      if (!free(fa, -1)) limits.push(z[fa]);
      if (!free(fb, 1)) limits.push(z[fb]);
      const full = Array.from({ length: fb - fa + 1 }, (_, k) => fa + k);
      const ext = kind === 'ext';
      out.push({
        kind,
        z0: z[a],
        z1: z[b],
        root: simplify(pts, TOL).map(([p, q]) => [round3(p), round3(q)]),
        // raios no filete completo: externa = crista maior e fundo menor; interna, o contrário
        crestR: round3(ext ? Math.max(...full.map((k) => crest[k])) : Math.min(...full.map((k) => crest[k]))),
        rootR: round3(ext ? Math.min(...full.map((k) => root[k])) : Math.max(...full.map((k) => root[k]))),
        limits,
      });
    }
  }
  return out;
}

// ---------------------------------------------------------------- folha

export const SHEET = { w: 297, h: 210 }; // A4 deitada (mm)
const FRAME = { x0: 25, y0: 10, x1: 287, y1: 200 }; // margem: 25 mm à esquerda (arquivo)
const TB = { w: 130, h: 34 }; // carimbo
const SCALES = [10, 5, 2, 1, 0.5, 0.2, 0.1, 0.05]; // escalas normalizadas (NBR 8196)
const GAP = 22; // entre a vista frontal e a lateral (papel)
const PAD = 16; // folga em volta das vistas (lugar das cotas)

export const scaleLabel = (s) => (s >= 1 ? `${s}:1` : `1:${Math.round(1 / s)}`);

/** Maior escala normalizada em que as duas vistas cabem na área livre. */
export function chooseScale(length, diameter, area) {
  for (const s of SCALES) {
    if (length * s + diameter * s + GAP + 2 * PAD <= area.w && diameter * s + 2 * PAD <= area.h) return s;
  }
  return SCALES[SCALES.length - 1];
}

const esc = (v) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const f2 = (v) => (Math.round(v * 100) / 100).toFixed(2).replace(/\.?0+$/, '');
const pathOf = (pts) => pts.map(([x, y], k) => `${k ? 'L' : 'M'}${f2(x)} ${f2(y)}`).join(' ');

// estilos das linhas (NBR 8403): larga 0,5; estreita 0,25
const STYLE = `
  .thick { stroke: #000; stroke-width: 0.5; fill: none; stroke-linejoin: round; stroke-linecap: round; }
  .thin { stroke: #000; stroke-width: 0.25; fill: none; }
  .hidden { stroke: #000; stroke-width: 0.35; fill: none; stroke-dasharray: 2 1; }
  .center { stroke: #000; stroke-width: 0.25; fill: none; stroke-dasharray: 8 1.5 1 1.5; }
  .hatch { fill: url(#hatch); stroke: none; }
  text { font-family: 'DejaVu Sans', Arial, Helvetica, sans-serif; fill: #000; }
  .lbl { font-size: 2.2px; }
  .val { font-size: 3.2px; }
  .title { font-size: 5px; font-weight: bold; }
  .note { font-size: 2.2px; }`;

/** Símbolo do 1º diedro: círculos à esquerda, tronco de cone à direita com a base maior junto deles. */
function firstAngleSymbol(x, y) {
  const cy = y;
  const R = 2.2;
  const r = 1.2;
  const cx = x + 3.5;
  const tx = x + 9;
  return [
    `<circle class="thin" cx="${f2(cx)}" cy="${f2(cy)}" r="${R}"/>`,
    `<circle class="thin" cx="${f2(cx)}" cy="${f2(cy)}" r="${r}"/>`,
    `<path class="thin" d="M${f2(tx)} ${f2(cy - R)} L${f2(tx + 7)} ${f2(cy - r)} L${f2(tx + 7)} ${f2(cy + r)} L${f2(tx)} ${f2(cy + R)} Z"/>`,
    `<path class="center" d="M${f2(cx - R - 1.5)} ${f2(cy)} L${f2(tx + 8.5)} ${f2(cy)}"/>`,
  ].join('');
}

/**
 * SVG da folha. part: StockModel ou peça separada; meta: { program, student, turma,
 * date, material, stock (texto do bruto) }; tr(key): textos traduzidos.
 * Retorna { svg, scale } ou null se não há material.
 */
export function drawingSheet(part, meta, tr) {
  const profile = profileOf(part);
  if (!profile) return null;
  const c = partContour(profile);
  const area = { x0: FRAME.x0, y0: FRAME.y0, w: FRAME.x1 - FRAME.x0, h: FRAME.y1 - TB.h - FRAME.y0 };
  const D = 2 * c.rMax;
  const s = chooseScale(c.length, D, area);
  const circles = sideCircles(profile, c, 0.3 / s); // menos de 0,3 mm no papel: um círculo só

  // posição das vistas (centradas na área livre): lateral à esquerda, frontal à direita
  const groupW = (c.length + D) * s + GAP;
  const sideCx = area.x0 + (area.w - groupW) / 2 + c.rMax * s;
  const fx0 = sideCx + c.rMax * s + GAP; // face esquerda da peça na vista frontal
  const cy = area.y0 + area.h / 2; // linha de centro
  const X = (z) => fx0 + (z - c.z0) * s;
  const Yu = (rad) => cy - rad * s; // metade de cima
  const Yd = (rad) => cy + rad * s; // metade de baixo

  const out = [];
  const add = (str) => out.push(str);

  // ---- vista frontal
  const top = c.outer.map(([z, rad]) => [X(z), Yu(rad)]);
  const ext = 2; // a linha de centro passa um pouco das faces
  add(`<path class="center" d="M${f2(X(c.z0) - ext - 1)} ${f2(cy)} L${f2(X(c.z1) + ext + 1)} ${f2(cy)}"/>`);
  if (c.inner) {
    // metade de baixo em corte: região entre a borda externa e o furo, hachurada
    const bottomOuter = c.outer.map(([z, rad]) => [X(z), Yd(rad)]);
    const bottomInner = c.inner.map(([z, rad]) => [X(z), Yd(rad)]).reverse();
    const region = `${pathOf([...bottomOuter, ...bottomInner])} Z`;
    add(`<path class="hatch" d="${region}"/>`);
    add(`<path class="thick" d="${region}"/>`);
    // arestas do furo vistas atrás do plano de corte
    for (const [ez, er] of edgeLines(c.innerEdges)) add(`<path class="thick" d="M${f2(X(ez))} ${f2(cy)} L${f2(X(ez))} ${f2(Yd(er))}"/>`);
  } else {
    // peça maciça: vista completa (a metade de baixo espelha a de cima)
    add(`<path class="thick" d="${pathOf(c.outer.map(([z, rad]) => [X(z), Yd(rad)]))}"/>`);
  }
  add(`<path class="thick" d="${pathOf(top)}"/>`);
  for (const [ez, er] of edgeLines(c.outerEdges)) {
    const yb = c.inner ? cy : Yd(er);
    add(`<path class="thick" d="M${f2(X(ez))} ${f2(Yu(er))} L${f2(X(ez))} ${f2(yb)}"/>`);
  }

  // ---- roscas (representação convencional)
  const threads = threadFeatures(profile);
  for (const th of threads) {
    if (th.kind === 'ext') {
      // fundo do filete: linha estreita nas duas metades (na metade cortada também)
      add(`<path class="thin" d="${pathOf(th.root.map(([z, rad]) => [X(z), Yu(rad)]))}"/>`);
      add(`<path class="thin" d="${pathOf(th.root.map(([z, rad]) => [X(z), Yd(rad)]))}"/>`);
      for (const lz of th.limits) {
        if (c.inner) {
          add(`<path class="thick" d="M${f2(X(lz))} ${f2(Yu(th.crestR))} L${f2(X(lz))} ${f2(cy)}"/>`);
          add(`<path class="thick" d="M${f2(X(lz))} ${f2(Yd(th.rootR))} L${f2(X(lz))} ${f2(Yd(th.crestR))}"/>`);
        } else add(`<path class="thick" d="M${f2(X(lz))} ${f2(Yu(th.crestR))} L${f2(X(lz))} ${f2(Yd(th.crestR))}"/>`);
      }
    } else {
      // rosca interna só aparece na metade cortada: a crista é a borda do furo (larga, já
      // desenhada) e o fundo (Ø maior) é a linha estreita dentro da hachura
      add(`<path class="thin" d="${pathOf(th.root.map(([z, rad]) => [X(z), Yd(rad)]))}"/>`);
      for (const lz of th.limits) add(`<path class="thick" d="M${f2(X(lz))} ${f2(Yd(th.crestR))} L${f2(X(lz))} ${f2(Yd(th.rootR))}"/>`);
    }
  }

  // ---- vista lateral direita (à esquerda da frontal, 1º diedro)
  const cr = c.rMax * s + ext + 1;
  add(`<path class="center" d="M${f2(sideCx - cr)} ${f2(cy)} L${f2(sideCx + cr)} ${f2(cy)}"/>`);
  add(`<path class="center" d="M${f2(sideCx)} ${f2(cy - cr)} L${f2(sideCx)} ${f2(cy + cr)}"/>`);
  for (const ci of circles) add(`<circle class="${ci.hidden ? 'hidden' : 'thick'}" cx="${f2(sideCx)}" cy="${f2(cy)}" r="${f2(ci.r * s)}"/>`);
  // fundo da rosca: arco estreito de 3/4 de volta (aberto no quadrante de cima à direita)
  for (const th of threads) {
    const R = th.rootR * s;
    const cls = coveredFromRight(profile, th.z1, th.rootR) ? 'hidden' : 'thin';
    add(`<path class="${cls}" d="M${f2(sideCx + R)} ${f2(cy)} A${f2(R)} ${f2(R)} 0 1 1 ${f2(sideCx)} ${f2(cy - R)}"/>`);
  }

  // ---- margem e carimbo
  const tx = FRAME.x1 - TB.w;
  const ty = FRAME.y1 - TB.h;
  const row = TB.h / 4;
  const cell = (x, y, w, label, value, cls = 'val') =>
    `<text class="lbl" x="${f2(x + 1)}" y="${f2(y + 2.6)}">${esc(label)}</text>` +
    `<text class="${cls}" x="${f2(x + 1)}" y="${f2(y + row - 1.4)}">${esc(value)}</text>` +
    `<path class="thin" d="M${f2(x + w)} ${f2(y)} L${f2(x + w)} ${f2(y + row)}"/>`;
  add(`<rect class="thick" x="${FRAME.x0}" y="${FRAME.y0}" width="${FRAME.x1 - FRAME.x0}" height="${FRAME.y1 - FRAME.y0}"/>`);
  add(`<rect class="thick" x="${tx}" y="${ty}" width="${TB.w}" height="${TB.h}"/>`);
  for (let k = 1; k < 4; k++) add(`<path class="thin" d="M${tx} ${f2(ty + k * row)} L${FRAME.x1} ${f2(ty + k * row)}"/>`);
  // linha 1: programa (título)
  add(cell(tx, ty, TB.w, tr('dw_program'), meta.program || tr('dw_untitled'), 'title'));
  // linha 2: aluno | turma
  add(cell(tx, ty + row, 85, tr('dw_student'), meta.student));
  add(cell(tx + 85, ty + row, 45, tr('dw_class'), meta.turma));
  // linha 3: material | bruto
  add(cell(tx, ty + 2 * row, 85, tr('dw_material'), meta.material));
  add(cell(tx + 85, ty + 2 * row, 45, tr('dw_stock'), meta.stock));
  // linha 4: data | escala | unidade | diedro
  add(cell(tx, ty + 3 * row, 30, tr('dw_date'), meta.date));
  add(cell(tx + 30, ty + 3 * row, 22, tr('dw_scale'), scaleLabel(s)));
  add(cell(tx + 52, ty + 3 * row, 18, tr('dw_unit'), 'mm'));
  add(`<text class="lbl" x="${f2(tx + 71)}" y="${f2(ty + 3 * row + 2.6)}">${esc(tr('dw_projection'))}</text>`);
  add(firstAngleSymbol(tx + 72, ty + 3 * row + 5.6));
  add(`<text class="lbl" x="${f2(tx + 96)}" y="${f2(ty + 3 * row + 2.6)}">${esc(tr('dw_sheet'))}</text>`);
  add(`<text class="val" x="${f2(tx + 96)}" y="${f2(ty + 4 * row - 1.4)}">A4</text>`);
  add(`<path class="thin" d="M${f2(tx + 95)} ${f2(ty + 3 * row)} L${f2(tx + 95)} ${f2(FRAME.y1)}"/>`);
  add(`<text class="note" x="${FRAME.x0 + 2}" y="${FRAME.y1 - 2}">${esc(tr('dw_note'))}</text>`);

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${SHEET.w}mm" height="${SHEET.h}mm" viewBox="0 0 ${SHEET.w} ${SHEET.h}">` +
    `<defs><style>${STYLE}</style>` +
    `<pattern id="hatch" patternUnits="userSpaceOnUse" width="2" height="2" patternTransform="rotate(45)">` +
    `<path d="M0 0 L0 2" stroke="#000" stroke-width="0.25"/></pattern></defs>` +
    `<rect width="${SHEET.w}" height="${SHEET.h}" fill="#fff"/>` +
    out.join('') +
    `</svg>`;
  return { svg, scale: s, contour: c, circles, threads };
}
