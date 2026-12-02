import { test, expect } from '@playwright/test';
import { signup, openSimulator, setCode, status, runToEnd } from './helpers.js';

test.beforeEach(async ({ page }) => {
  await signup(page);
  await openSimulator(page);
});

test('a cena 3D é desenhada (WebGL)', async ({ page }) => {
  const canvas = page.locator('#viewport canvas:not(.rulers)');
  await expect(canvas).toBeVisible();
  // a imagem do canvas não pode ser uma cor só
  const png = await canvas.screenshot();
  const distinct = new Set();
  for (let i = 0; i < png.length; i += 997) distinct.add(png[i]);
  expect(distinct.size).toBeGreaterThan(20);
});

test('exemplo roda até o fim, separa a peça e mostra o tempo', async ({ page }) => {
  await page.selectOption('#programSelect', 'ex:02_eixo_sinumerik.mpf');
  await page.click('#btnOpen');
  await runToEnd(page);
  await expect(status(page)).toHaveText('FIM');
  await expect(page.locator('#messages')).toContainText('Peça separada');
  await expect(page.locator('#messages')).toContainText('Fim de programa – tempo de usinagem 1:46');
  await expect(page.locator('#droX')).toHaveText('150.000');
});

test('colisão mostra alarme, marca a linha e o Reset limpa', async ({ page }) => {
  await setCode(page, 'G18 G90 G95 DIAMON\nT1 D1\nG97 S1000 M3\nG0 X40 Z2\nG0 Z-20\nM30');
  await runToEnd(page);
  await expect(status(page)).toHaveText('ALARME');
  await expect(page.locator('#alarm')).toHaveText('⚠ Alarme – linha 5: Colisão: movimento rápido (G0) dentro do material');
  await expect(page.locator('#gutter .err')).toHaveText('5');
  await page.click('#btnReset');
  await expect(status(page)).toHaveText('RESET');
  await expect(page.locator('#alarm')).toBeHidden();
});

test('Cycle Start, Feed Hold e bloco a bloco', async ({ page }) => {
  await setCode(page, 'G18 G90 G95 DIAMON\nT1 D1\nG97 S1000 M3\nG0 X60 Z5\nG0 X58\nG0 X56\nM30');
  await page.click('#btnSingle');
  await page.click('#btnStart');
  await expect(status(page)).toHaveText('PARADO');
  await expect(page.locator('#code')).toHaveAttribute('readonly', '');
  await page.click('#btnStart');
  await expect(status(page)).toHaveText('PARADO');
  await page.click('#btnSingle'); // desliga
  await page.click('#btnStart');
  await expect(status(page)).toHaveText('FIM', { timeout: 30_000 });
  await expect(page.locator('#code')).not.toHaveAttribute('readonly', '');
});

test('salvar como, reabrir depois de recarregar e excluir', async ({ page }) => {
  page.on('dialog', (d) => d.accept(d.type() === 'prompt' ? 'MEU_TESTE.MPF' : undefined));
  await setCode(page, '; meu programa\nG0 X60 Z5\nM30\n');
  await expect(page.locator('#progName')).toContainText('modificado');
  await page.click('#btnSaveAs');
  await expect(page.locator('#messages')).toContainText('Salvo como MEU_TESTE.MPF');
  await expect(page.locator('#progName')).toHaveText('MEU_TESTE.MPF');

  await page.reload();
  await expect(page.locator('#code')).toHaveValue(/meu programa/); // rascunho restaurado
  await page.selectOption('#programSelect', { label: 'MEU_TESTE.MPF' });
  await page.click('#btnOpen');
  await expect(page.locator('#code')).toHaveValue('; meu programa\nG0 X60 Z5\nM30\n');

  await page.click('#btnDelete');
  await expect(page.locator('#messages')).toContainText('Programa MEU_TESTE.MPF excluído');
  await expect(page.locator('#programSelect option', { hasText: 'MEU_TESTE.MPF' })).toHaveCount(0);
});

test('idioma inglês fica salvo na conta', async ({ page }) => {
  // as configurações são salvas com atraso: espera o servidor gravar o idioma
  const saved = page.waitForResponse(
    (r) => r.url().endsWith('/api/settings') && r.request().method() === 'PUT' && r.request().postData().includes('"lang":"en"')
  );
  await page.selectOption('#langSelect', 'en');
  await expect(page.locator('#btnFinish')).toHaveText('⏩ Run to end');
  await expect(status(page)).toHaveText('RESET');
  await saved;
  await page.reload();
  await expect(page.locator('#btnSave')).toHaveText('Save');
  await setCode(page, 'T20\nM30');
  await runToEnd(page);
  await expect(page.locator('#alarm')).toContainText('Turret station T20 is empty or does not exist');
});

