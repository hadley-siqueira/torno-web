// Cada programa de exemplo roda até o fim sem alarme e a peça sai com as cotas do desenho.
// Se um exemplo for alterado, ajuste as cotas aqui junto.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { runProgram, readProgram, partDiameterAt, partLength, PROGRAMS_DIR } from '../helpers/run.js';

const TOL = 0.06; // resolução da simulação (~0,035 mm) + folga
const near = (a, b, msg, eps = TOL) => assert.ok(Math.abs(a - b) <= eps, `${msg}: esperado ${b}, obtido ${a.toFixed(3)}`);

const examples = readdirSync(PROGRAMS_DIR).filter((f) => /\.(mpf|nc)$/i.test(f)).sort();

for (const name of examples) {
  test(`${name}: roda até o fim sem alarme`, () => {
    const r = runProgram(readProgram(name));
    assert.equal(r.parsed.alarm, null, 'interpretador');
    assert.deepEqual(r.parsed.warnings, [], 'sem avisos');
    assert.deepEqual(r.alarms, [], 'sem colisão');
    assert.equal(r.result.status, 'end');
  });
}

// Cotas da peça pronta, conferidas no perfil simulado (diâmetros em mm)
const DIMENSIONS = {
  '01_basico.mpf': ({ stock }) => {
    assert.equal(stock.hasMaterialAt(0.5), false, 'faceado em Z0');
    near(stock.diameterAt(-10), 40, 'D40');
    // sem G42 o chanfro de 45° sai maior: o raio de ponta 0,8 desloca a reta de
    // 2 × 0,8 × (1 − tan 22,5°) ≈ 0,94 no diâmetro (o 02 em diante usa G42)
    near(stock.diameterAt(-21.5), 43 + 1.6 * (1 - Math.tan(Math.PI / 8)), 'cone de D40 a D46 sem compensação', 0.02);
    near(stock.diameterAt(-30), 44, 'D44');
    near(stock.diameterAt(-45), 50, 'bruto');
  },
  '02_eixo_sinumerik.mpf': ({ parts }) => {
    assert.equal(parts.length, 1, 'uma peça separada');
    const p = parts[0];
    near(partLength(p), 55, 'comprimento', 0.15);
    near(partDiameterAt(p, -10).d, 30, 'D30');
    near(partDiameterAt(p, -16.5).d, 26, 'canal D26');
    near(partDiameterAt(p, -0.5).d, 29, 'chanfro 1x45');
    near(partDiameterAt(p, -45).d, 44, 'D44');
  },
  '03_bola_fanuc.nc': ({ stock }) => {
    near(stock.diameterAt(-5), 2 * Math.sqrt(100 - 25), 'esfera R10 em Z-5', 0.1);
    near(stock.diameterAt(-20), 20, 'D20');
    near(stock.diameterAt(-40), 30, 'D30');
  },
  '04_pino_roscado.mpf': ({ parts }) => {
    const p = parts[0];
    near(partLength(p), 60, 'comprimento', 0.15);
    near(partDiameterAt(p, -12).d, 18.16, 'núcleo da rosca M20x1,5');
    near(partDiameterAt(p, -26.5).d, 17, 'canal de saída');
    near(partDiameterAt(p, -35).d, 28, 'D28');
    near(partDiameterAt(p, -45).d, 31, 'meio do cone D28/D34');
    near(partDiameterAt(p, -55).d, 34, 'D34');
  },
  '05_bucha.mpf': ({ parts }) => {
    const p = parts[0];
    near(partLength(p), 40, 'comprimento', 0.15);
    near(partDiameterAt(p, -20).d, 46, 'D46');
    near(partDiameterAt(p, -20).bore, 24, 'furo D24');
    near(partDiameterAt(p, -6).bore, 30, 'rebaixo D30');
    near(partDiameterAt(p, -39).bore, 24, 'furo passante');
  },
  '06_peca_completa.mpf': ({ parts, toolChanges }) => {
    assert.deepEqual([...new Set(toolChanges)].sort((a, b) => a - b), [3, 4, 5, 8, 14, 15, 16], 'usa todas as ferramentas da peça (T1 já começa montada)');
    const p = parts[0];
    near(partLength(p), 55, 'comprimento', 0.15);
    near(partDiameterAt(p, -10).d, 27.55, 'núcleo da rosca M30x2');
    near(partDiameterAt(p, -23).d, 26.5, 'canal de saída');
    near(partDiameterAt(p, -30).d, 40, 'D40');
    near(partDiameterAt(p, -40).d, 43, 'meio do cone D40/D46');
    near(partDiameterAt(p, -50).d, 46, 'D46');
    near(partDiameterAt(p, -10).bore, 20, 'rosca interna M20x1,5 (maior)');
    near(partDiameterAt(p, -20).bore, 18.4, 'furo da rosca após o fim do filete');
    near(partDiameterAt(p, -25).bore, 16, 'furo da broca');
    assert.equal(partDiameterAt(p, -50).bore, 0, 'maciço no fim');
  },
  '07_eixo_perfilado.mpf': ({ parts }) => {
    const p = parts[0];
    near(partLength(p), 75, 'comprimento', 0.15);
    near(partDiameterAt(p, -8).d, 28.16, 'núcleo da rosca M30x1,5', 0.08);
    near(partDiameterAt(p, -18).d, 27, 'canal de saída');
    near(partDiameterAt(p, -21).d, 36, 'colar D36');
    near(partDiameterAt(p, -36).d, 26, 'fundo da gola D26');
    // trechos inclinados da gola: com a varredura exata da ponta o erro é de milésimos
    const cove1 = 2 * (35.1 - Math.sqrt(22.1 ** 2 - 7 ** 2));
    near(partDiameterAt(p, -29).d, cove1, 'gola R22,1 em Z-29', 0.02);
    const cove2 = 2 * (31.722 - Math.sqrt(18.722 ** 2 - 8 ** 2));
    near(partDiameterAt(p, -44).d, cove2, 'gola R18,722 em Z-44', 0.02);
    near(partDiameterAt(p, -55).d, 47, 'meio do cone D44/D50');
    near(partDiameterAt(p, -65).d, 56, 'corpo D56');
    near(partDiameterAt(p, -5).bore, 16, 'furo D16');
    near(partDiameterAt(p, -0.5).bore, 17, 'chanfro do furo');
    assert.equal(partDiameterAt(p, -20).bore, 0, 'furo não passa de Z-15');
  },
  '08_ciclos_sinumerik.mpf': ({ parts, stock }) => {
    const p = parts[0];
    near(partLength(p), 60, 'comprimento', 0.15);
    near(partDiameterAt(p, -0.2).d, 17.4, 'chanfro de entrada da rosca');
    near(partDiameterAt(p, -6).d, 18.16, 'núcleo da rosca M20x1,5 (CYCLE97)');
    near(partDiameterAt(p, -13.5).d, 17, 'canal 3 x D17 (CYCLE93)');
    near(partDiameterAt(p, -22.5).d, 28, 'meio do cone D26/D30 (CYCLE95)');
    near(partDiameterAt(p, -35).d, 30, 'D30');
    near(partDiameterAt(p, -42).d, 38, 'raio R5 em Z-42 (G3 CR=5 no contorno)');
    near(partDiameterAt(p, -45.5).d, 43, 'chanfro CHR=1');
    near(partDiameterAt(p, -55).d, 44, 'D44');
    assert.equal(p.threads.length, 1, 'a peça leva a rosca (hélice na malha 3D)');
    assert.equal(stock.threads.length, 1);
  },
  '09_bucha_ciclos.mpf': ({ parts }) => {
    const p = parts[0];
    near(partLength(p), 40, 'comprimento', 0.15);
    near(partDiameterAt(p, -0.5).d, 43, 'chanfro externo');
    near(partDiameterAt(p, -20).d, 44, 'D44 (CYCLE95 externo)');
    near(partDiameterAt(p, -5).bore, 30, 'rosca interna M30x1,5: Ø maior (CYCLE97 VARI 2)');
    near(partDiameterAt(p, -11.5).bore, 28.38, 'furo da rosca depois da saída');
    near(partDiameterAt(p, -25).bore, 24, 'furo D24 (CYCLE95 interno)');
    assert.equal(p.threads.length, 1);
    assert.equal(p.threads[0].kind, 'int');
  },
  '10_flange_faceamento.mpf': ({ parts }) => {
    const p = parts[0];
    near(partLength(p), 30, 'comprimento', 0.15);
    near(partDiameterAt(p, -0.5).d, 39, 'chanfro do cubo');
    near(partDiameterAt(p, -5).d, 40, 'cubo D40 (CYCLE95 de faceamento)');
    near(partDiameterAt(p, -11).d, 42, 'chanfro na base do cubo');
    near(partDiameterAt(p, -14).d, 80, 'flange D80 a partir de Z-12');
    near(partDiameterAt(p, -20).d, 76, 'canal 4 x 2 (CYCLE93)');
    near(partDiameterAt(p, -28).d, 80, 'flange depois do canal');
  },
  '11_canais.mpf': ({ parts }) => {
    const p = parts[0];
    near(partLength(p), 55, 'comprimento', 0.15);
    near(partDiameterAt(p, -5).d, 38, 'D38');
    near(partDiameterAt(p, -12).d, 33, 'canal de anel: fundo D33');
    near(partDiameterAt(p, -10.1).d, 2 * (16.5 + 0.4 - Math.sqrt(0.16 - 0.09)), 'raio 0,4 no fundo', 0.1);
    near(partDiameterAt(p, -9.95).d, 37.5, 'chanfro CHR 0,3 na borda', 0.1);
    near(partDiameterAt(p, -28).d, 32, 'canal em V: fundo D32');
    near(partDiameterAt(p, -26).d, 2 * (19 - 1 / Math.tan(Math.PI / 6)), 'flanco de 30°', 0.12);
    near(partDiameterAt(p, -43).d, 34, 'canal largo D34');
    near(partDiameterAt(p, -50).d, 38, 'D38 depois do canal largo');
  },
  '12_rosca_duas_entradas.mpf': ({ parts }) => {
    const p = parts[0];
    near(partLength(p), 60, 'comprimento', 0.15);
    near(partDiameterAt(p, -10).d, 24 - 2 * 1.23, 'núcleo da rosca M24x2');
    near(partDiameterAt(p, -24).d, 20, 'rebaixo D20 (CYCLE95 com rebaixo, T3)');
    near(partDiameterAt(p, -28.5).d, 25, 'cone do rebaixo');
    near(partDiameterAt(p, -38).d, 30, 'D30');
    near(partDiameterAt(p, -44).d, 2 * (18 - Math.sqrt(5)), 'raio R3 (RND=3)');
    near(partDiameterAt(p, -52).d, 36, 'D36');
    assert.equal(p.threads.length, 2, 'duas entradas = duas hélices');
    // a 2ª entrada guarda a crista de antes da 1ª (senão a rosca some na imagem)
    assert.ok(p.threads.every((t) => t.before[Math.round((-10 - t.zLeft) / t.h)] > 11.9), 'crista Ø24 nas duas hélices');
  },
  '14_zero_face_esquerda.mpf': ({ parts, stock, parsed }) => {
    // zero na face esquerda (G58): bruto pelo WORKPIECE com ZA = 52, a peça fica de Z0 a Z50
    assert.equal(stock.faceZ, 52);
    assert.deepEqual(parsed.warnings, []);
    assert.equal(parts.length, 1);
    const p = parts[0];
    near(partLength(p), 50, 'comprimento', 0.15);
    near(partDiameterAt(p, 1).d, 36, 'D36 junto do corte em Z0');
    near(partDiameterAt(p, 30).d, 28, 'D28');
    near(partDiameterAt(p, 45).d, 20, 'D20 na ponta');
    near(partDiameterAt(p, 49.8).d, 18.4, 'chanfro 1x45 da face direita', 0.15);
    near(partDiameterAt(p, 39).d, 2 * (12 - Math.sqrt(3)), 'R2 no pé do D20', 0.1);
  },
  '13_eixo_conico_avaliacao.mpf': ({ parts }) => {
    // no faceamento com a pastilha 35 um conezinho se solta no centro: é cavaco, não peça
    assert.equal(parts.length, 1, 'só a peça cortada em Z-150');
    const p = parts[0];
    near(partLength(p), 150, 'comprimento', 0.2);
    near(partDiameterAt(p, -0.6).d, 34.2, 'chanfro 1x45 na ponta', 0.1);
    near(partDiameterAt(p, -15).d, 35, 'D35');
    near(partDiameterAt(p, -29).d, 2 * (21.5 - Math.sqrt(16 - 9)), 'raio R4 entre D35 e D55 (centro em Z-26, R21,5)', 0.1);
    near(partDiameterAt(p, -96).d, 2 * (28 + Math.sqrt(4 - 1)), 'raio R2 no canto do D60 (centro em Z-97, R28)', 0.15);
    near(partDiameterAt(p, -125.5).d, 79, 'chanfro 1x45 no ressalto do D80', 0.15);
    near(partDiameterAt(p, -40).d, 55, 'D55');
    near(partDiameterAt(p, -60).d, 55 - 2 * 5 * Math.tan(Math.PI * 25 / 180), 'cone de 25 graus');
    near(partDiameterAt(p, -80).d, 40, 'D40');
    near(partDiameterAt(p, -110).d, 60, 'D60');
    near(partDiameterAt(p, -140).d, 80, 'D80');
    near(partDiameterAt(p, -149.5).d, 79, 'chanfro 1x45 de trás (X78 ANG=225)', 0.15);
  },
};

for (const [name, check] of Object.entries(DIMENSIONS)) {
  test(`${name}: cotas da peça pronta`, () => check(runProgram(readProgram(name))));
}

test('todo exemplo tem cotas conferidas', () => {
  assert.deepEqual(examples.filter((e) => !DIMENSIONS[e]), []);
});
