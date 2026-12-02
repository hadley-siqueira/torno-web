// Compensação do raio da ponta da ferramenta (G41/G42 e CYCLE95).
//
// O comando conhece o raio de ponta r e a posição do centro do arco em relação à ponta
// teórica P (ver roundTip em shared/tools.js). Para o arco da ponta tocar o contorno
// programado, o centro precisa andar num caminho paralelo ao contorno, a r dele, do lado
// da ferramenta; a ponta P anda nesse caminho menos o vetor centro−P.
//
// Pontos são [a, b] num plano qualquer ([z, raio] no interpretador, [u, v] nos ciclos).
// Lado: +1 = ferramenta à direita do sentido do movimento (G42), −1 = à esquerda (G41).
// Com X para cima e Z para a direita, torneamento externo em direção à placa é G42.

const EPS = 1e-9;

/**
 * Caminho paralelo a `pts`, a distância r do lado `side`, como lista de pontos com o
 * índice do vértice de origem de cada um ({ pts, tag }). Nos cantos para fora o centro
 * contorna o vértice num arco de raio r; nos cantos para dentro os dois paralelos se
 * cruzam (os laços que sobram são cortados em removeLoops). Onde o contorno é mais
 * apertado que o raio, a ponta não entra (sobra material), como na máquina.
 */
export function offsetPath(pts, r, side) {
  const P = pts; // vértices repetidos viram trechos de comprimento zero (mantêm o índice)
  const n = P.length;
  if (n < 2) return { pts: P.map((p) => p.slice()), tag: P.map((_, k) => k) };
  const dirs = [];
  for (let k = 0; k < n - 1; k++) {
    const dx = P[k + 1][0] - P[k][0];
    const dy = P[k + 1][1] - P[k][1];
    const l = Math.hypot(dx, dy);
    dirs.push(l > EPS ? [dx / l, dy / l] : null);
  }
  // trechos de comprimento zero herdam a direção do vizinho
  for (let k = 0; k < dirs.length; k++) if (!dirs[k]) dirs[k] = dirs[k - 1] || dirs.slice(k).find(Boolean) || [1, 0];
  const nrm = dirs.map(([dx, dy]) => [side * dy, -side * dx]);
  const at = (p, nv) => [p[0] + r * nv[0], p[1] + r * nv[1]];

  const out = [];
  const tag = [];
  const put = (p, k) => {
    out.push(p);
    tag.push(k);
  };
  put(at(P[0], nrm[0]), 0);
  for (let k = 1; k < n - 1; k++) {
    const p = P[k];
    const a = nrm[k - 1];
    const b = nrm[k];
    const da = dirs[k - 1];
    const db = dirs[k];
    const cross = da[0] * db[1] - da[1] * db[0];
    const dot = da[0] * db[0] + da[1] * db[1];
    if (Math.abs(cross) < 1e-9 && dot > 0) {
      put(at(p, b), k);
    } else if (cross * side > 0 || (Math.abs(cross) < 1e-9 && dot < 0)) {
      // canto para fora (ou meia-volta): o centro contorna o vértice num arco de raio r
      const a0 = Math.atan2(a[1], a[0]);
      let sw = Math.atan2(b[1], b[0]) - a0;
      while (sw > Math.PI) sw -= 2 * Math.PI;
      while (sw < -Math.PI) sw += 2 * Math.PI;
      if (Math.abs(cross) < 1e-9) sw = side > 0 ? Math.PI : -Math.PI; // meia-volta: pelo lado de fora
      const steps = Math.max(1, Math.ceil(Math.abs(sw) / (Math.PI / 18)));
      for (let q = 0; q <= steps; q++) {
        const ang = a0 + (sw * q) / steps;
        put([p[0] + r * Math.cos(ang), p[1] + r * Math.sin(ang)], k);
      }
    } else {
      // canto para dentro: fim do paralelo de chegada e início do de saída (o laço entre
      // eles é cortado depois)
      put(at(p, a), k);
      put(at(p, b), k);
    }
  }
  put(at(P[n - 1], nrm[n - 2]), n - 1);
  return removeLoops({ pts: out, tag });
}

// interseção dos trechos p1–p2 e q1–q2 (parâmetros t, u em [0, 1]) ou null
function segX(p1, p2, q1, q2) {
  const rx = p2[0] - p1[0];
  const ry = p2[1] - p1[1];
  const sx = q2[0] - q1[0];
  const sy = q2[1] - q1[1];
  const den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-14) return null;
  const qx = q1[0] - p1[0];
  const qy = q1[1] - p1[1];
  const t = (qx * sy - qy * sx) / den;
  const u = (qx * ry - qy * rx) / den;
  if (t < -1e-12 || t > 1 + 1e-12 || u < -1e-12 || u > 1 + 1e-12) return null;
  return [p1[0] + t * rx, p1[1] + t * ry];
}

/**
 * Corta os laços do caminho paralelo: quando o trecho i cruza um trecho j mais adiante,
 * tudo entre eles some e fica o ponto de cruzamento. Procura só numa janela de
 * comprimento ~ alguns raios (os laços dos cantos para dentro são curtos).
 */
function removeLoops({ pts, tag }, window = 600) {
  const P = pts.slice();
  const T = tag.slice();
  for (let i = 0; i < P.length - 3; i++) {
    let hit = -1;
    let X = null;
    const jMax = Math.min(P.length - 2, i + window);
    for (let j = jMax; j >= i + 2; j--) {
      const x = segX(P[i], P[i + 1], P[j], P[j + 1]);
      if (x) {
        hit = j;
        X = x;
        break;
      }
    }
    if (hit < 0) continue;
    P.splice(i + 1, hit - i, X);
    T.splice(i + 1, hit - i, T[hit]);
  }
  return { pts: P, tag: T };
}

/** Caminho da ponta P para o arco de raio nose.r tocar o contorno `pts` (lado `side`). */
export function compensatedPath(pts, nose, side) {
  const c = nose.c;
  return offsetPath(pts, nose.r, side).pts.map(([a, b]) => [a - c[0], b - c[1]]);
}

/** Lado da ferramenta (+1 direita, −1 esquerda) para que ela fique do lado `free` (vetor). */
export function sideToward(pts, free) {
  let acc = 0;
  for (let k = 1; k < pts.length; k++) {
    const dx = pts[k][0] - pts[k - 1][0];
    const dy = pts[k][1] - pts[k - 1][1];
    acc += dy * free[0] - dx * free[1]; // normal à direita (dy, −dx) · free, pesado pelo comprimento
  }
  return acc >= 0 ? 1 : -1;
}