test('torre configurável: posição vazia dá alarme e restaurar volta ao padrão', async ({ page }) => {
  await page.click('#btnTurretDlg');
  await page.locator('#toolList label').nth(4).locator('select').selectOption('');
  await expect(page.locator('#messages')).toContainText('Torre alterada: T5 = — vazia —');
  await page.click('#turretClose');
  await expect(page.locator('#turretSummary')).toHaveText('Montagem própria (15 ferramentas)');
  await setCode(page, 'T5 D1\nM30');
  await runToEnd(page);
  await expect(page.locator('#alarm')).toContainText('Posição T5 da torre está vazia');
  await page.click('#btnReset');
  await page.click('#btnTurretDlg');
  await page.getByRole('button', { name: 'Magazine do SinuTrain (padrão)' }).click();
  await page.click('#turretClose');
  await runToEnd(page);
  await expect(status(page)).toHaveText('FIM');
});

test('material do tarugo e posição da torre ficam salvos na conta', async ({ page }) => {
  const saved = page.waitForResponse(
    (r) => r.url().endsWith('/api/settings') && r.request().method() === 'PUT' && r.request().postData().includes('"turretSide":"top"')
  );
  await page.click('#btnStockDlg');
  await page.selectOption('#stockMaterial', 'copper');
  await page.click('#stockClose');
  await expect(page.locator('#stockSummary')).toContainText('Cobre');
  await page.click('#btnTurretDlg');
  await expect(page.locator('#turretSide')).toHaveValue('rear');
  await page.selectOption('#turretSide', 'top');
  await page.click('#turretClose');
  await saved;
  await page.reload();
  await expect(page.locator('#stockMaterial')).toHaveValue('copper');
  await expect(page.locator('#turretSide')).toHaveValue('top');
  // a vista lateral continua com as réguas funcionando
  await page.click('[data-view="side"]');
  await runToEnd(page);
  await expect(status(page)).toHaveText('FIM');
});

test('peça bruta lida do cabeçalho do programa', async ({ page }) => {
  await page.selectOption('#programSelect', 'ex:03_bola_fanuc.nc');
  await page.click('#btnOpen');
  await expect(page.locator('#stockD')).toHaveValue('40');
  // o cabeçalho dá o comprimento de trabalho (ZB = 80); total ZI = 80 + 25 nas castanhas
  await expect(page.locator('#stockT')).toHaveValue('105');
  await expect(page.locator('#stockB')).toHaveValue('80');
  await expect(page.locator('#stockDi')).toHaveValue('0');
  await expect(page.locator('#stockInfo')).toContainText('Nas castanhas: 25 mm');
});

test('peça bruta: tubo e comprimento de trabalho (ZB)', async ({ page }) => {
  await page.click('#btnStockDlg');
  await page.fill('#stockD', '50');
  await page.fill('#stockDi', '20');
  await page.fill('#stockT', '90');
  await page.fill('#stockB', '60');
  await expect(page.locator('#stockInfo')).toContainText('Nas castanhas: 30 mm');
  await page.click('#btnApplyStock');
  // barra de mandrilar direto no tubo, sem furar antes
  await setCode(page, 'G18 G90 G95 DIAMON\nT7 D1\nG97 S800 M3\nG0 X22 Z2\nG1 Z-20 F0.1\nG0 Z5\nG0 X150 Z100\nM30');
  await runToEnd(page);
  await expect(status(page)).toHaveText('FIM');
  // inválido: Ø interno maior que o externo (a janela continua aberta para corrigir)
  await page.click('#btnStockDlg');
  await page.fill('#stockDi', '60');
  await expect(page.locator('#stockInfo')).toContainText('Ø interno precisa ser menor');
  await page.click('#btnApplyStock');
  await expect(page.locator('#messages')).toContainText('Peça bruta inválida');
  await expect(page.locator('#dlgStock')).toBeVisible();
});

