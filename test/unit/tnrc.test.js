// Raio de ponta e compensação G41/G42 (shared/tnrc.js, shared/gcode.js e CYCLE95).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { offsetPath, compensatedPath, sideToward } from '../../shared/tnrc.js';
import { parseProgram } from '../../shared/gcode.js';
import { runProgram } from '../helpers/run.js';
import { buildTurret } from '../../shared/tools.js';

const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg}: esperado ${b}, obtido ${a}`);
const codes = (p) => p.warnings.map((w) => w.code);

test('caminho paralelo: arco no canto para fora, cruzamento no canto para dentro', () => {
  // degrau visto de cima (ferramenta à direita do sentido = acima): desce a face e segue em −Z
  const conv = offsetPath([[0, 0], [0, 10], [-10, 10]], 1, 1); // sobe a face e vira para −Z: canto para fora
  assert.deepEqual(conv.pts[0], [1, 0]);
  assert.deepEqual(conv.pts.at(-1).map((v) => +v.toFixed(9) + 0), [-10, 11]);
  assert.ok(conv.pts.length > 4, 'arco em volta do canto');
  for (const [a, b] of conv.pts.slice(1, -1)) near(Math.hypot(a, b - 10), 1, 1e-9, 'arco a r do canto');
  const conc = offsetPath([[0, 10], [-10, 10], [-10, 15]], 1, 1); // anda em −Z e sobe o ressalto: canto para dentro
  assert.equal(conc.pts.length, 3, 'o laço do canto é cortado');
  assert.deepEqual(conc.pts[1].map((v) => +v.toFixed(9) + 0), [-9, 11]);
  assert.equal(sideToward([[0, 10], [-10, 10]], [0, 1]), 1, 'acima de uma reta em −Z = à direita');
});

test('canto para dentro mais apertado que o raio: a ponta não entra (sem laço)', () => {
  // canal de 1 mm de largura com ponta de raio 1: o centro não desce no canal
  const p = compensatedPath([[0, 10], [-5, 10], [-5, 8], [-6, 8], [-6, 10], [-10, 10]], { r: 1, c: [1, 1] }, 1);
  const zs = p.map(([z]) => z);
  for (let k = 1; k < zs.length; k++) assert.ok(zs[k] <= zs[k - 1] + 1e-9, 'o caminho não volta para trás');
  assert.ok(Math.min(...p.map(([, r]) => r)) > 8 - 1e-9, 'não passa do fundo');
});

const HEAD = 'G18 G90 G95\nT1 D1\nG97 S800 M4\nG0 X52 Z2\nG1 X44 F0.2\nZ-40\nG0 X52 Z2\n';
const cone = (on, off) => `${HEAD}G0 ${on} X30 Z2\nG1 Z0\nX40 Z-20\nZ-30\nX48\n${off} G0 X55 Z5\nM30`;

test('G42: o cone sai na medida; sem compensação sai maior', () => {
  const ideal = (z) => 30 - z / 2; // Ø30 em Z0 até Ø40 em Z-20
  const sem = runProgram(cone('', '')).stock;
  const com = runProgram(cone('G42', 'G40')).stock;
  for (const z of [-2, -10, -18]) {
    near(com.diameterAt(z), ideal(z), 0.01, `com G42 em Z${z}`);
    assert.ok(sem.diameterAt(z) - ideal(z) > 0.3, `sem G42 em Z${z} fica maior (${sem.diameterAt(z)})`);
  }
  near(com.diameterAt(-25), 40, 1e-3, 'Ø40 continua exato');
  near(com.diameterAt(-35), 44, 1e-3, 'Ø44 do primeiro passe');
});

test('G42: aproximação até o ponto compensado e G40 volta ao ponto programado', () => {
  const p = parseProgram(cone('G42', 'G40'));
  assert.deepEqual(codes(p), []);
  const feeds = p.events.filter((e) => e.pts);
  const byLine = (l) => feeds.filter((e) => e.line === l);
  // linha 7 (G0 G42 X30 Z2): termina na ponta P com o arco tangente à reta Z2→Z0 (Ø30)
  const appr = byLine(7)[0].pts.at(-1);
  near(appr[1], 15, 1e-9, 'aproximação em Ø30');
  // linha 12 (G40 G0 X55 Z5): termina no ponto programado
  const back = byLine(12)[0].pts.at(-1);
  assert.deepEqual([back[0], back[1]], [5, 27.5]);
  // o cone sobe a partir do Ø30: canto para dentro, a ponta para no cruzamento dos dois
  // paralelos (um pouco antes de Z-0,8) e segue paralela ao cone
  const cone9 = byLine(9)[0].pts;
  near(cone9[0][1], 15, 1e-9, 'canto no Ø30');
  assert.ok(cone9[0][0] < 0 && cone9[0][0] > -0.8, `cruzamento entre Z0 e Z-0,8 (${cone9[0][0]})`);
  // e no fim do cone (canto para fora) contorna o canto num arco
  assert.ok(byLine(10)[0].pts.length > 3, 'arco em volta do canto do Ø40');
  const [za, ra] = cone9.at(-2);
  const [zb, rb] = cone9.at(-1);
  near((rb - ra) / (zb - za), -0.25, 1e-9, 'mesma inclinação do cone');
});

test('G42 num raio (G2) e G41 num chanfro interno: medidas exatas', () => {
  const arc = runProgram(
    `${HEAD}G0 G42 X30 Z2\nG1 Z-10\nG2 X40 Z-15 CR=5\nG1 X48\nG40 G0 X55 Z5\nM30`
  ).stock;
  // R5 côncavo (concordância) com centro em Z-10, raio 20: de Ø30 em Z-10 a Ø40 em Z-15
  for (const z of [-11, -12.5, -14]) near(arc.diameterAt(z), 2 * (20 - Math.sqrt(25 - (z + 10) ** 2)), 0.03, `R5 em Z${z}`);
  // furo Ø20 com chanfro 1x45 na entrada, barra de mandrilar (raio 0,4)
  const bore = runProgram(
    '; Bruto: D50 x 60 mm, face em Z0 tubo D16\nG18 G90 G95\nT7 D1\nG97 S800 M4\n' +
      'G0 G41 X24 Z2\nG1 X22 Z0 F0.1\nX20 Z-1\nZ-20\nG40 G1 X16\nG0 Z5\nM30',
    { turret: buildTurret({ 7: 'boring_bar' }) }
  );
  assert.equal(bore.result.status, 'end');
  near(bore.stock.boreAt(-10), 20, 1e-3, 'furo Ø20');
  near(bore.stock.boreAt(-0.5), 21, 0.02, 'meio do chanfro');
});

test('avisos: G41/G42 sem G40 antes de parar; ferramenta sem raio', () => {
  const p = parseProgram(`${HEAD}G0 G42 X30 Z2\nG1 Z-10\nX48\nT3 D1\nM30`);
  assert.deepEqual(codes(p), ['W_TNRC_NO_G40']);
  assert.equal(p.warnings[0].params.line, 11, 'a troca de ferramenta parou o contorno');
  assert.deepEqual(codes(parseProgram(`${HEAD}T5 D1\nG0 G42 X30 Z2\nG1 Z-10\nG40 G0 X55\nM30`)), ['W_TNRC_NO_RADIUS']);
});

test('CYCLE95 compensa sozinho: cone e raio exatos mesmo com ponta de raio 0,8', () => {
  const code = `; Bruto: D50 x 80 mm, face em Z1
G18 G90 G95
T1 D1
G96 S200 LIMS=2500 M4
G0 X54 Z3
CYCLE95("C1:C2", 2, , , , 0.25, 0.15, 0.1, 9, , , 1)
G0 X150 Z100
M30
C1:
G1 X20 Z0
X30 Z-10
Z-20
G3 X40 Z-25 CR=5
G1 Z-40
C2:
M30`;
  const { stock, result } = runProgram(code);
  assert.equal(result.status, 'end');
  near(stock.diameterAt(-5), 25, 0.02, 'cone');
  near(stock.diameterAt(-15), 30, 1e-3, 'Ø30');
  near(stock.diameterAt(-22.5), 2 * (15 + Math.sqrt(25 - 2.5 ** 2)), 0.05, 'R5 (centro em Z-25, raio 15)');
  near(stock.diameterAt(-30), 40, 1e-3, 'Ø40');
});
