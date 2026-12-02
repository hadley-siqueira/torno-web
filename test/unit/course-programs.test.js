// Programas no estilo do curso: o cabeçalho com WORKPIECE do SinuTrain (vídeo de aluno) e
// os exercícios de passes manuais da apostila do professor (torre da apostila, bedame D1/D2).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseProgram, parseWorkpiece, stockFromProgram } from '../../shared/gcode.js';
import { buildTurret, TURRET_PRESETS, withEdge } from '../../shared/tools.js';
import { runProgram, partLength, partDiameterAt } from '../helpers/run.js';

const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg ?? ''} esperado ${b}, obtido ${a}`);
const APOSTILA = buildTurret(TURRET_PRESETS.apostila);
const codes = (r) => r.warnings.map((w) => w.code);

// Início do programa de um aluno gravado no SinuTrain (840D sl / Operate)
const ALUNO = `N10 WORKPIECE(,,,"CYLINDER",0,2,120,100,82.55)
N20 G18 G54 G71 G90 G96
N30 G0 X200 Z200
N40 T1 D1
N50 S200 M4
N60 X84.55 Z1
N70 G1 X-1 F0.02
N90 G0 Z2
N100 X84.55
N110 Z0
N120 G1 X-1 F0.2
N130 Z2
N140 G0 X80
N150 G1 Z-85
N160 X82
N170 G0 Z2
N900 G0 X200 Z200
N910 M2`;

test('WORKPIECE: cilindro, tubo, posições absolutas e inválidos', () => {
  assert.deepEqual(parseWorkpiece('N10 WORKPIECE(,,,"CYLINDER",0,2,120,100,82.55)'), {
    diameter: 82.55, length: 100, faceZ: 2, clamp: 20, total: 120,
  });
  assert.deepEqual(parseWorkpiece('WORKPIECE(,"",,"PIPE",0,1,90,60,50,20)'), {
    diameter: 50, length: 60, faceZ: 1, clamp: 30, total: 90, bore: 20,
  });
  // ZI e ZB negativos = posições em Z
  assert.deepEqual(parseWorkpiece('WORKPIECE(,"",,"CYLINDER",192,0,-100,-80,50)'), {
    diameter: 50, length: 80, faceZ: 0, clamp: 20, total: 100,
  });
  assert.equal(parseWorkpiece('WORKPIECE(,,,"BOX",0,0,10,10,10)'), null);
  assert.equal(parseWorkpiece('WORKPIECE(,,,"CYLINDER",0,2)'), null);
  // o WORKPIECE tem prioridade sobre o comentário "; Bruto:"
  assert.equal(stockFromProgram(`; Bruto: D50 x 80\n${ALUNO}`).diameter, 82.55);
  assert.equal(stockFromProgram('; Bruto: D50 x 80').source, 'header');
});

test('programa real do aluno roda: WORKPIECE define a peça e avança-se com aviso de F baixo', () => {
  const p = parseProgram(ALUNO, { turret: APOSTILA });
  assert.equal(p.alarm, null);
  assert.equal(p.workpiece.diameter, 82.55);
  // F0.02 no desbaste: aviso uma vez só (o bloco seguinte repete o F)
  assert.deepEqual(codes(p), ['W_FEED_LOW']);
  assert.deepEqual(p.warnings[0].params, { f: 0.02, min: 0.1, max: 0.6, t: 1, type: 'ext_rough_80' });
  const { result, stock } = runProgram(ALUNO, { turret: APOSTILA });
  assert.equal(result.status, 'end');
  near(stock.R0 * 2, 82.55, 1e-9, 'bruto do WORKPIECE');
  near(stock.length, 100, 1e-9, 'comprimento em balanço');
  assert.equal(stock.clamp, 20);
  near(stock.diameterAt(-50), 80, 1e-3, 'passe em X80');
  assert.equal(stock.hasMaterialAt(0.5), false, 'faceado em Z0');
});

test('ANG= com os dois eixos e FRC= ainda são ignorados com aviso (não somem calados)', () => {
  const p = parseProgram('G18 G90 G95\nT1 D1\nG97 S800 M4\nG0 X20 Z2\nG1 Z0 F0.2\nX15 CHR=1.0 FRC=0.1\nZ-20\nX18 Z-28.6 ANG=200\nM2');
  assert.deepEqual(codes(p), ['W_CONTOUR_IGNORED', 'W_CONTOUR_IGNORED']);
  assert.deepEqual(p.warnings.map((w) => w.params.k), ['FRC', 'ANG']);
});

// pontos (z, raio) dos movimentos de avanço, arredondados
const feedPts = (p) =>
  p.events.filter((e) => e.type === 'feed').flatMap((e) => e.pts.map(([z, r]) => [Number(z.toFixed(3)) + 0, Number(r.toFixed(3)) + 0]));
const has = (pts, z, r, msg) => assert.ok(pts.some(([a, b]) => Math.abs(a - z) < 1e-3 && Math.abs(b - r) < 1e-3), `${msg}: (${z}, ${r})`);
const HEAD = 'G18 G90 G95\nT1 D1\nG97 S800 M4\nG0 X20 Z2\nG1 Z0 F0.2\n';

test('CHR/CHF/RND entre duas retas G1 fora de ciclo: o canto é executado', () => {
  const p = parseProgram(HEAD + 'X15 CHR=1\nZ-20 RND=2\nX30 CHF=1.41421356\nZ-40\nM2');
  assert.deepEqual(codes(p), []);
  const pts = feedPts(p);
  has(pts, 0, 8.5, 'CHR=1: começa 1 mm antes do canto');
  has(pts, -1, 7.5, 'CHR=1: termina 1 mm depois');
  assert.ok(!pts.some(([z, r]) => z === 0 && r === 7.5), 'canto vivo não existe mais');
  has(pts, -18, 7.5, 'RND=2: tangente na reta Z');
  has(pts, -20, 9.5, 'RND=2: tangente na face');
  const mid = [-18 - Math.SQRT2, 9.5 - Math.SQRT2]; // meio do arco (centro em Z-18, raio 9,5)
  assert.ok(pts.some(([z, r]) => Math.hypot(z - mid[0], r - mid[1]) < 0.05), 'arco do RND');
  has(pts, -20, 14, 'CHF: hipotenusa 1,414 = 1 mm em cada reta');
  has(pts, -21, 15, 'CHF: fim do chanfro');
  // o chanfro pertence ao bloco que tem o CHR (linha 5), a reta seguinte começa depois dele
  const ev = p.events.filter((e) => e.type === 'feed');
  assert.deepEqual(ev.map((e) => e.line), [4, 5, 6, 7, 8]);
  assert.deepEqual(ev[2].pts[0].slice(0, 2).map((v) => Number(v.toFixed(3)) + 0), [-1, 7.5]);
});

test('RNDM= arredonda todos os cantos até RNDM=0', () => {
  const p = parseProgram(HEAD + 'RNDM=1\nX15\nZ-20\nX30 RNDM=0\nZ-40\nM2');
  assert.deepEqual(codes(p), []);
  const pts = feedPts(p);
  has(pts, -1, 7.5, 'canto da face com Ø15 arredondado');
  has(pts, -19, 7.5, 'canto do Ø15 com a face arredondado');
  has(pts, -20, 15, 'depois de RNDM=0 o canto é vivo');
});

test('canto sem reta G1 seguinte: aviso e canto vivo; canto grande demais: alarme', () => {
  const p = parseProgram(HEAD + 'X15 CHR=1\nG0 X40\nM2');
  assert.deepEqual(codes(p), ['W_CORNER_NO_NEXT']);
  assert.equal(p.warnings[0].line, 5);
  has(feedPts(p), 0, 7.5, 'reta até o canto');
  const a = parseProgram(HEAD + 'X15 CHR=1\nG2 Z-5 X25 CR=5\nM2');
  assert.deepEqual(codes(a), ['W_CORNER_ARC']);
  const g0 = parseProgram(HEAD + 'G0 X15 CHR=1\nG1 Z-5\nM2');
  assert.deepEqual(codes(g0), ['W_CORNER_G1']);
  const big = parseProgram(HEAD + 'X15 CHR=3\nZ-20\nM2');
  assert.equal(big.alarm.code, 'E_CORNER_TOO_BIG');
  assert.equal(big.alarm.line, 5);
  // sem avanço o alarme sai no próprio bloco, mesmo com a reta adiada
  const nof = parseProgram('G18 G90 G95\nT1 D1\nG97 S800 M4\nG0 X20 Z2\nG1 X15 CHR=1\nZ-20\nM2');
  assert.equal(nof.alarm.code, 'E_NO_FEED');
  assert.equal(nof.alarm.line, 4);
});

test('ANG= numa reta com um só eixo: o comando calcula o outro', () => {
  // chanfro de trás 1x45: de (Z-149, Ø80) até Ø78 a 225° termina em Z-150
  const p = parseProgram('G18 G90 G95\nT1 D1\nG97 S800 M4\nG0 X80 Z-149\nG1 X78 ANG=225 F0.1\nZ-160 ANG=180\nG0 X90\nZ-150 ANG=200\nM2');
  assert.deepEqual(codes(p), []);
  const ends = p.events.filter((e) => (e.type === 'feed' || e.type === 'rapid') && e.line >= 4).map((e) => e.pts.at(-1).slice(0, 2).map((v) => Number(v.toFixed(3))));
  assert.deepEqual(ends[0], [-150, 39], 'X78 ANG=225');
  assert.deepEqual(ends[1], [-160, 39], 'Z-160 ANG=180 (reta em Z)');
  assert.deepEqual(ends[3], [-150, 45 + 10 * Math.tan(Math.PI / 9)].map((v) => Number(v.toFixed(3))), 'Z com ANG: calcula o raio');
  assert.equal(parseProgram('G18 G90 G95\nT1 D1\nG97 S800 M4\nG0 X80 Z0\nG1 X70 ANG=180 F0.1\nM2').alarm.code, 'E_LINE_ANG');
});

test('avisos didáticos: avanço alto e broca fora do centro', () => {
  const p = parseProgram('G18 G90 G95\nT1 D1\nG97 S800 M4\nG0 X40 Z2\nG1 Z-10 F0.8\nM2');
  assert.deepEqual(codes(p), ['W_FEED_HIGH']);
  // avanço em mm/min (G94) não é comparado
  assert.deepEqual(codes(parseProgram('G18 G90 G94\nT1 D1\nG97 S800 M4\nG0 X40 Z2\nG1 Z-10 F100\nM2')), []);
  // broca (T15 no magazine padrão) em avanço fora de X0
  const d = parseProgram('G18 G90 G95\nT15 D1\nG97 S800 M3\nG0 X0 Z2\nG1 Z-10 F0.1\nG0 Z2\nG0 X80\nG1 Z-20\nM2');
  assert.deepEqual(codes(d), ['W_AXIAL_OFF_CENTER']);
  assert.equal(d.warnings[0].line, 7);
});

test('corretor D: D2 do bedame usa o canto direito; D inválido é alarme', () => {
  const t2 = APOSTILA[2];
  assert.equal(withEdge(t2, 1), t2);
  assert.deepEqual(withEdge(t2, 2).insert[0], [-3, 0]);
  assert.equal(withEdge(APOSTILA[1], 2), APOSTILA[1], 'ferramenta sem segundo corte ignora D2');
  assert.equal(parseProgram('T2 D12\nM2', { turret: APOSTILA }).alarm.code, 'E_D_INVALID');
});

// Exercício 1 da apostila: facear, passe em Ø48 até Z-130 e cortar com o bedame (T2)
const EX1 = (corte) => `; Bruto: D50.8 x 150 mm, face em Z1
N10 G54 G71 G90 G96
N20 G0 X200 Z200
N30 T1 D1
N40 S200 M4
N50 G0 X52 Z0
N60 G1 X0 F0.2
N70 G0 Z2
N80 X48
N90 G1 Z-130
N100 X52
N110 G0 X200 Z200
N120 ${corte}
N150 G1 X0 F0.05
N160 G0 X200 Z200
N170 M2`;

test('exercício 1 da apostila: corte com o bedame pelo canto esquerdo (D1) ou direito (D2)', () => {
  for (const corte of ['T2 D1\nN140 G0 X52 Z-133', 'T2 D2\nN140 G0 X52 Z-130']) {
    const { result, parts } = runProgram(EX1(corte), { turret: APOSTILA });
    assert.equal(result.status, 'end', corte);
    assert.equal(parts.length, 1, corte);
    // faceamento até X0 com raio de ponta 0,8: sobra um pininho de ~0,6 mm no centro da face
    // (como na máquina; os exemplos faceiam até X-1.6 = 2 × raio para não deixar)
    near(partLength(parts[0]), 130.6, 0.15, `${corte}: comprimento com o pino`);
    near(partDiameterAt(parts[0], 0.3).d, 0, 1.6, `${corte}: o pino é fino`);
    near(partDiameterAt(parts[0], -60).d, 48, 1e-3, `${corte}: Ø48`);
  }
  // com a torre padrão do TornoWeb (T2 = acabamento) o mesmo programa colide
  const { result } = runProgram(EX1('T2 D1\nN140 G0 X52 Z-133'));
  assert.equal(result.status, 'alarm');
});

test('G58 (zero na face esquerda) com o bruto no lugar do zero à direita: aviso uma vez', () => {
  const code = 'G18 G58 G71 G90 G96\nG0 X200 Z200\nT1 D1\nS200 M4\nG58\nG0 X42 Z52\nM2';
  const p = parseProgram(code, { stockFaceZ: 1 });
  assert.deepEqual(codes(p), ['W_G58_FACE']);
  assert.equal(p.warnings[0].params.face, 1);
  assert.deepEqual(codes(parseProgram(code, { stockFaceZ: 52 })), []);
  assert.deepEqual(codes(parseProgram(code)), [], 'sem saber o bruto, não avisa');
});