test('réguas na vista Lateral: lê Z e diâmetros e mede comprimento', async ({ page }) => {
  await setCode(page, `; Bruto: D50 x 80 mm, face em Z1
G18 G90 G95 DIAMON
T1 D1
G97 S1000 M3
G0 X52 Z0
G1 X-1 F0.2
G0 X40 Z2
G1 Z-20 F0.2
G1 X46
G1 Z-35
G1 X52
G0 X150 Z100
M30`);
  await runToEnd(page);
  await page.click('[data-view=side]');
  const rulers = page.locator('canvas.rulers');
  // procura com o mouse um ponto sobre o trecho Ø40 (Z entre 0 e -20)
  const vp = await page.locator('#viewport').boundingBox();
  let reading = '';
  for (let fx = 0.3; fx < 0.95 && !/ext 40\.00/.test(reading); fx += 0.01) {
    await page.mouse.move(vp.x + vp.width * fx, vp.y + vp.height * 0.45);
    reading = (await rulers.getAttribute('data-reading')) || '';
  }
  expect(reading).toMatch(/Ø ext 40\.00/);
  // clique fixa a referência; em outro trecho aparece a distância (ΔZ)
  await page.mouse.down();
  await page.mouse.up();
  // outro ponto sobre a peça (trecho Ø50 do bruto, à esquerda)
  let dz = '';
  for (let fx = 0.6; fx > 0.1 && !/ΔZ \d+\.\d\d/.test(dz); fx -= 0.02) {
    await page.mouse.move(vp.x + vp.width * fx, vp.y + vp.height * 0.45);
    dz = (await rulers.getAttribute('data-reading')) || '';
  }
  expect(dz).toMatch(/ΔZ \d+\.\d\d/);
  // fora da vista Lateral as réguas somem
  await page.click('[data-view=iso]');
  await page.mouse.move(vp.x + vp.width * 0.5, vp.y + vp.height * 0.45);
  await expect(rulers).toHaveAttribute('data-reading', '');
});

test('vistas Lateral/Face e "Peça pronta" ao fim do corte', async ({ page }) => {
  await page.selectOption('#programSelect', 'ex:05_bucha.mpf');
  await page.click('#btnOpen');
  await runToEnd(page);
  await expect(status(page)).toHaveText('FIM');
  // a peça separada aparece sozinha em destaque
  await expect(page.locator('#btnFinished')).toHaveClass(/on/);
  await expect(page.locator('#messages')).toContainText('Peça pronta em destaque');
  for (const view of ['side', 'face', 'iso']) {
    await page.click(`[data-view=${view}]`);
    await expect(page.locator(`[data-view=${view}]`)).toHaveClass(/on/);
  }
  const png = await page.locator('#viewport canvas:not(.rulers)').screenshot();
  const distinct = new Set();
  for (let i = 0; i < png.length; i += 997) distinct.add(png[i]);
  expect(distinct.size).toBeGreaterThan(20);
  // volta à máquina e o Reset limpa o destaque
  await page.click('#btnFinished');
  await expect(page.locator('#btnFinished')).not.toHaveClass(/on/);
  await page.click('#btnFinished');
  await page.click('#btnReset');
  await expect(page.locator('#btnFinished')).not.toHaveClass(/on/);
});

test('desenho técnico da peça pronta: folha A4, carimbo e download do SVG', async ({ page }) => {
  await page.selectOption('#programSelect', 'ex:05_bucha.mpf');
  await page.click('#btnOpen');
  await runToEnd(page);
  await page.click('#btnDrawing');
  const dlg = page.locator('#dlgDrawing');
  await expect(dlg).toBeVisible();
  const svg = dlg.locator('#drawingPreview svg');
  await expect(svg).toHaveAttribute('viewBox', '0 0 297 210');
  await expect(svg.locator('.hatch')).toHaveCount(1); // bucha: meio corte com hachura
  await expect(svg).toContainText('05_bucha.mpf');
  await expect(svg).toContainText('2:1');
  // cotas automáticas: em cadeia (padrão), em paralelo ou sem cotas
  await expect(svg).toContainText('Ø46');
  await expect(svg).toContainText('Ø24');
  await expect(svg.locator('text.dim', { hasText: /^40$/ })).toHaveCount(1);
  await page.selectOption('#drawingDims', 'none');
  await expect(svg.locator('text.dim')).toHaveCount(0);
  await page.selectOption('#drawingDims', 'chain');
  await expect(svg).toContainText('Ø46');
  // nome no carimbo atualiza a folha
  await page.fill('#drawingTurma', 'Mecânica 3A');
  await expect(svg).toContainText('Mecânica 3A');
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#drawingSvg')]);
  expect(download.suggestedFilename()).toBe('05_bucha.mpf.svg');
  await page.click('#drawingClose');
  await expect(dlg).toBeHidden();
});

