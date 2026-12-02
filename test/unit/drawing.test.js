// Desenho técnico da peça pronta (shared/drawing.js): contorno, vista lateral e folha A4.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { simplify, profileOf, partContour, sideCircles, threadFeatures, chooseScale, scaleLabel, drawingSheet } from '../../shared/drawing.js';
import { t } from '../../shared/i18n.js';
import { runProgram, readProgram } from '../helpers/run.js';

const tr = (k) => t('pt', k);
const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg}: esperado ${b}, obtido ${a}`);
const META = { program: 'teste', student: 'Aluno', turma: 'T1', date: '01/12/2026', material: 'Aço', stock: 'Ø50 × 80' };

test('simplificação: reta vira dois pontos, canto fica', () => {
  const line = Array.from({ length: 50 }, (_, i) => [i * 0.05, 10]);
  assert.deepEqual(simplify(line), [line[0], line[49]]);
  const corner = [...line, ...Array.from({ length: 20 }, (_, i) => [2.45 + (i + 1) * 0.05, 10 + (i + 1) * 0.05])];
  const s = simplify(corner);
  assert.equal(s.length, 3);
  assert.deepEqual(s[1], [2.45, 10]);
});

test('bucha: meio corte com furo e rebaixo, vista lateral com os círculos', () => {
  const { parts } = runProgram(readProgram('05_bucha.mpf'));
  const prof = profileOf(parts[0]);
  const c = partContour(prof);
  near(c.length, 40, 0.15, 'comprimento');
  near(c.rMax, 23, 0.01, 'raio externo');
  assert.ok(c.inner, 'peça oca tem borda interna');
  const innerR = c.inner.map((p) => p[1]);
  assert.ok(innerR.some((r) => Math.abs(r - 12) < 0.05), `furo Ø24: ${innerR}`);
  assert.ok(innerR.some((r) => Math.abs(r - 15) < 0.05), `rebaixo Ø30: ${innerR}`);
  // olhando pela face usinada (direita): o furo e o rebaixo aparecem (linhas cheias)
  const circles = sideCircles(prof, c);
  for (const d of [46, 30, 24]) {
    const ci = circles.find((x) => Math.abs(2 * x.r - d) < 0.1);
    assert.ok(ci, `círculo Ø${d}`);
    assert.equal(ci.hidden, false, `Ø${d} visível`);
  }
  const sheet = drawingSheet(parts[0], META, tr);
  assert.equal(sheet.scale, 2);
  assert.match(sheet.svg, /class="hatch"/);
  assert.match(sheet.svg, />2:1</);
});

test('eixo maciço: vista completa sem hachura; degrau escondido atrás de um maior fica tracejado', () => {
  const { parts, sim } = runProgram(readProgram('02_eixo_sinumerik.mpf'));
  const part = parts.at(-1) || sim.stock;
  const prof = profileOf(part);
  const c = partContour(prof);
  assert.equal(c.inner, null);
  const sheet = drawingSheet(part, META, tr);
  assert.doesNotMatch(sheet.svg, /class="hatch"/);
  // canal: o fundo fica atrás do degrau à direita dele, olhando pela face Z0
  assert.ok(sheet.circles.some((x) => x.hidden), 'algum círculo oculto');
  assert.ok(!sheet.circles[0].hidden, 'o maior diâmetro é visível');
});

test('peça na placa (sem corte) também é desenhada', () => {
  const { sim, parts } = runProgram(readProgram('01_basico.mpf'));
  assert.equal(parts.length, 0);
  const sheet = drawingSheet(sim.stock, META, tr);
  assert.ok(sheet);
  near(sheet.contour.rMax, 25, 0.01, 'bruto Ø50');
});

test('escala normalizada que cabe na folha', () => {
  const area = { w: 262, h: 124 };
  assert.equal(chooseScale(40, 46, area), 2);
  assert.equal(chooseScale(80, 50, area), 1);
  assert.equal(chooseScale(150, 80, area), 0.5);
  assert.equal(chooseScale(10, 8, area), 10);
  assert.equal(scaleLabel(2), '2:1');
  assert.equal(scaleLabel(0.2), '1:5');
});

test('carimbo: textos escapados e sem material não há desenho', () => {
  const { parts } = runProgram(readProgram('05_bucha.mpf'));
  const sheet = drawingSheet(parts[0], { ...META, program: '<b>&"x"' }, tr);
  assert.match(sheet.svg, /&lt;b&gt;&amp;&quot;x&quot;/);
  assert.doesNotMatch(sheet.svg, /<b>/);
  assert.equal(drawingSheet({ r: [0, 0], ri: [0, 0], N: 2, zAt: (i) => i }, META, tr), null);
});

test('rosca externa: crista no Ø nominal, fundo em linha estreita, limite e arco de 3/4 na lateral', () => {
  const { parts } = runProgram(readProgram('08_ciclos_sinumerik.mpf'));
  const prof = profileOf(parts[0]);
  const c = partContour(prof);
  // o contorno mostra a crista (M20), não o núcleo que o modelo guarda
  const k = c.outer.findIndex(([z]) => z > -6) - 1;
  assert.ok(Math.abs(c.outer[k][1] - 10) < 0.01 && Math.abs(c.outer[k + 1][1] - 10) < 0.01, 'crista Ø20 no contorno');
  const [th, ...rest] = threadFeatures(prof);
  assert.equal(rest.length, 0);
  assert.equal(th.kind, 'ext');
  near(th.crestR, 10, 0.01, 'crista');
  near(th.rootR, 9.08, 0.02, 'fundo (núcleo M20x1,5)');
  // limite do lado do canal; do lado da face (só chanfro) não há limite
  assert.equal(th.limits.length, 1);
  assert.ok(th.limits[0] < -9 && th.limits[0] > -12, `limite em ${th.limits[0]}`);
  const sheet = drawingSheet(parts[0], META, tr);
  assert.equal(sheet.threads.length, 1);
  assert.match(sheet.svg, /class="thin" d="M[\d.]+ [\d.]+ A[\d.]+ [\d.]+ 0 1 1 /, 'arco de 3/4 do fundo');
});

test('rosca interna: fundo (Ø maior) em linha estreita dentro da hachura; sobra da saída não vira rosca', () => {
  const { parts } = runProgram(readProgram('09_bucha_ciclos.mpf'));
  const prof = profileOf(parts[0]);
  const ths = threadFeatures(prof);
  assert.equal(ths.length, 1, JSON.stringify(ths.map((t) => [t.z0, t.z1])));
  const [th] = ths;
  assert.equal(th.kind, 'int');
  near(th.rootR, 15, 0.01, 'fundo = Ø30 nominal');
  assert.ok(th.crestR < 14.4 && th.crestR > 14, `crista (furo da rosca) ${th.crestR}`);
  // o contorno interno é a crista (a borda do furo), como na hachura do corte
  assert.ok(partContour(prof).inner.some(([z, r]) => z > -9 && Math.abs(r - th.crestR) < 0.05), 'furo da rosca no contorno');
});

test('rosca de duas entradas: um só trecho de rosca no desenho', () => {
  const { parts } = runProgram(readProgram('12_rosca_duas_entradas.mpf'));
  const ths = threadFeatures(profileOf(parts[0]));
  assert.equal(ths.length, 1);
  near(ths[0].crestR, 12, 0.01, 'crista M24');
});
