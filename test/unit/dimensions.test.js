// Cotagem automática do desenho (shared/dimensions.js e shared/drawing.js): elementos
// reconhecidos na peça simulada e as cotas na folha, conferidos com os exemplos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nice, fmtDim, elementsOf, recognize, threadLabel, lsqCircle } from '../../shared/dimensions.js';
import { profileOf, partContour, threadFeatures, drawingSheet, lengthDims } from '../../shared/drawing.js';
import { t } from '../../shared/i18n.js';
import { runProgram, readProgram } from '../helpers/run.js';

const tr = (k) => t('pt', k);
const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg}: esperado ${b}, obtido ${a}`);

/** Peça pronta de um exemplo, com o contorno e os elementos reconhecidos. */
function example(name) {
  const { parts, sim } = runProgram(readProgram(name));
  const part = parts.at(-1) || sim.stock;
  const prof = profileOf(part);
  const rec = recognize(partContour(prof, 0.005), threadFeatures(prof), prof.threads);
  return { part, prof, rec };
}
const dimTexts = (svg) => [...svg.matchAll(/<text class="dim"[^>]*>([^<]*)</g)].map((m) => m[1]);
const chainOf = (rec) => lengthDims(rec.keys, rec.z0, rec.z1).filter((d) => d.level === 0).map((d) => nice(d.b - d.a));

test('arredondamento das cotas: décimo quando é ruído das amostras, metade longe do zero', () => {
  assert.equal(nice(29.95), 30);
  assert.equal(nice(-35.95), -36);
  assert.equal(nice(12.02), 12);
  assert.equal(nice(18.722), 18.7);
  assert.equal(nice(0.04), 0);
  assert.equal(fmtDim(1.5), '1,5');
  assert.equal(fmtDim(1.5, '.'), '1.5');
});

test('designação de rosca: grossa, fina e de várias entradas', () => {
  assert.equal(threadLabel(20, 2.5), 'M20');
  assert.equal(threadLabel(20, 1.5), 'M20×1,5');
  assert.equal(threadLabel(24, 4, 2), 'M24×Ph4P2');
  assert.equal(threadLabel(30, 1.5, 1, '.'), 'M30×1.5');
});

test('elementos de um contorno simples: cilindro, raio, face, cilindro e chanfro', () => {
  // Ø30 até Z-16, concordância R3 (centro em Z-16, raio 18) até a face em Z-13, Ø44, chanfro 1x45 na ponta
  const arc = Array.from({ length: 11 }, (_, k) => {
    const a = -Math.PI / 2 + ((Math.PI / 2) * k) / 10;
    return [-16 + 3 * Math.cos(a), 18 + 3 * Math.sin(a)];
  });
  const els = elementsOf([[-30, 15], ...arc, [-13, 22], [-1, 22], [0, 21]]);
  assert.deepEqual(els.map((e) => e.type), ['cyl', 'arc', 'face', 'cyl', 'chamfer']);
  near(els[1].R, 3, 0.01, 'R3');
  near(els[4].size, 1, 1e-9, 'chanfro 1');
  near(els[4].angle, 45, 1e-9, '45°');
  near(lsqCircle([[0, 1], [1, 0], [0, -1], [-1, 0]]).R, 1, 1e-9, 'círculo por mínimos quadrados');
});

test('eixo com ciclos (08): cadeia 15-5-10-15-3-12, R5, cone, chanfros e rosca M20×1,5', () => {
  const { part, rec } = example('08_ciclos_sinumerik.mpf');
  assert.deepEqual(chainOf(rec), [15, 5, 10, 15, 3, 12]);
  near(rec.z1 - rec.z0, 60, 1e-9, 'total');
  const texts = dimTexts(drawingSheet(part, { dims: 'chain' }, tr).svg);
  for (const x of ['Ø44', 'Ø30', 'Ø26', 'Ø17', 'M20×1,5', 'R5', '1×45°', '1,5×45°', '60']) assert.ok(texts.includes(x), `${x} em ${texts}`);
});

test('gabarito (13): raios R4/R2, cone de 25° e comprimentos do desenho', () => {
  const { part, rec } = example('13_eixo_conico_avaliacao.mpf');
  assert.deepEqual(chainOf(rec), [25, 30, 23.9, 16.1, 25, 30]);
  const texts = dimTexts(drawingSheet(part, { dims: 'chain' }, tr).svg);
  for (const x of ['Ø80', 'Ø60', 'Ø40', 'Ø55', 'Ø35', 'R4', 'R2', '25°', '150']) assert.ok(texts.includes(x), `${x} em ${texts}`);
  // em paralelo: todas a partir da face direita (Z0)
  const par = dimTexts(drawingSheet(part, { dims: 'parallel' }, tr).svg);
  for (const x of ['30', '55', '71,1', '95', '125', '150']) assert.ok(par.includes(x), `paralela ${x} em ${par}`);
});

test('gola (07): dois raios tangentes separados no fundo (R18,7 e R22,1); furo cego de 10', () => {
  const { rec } = example('07_eixo_perfilado.mpf');
  const arcs = rec.outer.filter((e) => e.type === 'arc').map((e) => nice(e.R)).sort((a, b) => a - b);
  assert.deepEqual(arcs, [18.7, 22.1]);
  assert.deepEqual(chainOf(rec), [17, 6, 16, 14, 2, 4, 16]);
  assert.deepEqual(rec.innerKeys.map((z) => nice(rec.z1 - z)), [10], 'profundidade do furo Ø16');
});

test('esfera (03, peça ainda na placa): R10 e 34-15-20-10', () => {
  const { rec } = example('03_bola_fanuc.nc');
  assert.deepEqual(chainOf(rec), [34, 15, 20, 10]);
  assert.ok(rec.outer.some((e) => e.type === 'arc' && Math.abs(e.R - 10) < 0.1), 'R10');
});

test('bucha com rosca interna (09): M30×1,5 no furo, Ø24 e profundidade 12', () => {
  const { part, rec } = example('09_bucha_ciclos.mpf');
  assert.deepEqual(rec.innerKeys.map((z) => nice(rec.z1 - z)), [12]);
  const texts = dimTexts(drawingSheet(part, { dims: 'chain' }, tr).svg);
  for (const x of ['M30×1,5', 'Ø24', 'Ø44', '40', '12']) assert.ok(texts.includes(x), `${x} em ${texts}`);
});

test('canal em V (11): os dois flancos são cones de 60°, não chanfros', () => {
  const { rec } = example('11_canais.mpf');
  const flanks = rec.outer.filter((e) => e.type === 'cone');
  assert.equal(flanks.length, 2);
  for (const f of flanks) near(f.angle, 60, 0.5, 'flanco');
});

test('sem cotas: a folha não tem texto de cota; espaço das cotas muda a escala só quando precisa', () => {
  const { part } = example('05_bucha.mpf');
  assert.equal(dimTexts(drawingSheet(part, { dims: 'none' }, tr).svg).length, 0);
  assert.equal(drawingSheet(part, { dims: 'chain' }, tr).scale, 2);
});