test('etiqueta mostra quem desenha o 3D (placa de vídeo ou software)', async ({ page }) => {
  // nos testes o WebGL é por software (SwiftShader): etiqueta laranja e aviso nas mensagens
  await expect(page.locator('#glKind')).toHaveText('Software (CPU)');
  await expect(page.locator('#glInfo')).toHaveClass(/sw/);
  await expect(page.locator('#glName')).toContainText(/SwiftShader/i);
  await expect(page.locator('#messages')).toContainText('Aceleração gráfica desligada');
  // parado, não redesenha (0 quadros/s)
  await page.waitForTimeout(2500);
  await expect(page.locator('#fps')).toHaveText('0');
});

test('programa do SinuTrain com WORKPIECE e torre da apostila', async ({ page }) => {
  // montagem da apostila: T2 = bedame
  await page.click('#btnTurretDlg');
  await page.getByRole('button', { name: 'Montagem da apostila' }).click();
  await expect(page.locator('#toolList select').nth(1)).toHaveValue('groove_3');
  await page.click('#turretClose');
  await setCode(page, `N10 WORKPIECE(,,,"CYLINDER",0,2,120,100,82.55)
N20 G18 G54 G71 G90 G96
N30 G0 X200 Z200
N40 T1 D1
N50 S200 M4
N60 G0 X84.55 Z0
N70 G1 X-1 F0.02
N80 G0 Z2
N90 X80
N100 G1 Z-60 F0.2
N110 X84
N120 G0 X200 Z200
N130 T2 D2
N140 G0 X84 Z-60
N150 G1 X0 F0.05
N160 G0 X200 Z200
N170 M2`);
  await runToEnd(page);
  await expect(status(page)).toHaveText('FIM');
  // a peça bruta veio do WORKPIECE
  await expect(page.locator('#stockD')).toHaveValue('82.55');
  await expect(page.locator('#stockT')).toHaveValue('120');
  await expect(page.locator('#stockB')).toHaveValue('100');
  const msgs = page.locator('#messages');
  await expect(msgs).toContainText('Peça bruta do WORKPIECE: Ø82.55');
  await expect(msgs).toContainText('Avanço F0.02 abaixo do usual para T1');
  await expect(msgs).toContainText('Peça separada');
});

test('CYCLE95 com contorno salvo em outro programa (CONT1.SPF)', async ({ page }) => {
  page.on('dialog', (d) => d.accept(d.type() === 'prompt' ? 'CONT1.SPF' : undefined));
  await setCode(page, 'G1 X20 Z2\nZ-10\nX30\nZ-20\nX52\nM17\n');
  await page.click('#btnSaveAs');
  await expect(page.locator('#messages')).toContainText('Salvo como CONT1.SPF');
  await page.click('#btnReset');
  await setCode(page, 'G18 G90 G95 DIAMON\nT1 D1\nG96 S180 LIMS=2500 M4\nG0 X54 Z3\nCYCLE95("CONT1", 2, 0.1, 0.2, , 0.25, 0.15, 0.1, 9, , , 1)\nG0 X150 Z100\nM30\n');
  await runToEnd(page);
  await expect(status(page)).toHaveText('FIM');
});

test('cada exemplo traz a própria torre e peça bruta; o programa salvo guarda a configuração', async ({ page }) => {
  page.on('dialog', (d) => d.accept(d.type() === 'prompt' ? 'COM_TORRE.MPF' : undefined));
  // mexe na torre e no bruto; abrir um exemplo volta ao que ele espera
  await page.click('#btnTurretDlg');
  await page.getByRole('button', { name: 'Montagem da apostila' }).click();
  await page.click('#turretClose');
  await expect(page.locator('#turretSummary')).toHaveText('Montagem da apostila');
  await expect(page.locator('#progName')).toContainText('modificado');
  await page.selectOption('#programSelect', 'ex:04_pino_roscado.mpf');
  await page.click('#btnOpen'); // pergunta se descarta: o diálogo aceita
  await expect(page.locator('#turretSummary')).toHaveText('Magazine do SinuTrain (padrão)');
  await expect(page.locator('#progName')).not.toContainText('modificado');
  await runToEnd(page);
  await expect(status(page)).toHaveText('FIM');

  // salva um programa com a torre da apostila e latão; reabre depois de trocar tudo
  await page.click('#btnNew');
  await page.click('#btnTurretDlg');
  await page.getByRole('button', { name: 'Montagem da apostila' }).click();
  await page.click('#turretClose');
  await page.click('#btnStockDlg');
  await page.selectOption('#stockMaterial', 'brass');
  await page.fill('#stockD', '40');
  await page.click('#btnApplyStock');
  await page.click('#btnSaveAs');
  await expect(page.locator('#messages')).toContainText('Salvo como COM_TORRE.MPF');
  await page.selectOption('#programSelect', 'ex:01_basico.mpf');
  await page.click('#btnOpen');
  await expect(page.locator('#turretSummary')).toHaveText('Magazine do SinuTrain (padrão)');
  await page.selectOption('#programSelect', { label: 'COM_TORRE.MPF' });
  await page.click('#btnOpen');
  await expect(page.locator('#turretSummary')).toHaveText('Montagem da apostila');
  await expect(page.locator('#stockSummary')).toContainText('Ø40');
  await expect(page.locator('#stockSummary')).toContainText('Latão');
});

test('janela de ciclos: insere a linha do CYCLE93 e atualiza uma linha com ciclo', async ({ page }) => {
  await setCode(page, 'WORKPIECE(,,,"CYLINDER",0,2,80,60,44)\nG18 G90 G95 DIAMON\nT5 D1\nG97 S800 M3 F0.05\nG0 X50 Z2\nZ-15\nM30');
  // cursor na linha 6: o ciclo entra depois dela
  await page.locator('#code').evaluate((ta) => {
    const pos = ta.value.indexOf('Z-15');
    ta.focus();
    ta.setSelectionRange(pos, pos);
  });
  await page.click('#btnCycleDlg');
  await page.locator('#cycleTabs button', { hasText: 'CYCLE93' }).click();
  await expect(page.locator('#cycleTitle')).toHaveText('CYCLE93 – Canal');
  await page.fill('#cycleFields [data-key="SPD"]', '');
  await expect(page.locator('#cycleProblems')).toHaveText('Falta preencher: SPD');
  await expect(page.locator('#cycleInsert')).toBeDisabled();
  await page.fill('#cycleFields [data-key="SPD"]', '44');
  await page.fill('#cycleFields [data-key="DIAG"]', '4');
  await expect(page.locator('#cyclePreview')).toHaveText('CYCLE93(44, -20, 5, 4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0.3, 5, 1)');
  await page.click('#cycleInsert');
  await expect(page.locator('#code')).toHaveValue('WORKPIECE(,,,"CYLINDER",0,2,80,60,44)\nG18 G90 G95 DIAMON\nT5 D1\nG97 S800 M3 F0.05\nG0 X50 Z2\nZ-15\nCYCLE93(44, -20, 5, 4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0.3, 5, 1)\nM30');
  await runToEnd(page);
  await expect(status(page)).toHaveText('FIM');
  // o cursor ficou na linha do ciclo: abre preenchido e troca a linha
  await page.click('#btnCycleDlg');
  await expect(page.locator('#cycleInsert')).toHaveText('Atualizar a linha 7');
  await expect(page.locator('#cycleFields [data-key="DIAG"]')).toHaveValue('4');
  await page.fill('#cycleFields [data-key="DIAG"]', '2,5');
  await page.click('#cycleInsert');
  await expect(page.locator('#code')).toHaveValue(/\nCYCLE93\(44, -20, 5, 2\.5, .*\)\nM30$/);
});

test('zero na face esquerda (G58): o exemplo 14 põe o bruto em ZA 52 e separa a peça sem aviso', async ({ page }) => {
  await page.selectOption('#programSelect', 'ex:14_zero_face_esquerda.mpf');
  await page.click('#btnOpen');
  await runToEnd(page);
  await expect(status(page)).toHaveText('FIM');
  await expect(page.locator('#messages')).toContainText('Peça separada');
  await expect(page.locator('#messages')).not.toContainText('G58');
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/ex14.png` });
});

test('torre completa: opção salva, disco na vista 3D e o programa roda até o fim com as trocas', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.check('#chkTurret');
  await page.selectOption('#programSelect', 'ex:06_peca_completa.mpf');
  await page.click('#btnOpen');
  const shots = process.env.SHOT_DIR;
  if (shots) {
    // velocidade alta e fotos durante as trocas
    await page.click('#btnStart');
    for (let k = 0; k < 8; k++) {
      await page.waitForTimeout(700);
      await page.screenshot({ path: `${shots}/turret-${k}.png` });
    }
  }
  await runToEnd(page);
  await expect(status(page)).toHaveText('FIM');
  expect(errors).toEqual([]);
  // a opção fica salva
  await page.reload();
  await expect(page.locator('#chkTurret')).toBeChecked();
});
