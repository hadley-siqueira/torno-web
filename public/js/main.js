import * as THREE from 'three';
import { LatheScene } from './scene.js';
import { Rulers } from './rulers.js';
import { api, ApiError } from './api.js';
import { applyI18n, guessLang, rememberLang } from './i18n-dom.js';
import { parseProgram, stockFromProgram } from '/shared/gcode.js';
import { t, formatMessage, apiErrorText, LANGS } from '/shared/i18n.js';
import { TOOL_TYPES, TOOL_SLOTS, TURRET_DEFAULT, TURRET_PRESETS, buildTurret, sanitizeTurret, isLegacyDefault, toolName } from '/shared/tools.js';
import { MATERIALS, DEFAULT_MATERIAL, TURRET_SIDES, DEFAULT_TURRET_SIDE, materialOf } from '/shared/appearance.js';
import { sanitizeSetup, setupFromExample, sameSetup, turretPresetName } from '/shared/setup.js';
import { Simulator } from '/shared/simulator.js';
import { initCycleDialog } from './cycle-dialog.js';
import { drawingSheet } from '/shared/drawing.js';

const $ = (id) => document.getElementById(id);
const SPEEDS = [0.5, 1, 2, 5, 10, 20, 50, 100, 200];
const LH = 20; // altura da linha no editor (px), igual ao CSS

const ta = $('code');
const gutter = $('gutter');
const hl = $('hl');
const scene = new LatheScene($('viewport'));
const rulers = new Rulers(scene, $('viewport'), { tr: (key, params) => tr(key, params) });
scene.onRender = () => rulers.draw();

const app = {
  lang: guessLang(),
  user: null,
  settings: {},
  // documento aberto no editor
  doc: { kind: 'new', id: null, name: '', savedCode: '' },
  examples: [],
  mine: [],
  turretCfg: { ...TURRET_DEFAULT },
  turret: buildTurret(TURRET_DEFAULT),
  material: DEFAULT_MATERIAL,
  turretSide: DEFAULT_TURRET_SIDE,
};

let cycleDlg = null; // janela de ciclos (cycle-dialog.js)

// Estado só da interface; o estado da máquina fica no Simulator (shared/simulator.js)
const ui = {
  result: null,
  home: { x: 150, z: 100 },
  turbo: false,
  speed: SPEEDS[3],
  lines: [],
  alarmInfo: null,
};

// peça separada no corte (caindo): cor do material usinado, ver applyMaterial
const partMaterial = new THREE.MeshStandardMaterial({ color: 0xd8dce2, metalness: 0.75, roughness: 0.32 });

const sim = new Simulator({
  stock: null,
  turret: app.turret,
  home: ui.home,
  hooks: {
    status: (s) => setStatus(s),
    eventStart: (ev) => {
      highlightLine(ev.line);
      // corretor D com outro corte (bedame D2 = canto direito): desloca a ferramenta na cena
      const dz = sim.currentTool?.edgeDz ?? 0;
      if (dz !== ui.edgeDz) {
        ui.edgeDz = dz;
        scene.setTool(sim.tool, dz);
      }
    },
    toolChange: (id, ev) => {
      ui.edgeDz = sim.currentTool?.edgeDz ?? 0;
      scene.setTool(id, ui.edgeDz, true); // torre completa: gira durante a troca
      msgCode(ev, 'info', ev.line);
    },
    pause: (ev) => msgCode(ev, 'info', ev.line),
    alarm: (a) => raiseAlarm(a),
    end: (ev, elapsed) => {
      msgKey('S_END_TIME', { time: fmtTime(elapsed) }, 'ok', ev.line);
      // a peça separada caiu: mostra a peça pronta em destaque
      if (sim.parts.length) setTimeout(() => sim.status === 'end' && showFinished(true), 1200);
    },
    parted: (part, line) => {
      scene.dropPart(scene.stock.partMesh(part, partMaterial));
      msgKey('S_PARTED', {}, 'ok', line);
    },
    singleStop: (line) => highlightLine(line),
  },
});

const tr = (key, params) => t(app.lang, key, params);

// ---------------------------------------------------------------- utilidades
const fmtTime = (s) => {
  s = Math.max(0, Math.round(s || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
const store = {
  get(k) {
    try {
      return JSON.parse(localStorage.getItem(k));
    } catch {
      return null;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch {
      /* sem armazenamento */
    }
  },
};

// Mensagens guardam uma função de formatação para poderem ser retraduzidas
const messages = [];
function message(fmt, cls = 'info', line = null) {
  messages.push({ fmt, cls, line });
  renderMessage(messages[messages.length - 1]);
  $('messages').scrollTop = 1e9;
}
function renderMessage(m) {
  const div = document.createElement('div');
  div.className = `m ${m.cls}`;
  const text = m.fmt();
  div.textContent = m.line !== null ? tr('S_LINE', { n: m.line + 1, msg: text }) : text;
  if (m.line !== null) div.onclick = () => selectLine(m.line);
  $('messages').appendChild(div);
}
const msgKey = (key, params, cls, line) => message(() => tr(key, params), cls, line);
const msgCode = (m, cls, line) => message(() => formatMessage(app.lang, m), cls, line);
function clearMessages() {
  messages.length = 0;
  $('messages').innerHTML = '';
}
function rerenderMessages() {
  $('messages').innerHTML = '';
  messages.forEach(renderMessage);
}
const errorText = (e) => apiErrorText(app.lang, e instanceof ApiError ? e.code : e.message);

// ---------------------------------------------------------------- idioma
function setLang(lang) {
  if (!LANGS.includes(lang)) return;
  app.lang = lang;
  rememberLang(lang);
  $('langSelect').value = lang;
  applyI18n(lang);
  setStatus(sim.status);
  renderToolList();
  renderAppearance();
  updateSetupSummary();
  renderProgramSelect();
  updateDocTitle();
  rerenderMessages();
  if (ui.alarmInfo) showAlarmBox(ui.alarmInfo);
  if (scene.renderer) updateGlInfo();
  updateStockInfo();
  cycleDlg?.rerender();
  if ($('dlgDrawing').open) renderDrawing();
  rulers.draw();
}

// ---------------------------------------------------------------- configurações do usuário
let settingsTimer;
function saveSettings(patch) {
  Object.assign(app.settings, patch);
  clearTimeout(settingsTimer);
  settingsTimer = setTimeout(() => api('PUT', '/api/settings', app.settings).catch(() => {}), 600);
}

// ---------------------------------------------------------------- editor
let lineMarks = new Map();

function updateGutter() {
  const n = ta.value.split('\n').length;
  const frag = document.createDocumentFragment();
  for (let i = 0; i < n; i++) {
    const div = document.createElement('div');
    const mk = lineMarks.get(i);
    if (mk) {
      div.className = mk.cls;
      div.title = mk.fmt();
    }
    div.textContent = i + 1;
    frag.appendChild(div);
  }
  gutter.replaceChildren(frag);
  syncScroll();
}

function syncScroll() {
  gutter.scrollTop = ta.scrollTop;
  positionHighlight();
}

let hlLine = -1;
function positionHighlight() {
  if (hlLine < 0) {
    hl.style.display = 'none';
    return;
  }
  hl.style.display = 'block';
  hl.style.top = `${8 + hlLine * LH - ta.scrollTop}px`;
}

function highlightLine(line, alarm = false) {
  hlLine = line;
  hl.classList.toggle('alarm', alarm);
  if (line >= 0) {
    const top = line * LH;
    const h = ta.clientHeight;
    if (top < ta.scrollTop + LH || top > ta.scrollTop + h - 3 * LH) ta.scrollTop = Math.max(0, top - h / 3);
    $('currentBlock').textContent = (ui.lines[line] || '').trim();
  } else $('currentBlock').textContent = '';
  syncScroll();
}

function selectLine(line) {
  const lines = ta.value.split('\n');
  let start = 0;
  for (let i = 0; i < line; i++) start += lines[i].length + 1;
  ta.focus();
  ta.setSelectionRange(start, start + (lines[line] || '').length);
  ta.scrollTop = Math.max(0, line * LH - ta.clientHeight / 3);
  syncScroll();
}

ta.addEventListener('scroll', syncScroll);
let draftTimer;
ta.addEventListener('input', () => {
  lineMarks = new Map();
  updateGutter();
  updateDocTitle();
  clearTimeout(draftTimer);
  draftTimer = setTimeout(saveDraft, 400);
});
const updateCursor = () => {
  const before = ta.value.slice(0, ta.selectionStart);
  $('cursorPos').textContent = `Ln ${before.split('\n').length}`;
};
ta.addEventListener('keyup', updateCursor);
ta.addEventListener('click', updateCursor);
ta.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
    e.preventDefault();
    cycleStart();
  } else if (e.key === 's' && (e.ctrlKey || e.metaKey)) {
    e.preventDefault();
    saveProgram();
  }
});

// ---------------------------------------------------------------- documento / programas
const draftKey = () => `torno-cnc:draft:${app.user?.id}`;
// Modificado: o código ou a configuração (peça bruta, material, torre) mudou desde que abriu/salvou
const isDirty = () => ta.value !== app.doc.savedCode || (!!app.doc.savedSetup && !sameSetup(currentSetup(), app.doc.savedSetup));

function saveDraft() {
  store.set(draftKey(), { code: ta.value, doc: app.doc, setup: currentSetup() });
}

// ---------------------------------------------------------------- configuração do programa
// Peça bruta (a aplicada na cena), material e torre: salvos junto com o programa
function currentSetup() {
  return { stock: app.stock, material: app.material, turret: app.turretCfg };
}

/** Aplica a configuração de um programa (só as partes que ela traz). */
function applySetup(setup) {
  const s = sanitizeSetup(setup);
  if (!s) return false;
  if (s.material) applyMaterial(s.material, false);
  if (s.turret) applyTurret(s.turret, true, false);
  if (s.stock) {
    setStockInputs(s.stock);
    applyStock();
  }
  return true;
}

// Resumo nos botões do painel: "Ø50 × 80 · Aço carbono" e "Magazine do SinuTrain"
function updateSetupSummary() {
  const st = app.stock;
  const mat = materialOf(app.material).name;
  $('stockSummary').textContent = st
    ? `Ø${fmtNum(st.diameter)}${st.bore ? `/${fmtNum(st.bore)}` : ''} × ${fmtNum(st.length + (st.clamp ?? 25))} · ${mat[app.lang] || mat.pt}`
    : '—';
  const preset = turretPresetName(app.turretCfg);
  const n = Object.values(app.turretCfg).filter(Boolean).length;
  $('turretSummary').textContent = preset ? tr(`turret_${preset === 'torre8' ? '8' : preset}`) : tr('turret_custom', { n });
}

// Uma mudança na configuração: o programa aberto fica modificado
function setupChanged() {
  updateDocTitle();
  updateSetupSummary();
  saveDraft();
}

function updateDocTitle() {
  const d = app.doc;
  const el = $('progName');
  el.textContent = d.name || tr('untitled');
  if (d.kind === 'example') el.title = tr('read_only_example');
  else el.removeAttribute('title');
  if (isDirty()) {
    const s = document.createElement('span');
    s.className = 'dirty';
    s.textContent = ` • ${tr('modified')}`;
    el.appendChild(s);
  }
  $('btnDelete').disabled = d.kind !== 'mine';
}

// setup: configuração do programa (exemplo ou programa salvo). Sem ela (programa antigo),
// fica a configuração atual e o bruto do cabeçalho, se houver.
function setDocument(doc, code, setup = null) {
  if (sim.status === 'run' || sim.status === 'hold') doReset();
  ta.value = code;
  lineMarks = new Map();
  ta.scrollTop = 0;
  updateGutter();
  if (!applySetup(setup)) {
    if (stockFromHeaderInputs(code)) applyStock();
    else doReset();
  }
  app.doc = { ...doc, savedCode: doc.savedCode ?? code, savedSetup: currentSetup() };
  updateDocTitle();
  updateSetupSummary();
  saveDraft();
}

function renderProgramSelect() {
  const sel = $('programSelect');
  const cur = sel.value;
  sel.replaceChildren();
  const group = (label, items) => {
    const g = document.createElement('optgroup');
    g.label = label;
    for (const [value, text] of items) g.appendChild(new Option(text, value));
    sel.appendChild(g);
  };
  group(tr('my_programs'), app.mine.map((p) => [`mine:${p.id}`, p.name]));
  group(tr('examples'), app.examples.map((n) => [`ex:${n}`, n]));
  const want = app.doc.kind === 'mine' ? `mine:${app.doc.id}` : app.doc.kind === 'example' ? `ex:${app.doc.name}` : cur;
  if ([...sel.options].some((o) => o.value === want)) sel.value = want;
}

async function refreshPrograms() {
  const r = await api('GET', '/api/programs');
  app.examples = r.examples;
  app.mine = r.mine;
  renderProgramSelect();
}

async function openSelected() {
  const v = $('programSelect').value;
  if (!v) return;
  if (isDirty() && !confirm(tr('confirm_discard'))) return;
  const [kind, ref] = [v.slice(0, v.indexOf(':')), v.slice(v.indexOf(':') + 1)];
  try {
    if (kind === 'ex') {
      // o exemplo traz a peça bruta, o material e a torre que o código espera
      const code = await api('GET', `/api/programs/examples/${encodeURIComponent(ref)}`);
      setDocument({ kind: 'example', id: null, name: ref }, code, setupFromExample(code, app.stock));
    } else {
      const p = await api('GET', `/api/programs/${Number(ref)}`);
      setDocument({ kind: 'mine', id: p.id, name: p.name }, p.code, p.setup);
    }
    clearMessages();
    msgKey('S_LOADED', { name: app.doc.name }, 'info');
  } catch (e) {
    msgKey('S_OPEN_FAIL', { name: ref }, 'err');
  }
}

function newProgram() {
  if (isDirty() && !confirm(tr('confirm_discard'))) return;
  setDocument({ kind: 'new', id: null, name: '' }, '; \nG18 G90 G95 DIAMON\nT1 D1\nG97 S1000 M3\n\nM30\n', currentSetup());
  clearMessages();
}

async function saveProgram(asNew = false) {
  const d = app.doc;
  try {
    if (d.kind === 'mine' && !asNew) {
      const p = await api('PUT', `/api/programs/${d.id}`, { code: ta.value, setup: currentSetup() });
      app.doc = { kind: 'mine', id: p.id, name: p.name, savedCode: p.code, savedSetup: currentSetup() };
    } else {
      const suggestion = d.kind === 'example' ? d.name.replace(/^\d+_/, '').toUpperCase() : d.name || 'PROGRAMA_01.MPF';
      const name = prompt(tr('prompt_name'), suggestion)?.trim();
      if (!name) return;
      const p = await api('POST', '/api/programs', { name, code: ta.value, setup: currentSetup() });
      app.doc = { kind: 'mine', id: p.id, name: p.name, savedCode: p.code, savedSetup: currentSetup() };
    }
    saveDraft();
    await refreshPrograms();
    updateDocTitle();
    msgKey('S_SAVED', { name: app.doc.name }, 'ok');
  } catch (e) {
    message(() => errorText(e), 'err');
  }
}

async function deleteProgram() {
  const d = app.doc;
  if (d.kind !== 'mine' || !confirm(tr('confirm_delete', { name: d.name }))) return;
  try {
    await api('DELETE', `/api/programs/${d.id}`);
    msgKey('S_DELETED', { name: d.name }, 'ok');
    app.doc = { kind: 'new', id: null, name: '', savedCode: '' };
    saveDraft();
    await refreshPrograms();
    updateDocTitle();
  } catch (e) {
    message(() => errorText(e), 'err');
  }
}

// ---------------------------------------------------------------- entrega na turma
async function openSubmitDialog() {
  if (app.doc.kind !== 'mine' || isDirty()) return msgKey('submit_need_save', {}, 'warn');
  const { joined } = await api('GET', '/api/turmas');
  if (!joined.length) return msgKey('submit_no_turmas', {}, 'warn');
  $('submitProg').textContent = app.doc.name;
  $('submitTurma').replaceChildren(...joined.map((j) => new Option(`${j.name} – ${j.owner_name}`, j.id)));
  $('submitError').textContent = '';
  $('dlgSubmit').showModal();
}

$('formSubmit').onsubmit = async (e) => {
  e.preventDefault();
  const sel = $('submitTurma');
  try {
    await api('POST', `/api/turmas/${sel.value}/submissions`, { programId: app.doc.id });
    $('dlgSubmit').close();
    const turma = sel.options[sel.selectedIndex].text;
    msgKey('submit_ok', { name: app.doc.name, turma }, 'ok');
  } catch (ex) {
    $('submitError').textContent = errorText(ex);
  }
};
$('submitCancel').onclick = () => $('dlgSubmit').close();

// ---------------------------------------------------------------- torre
// Cada posição recebe um tipo do catálogo (ou fica vazia), como na preparação da máquina
function renderToolList() {
  const box = $('toolList');
  box.replaceChildren();
  const help = document.createElement('p');
  help.className = 'muted small';
  help.textContent = tr('turret_help');
  box.appendChild(help);
  for (let n = 1; n <= TOOL_SLOTS; n++) {
    const row = document.createElement('label');
    row.className = 'turret-row';
    const tag = document.createElement('b');
    tag.textContent = `T${n}`;
    const sel = document.createElement('select');
    sel.appendChild(new Option(tr('empty_station'), ''));
    for (const [type, def] of Object.entries(TOOL_TYPES)) sel.appendChild(new Option(toolLabel(def), type));
    sel.value = app.turretCfg[n] || '';
    const tool = app.turret[n];
    if (tool) sel.title = tool.detail[app.lang] || tool.detail.pt;
    sel.onchange = () => setTurretSlot(n, sel.value);
    row.append(tag, sel);
    box.appendChild(row);
  }
  const presetBtn = (key, label, help) => {
    const b = document.createElement('button');
    b.className = 'btn sm';
    b.textContent = tr(label);
    b.title = tr(help);
    b.onclick = () => applyTurret({ ...TURRET_PRESETS[key] });
    return b;
  };
  const row = document.createElement('div');
  row.className = 'turret-presets';
  row.append(
    presetBtn('sinutrain', 'turret_sinutrain', 'turret_sinutrain_help'),
    presetBtn('apostila', 'turret_apostila', 'turret_apostila_help'),
    presetBtn('torre8', 'turret_8', 'turret_8_help')
  );
  box.appendChild(row);
}

// Nome no catálogo + nome no SinuTrain, ex.: "Desbaste externo 80° · ROUGHING_T80 A"
const toolLabel = (def) => (def.name[app.lang] || def.name.pt) + (def.stName ? ` · ${def.stName}` : '');

// ---------------------------------------------------------------- aparência
function renderAppearance() {
  const mat = $('stockMaterial');
  mat.replaceChildren(...Object.entries(MATERIALS).map(([k, m]) => new Option(m.name[app.lang] || m.name.pt, k)));
  mat.value = app.material;
  const side = $('turretSide');
  side.replaceChildren(...TURRET_SIDES.map((k) => new Option(tr(`side_${k}`), k)));
  side.value = app.turretSide;
}

function applyMaterial(key, save = true) {
  app.material = MATERIALS[key] ? key : DEFAULT_MATERIAL;
  const m = materialOf(app.material);
  scene.setMaterial(app.material);
  partMaterial.color.setHex(m.cut);
  partMaterial.metalness = m.metalness;
  partMaterial.roughness = m.roughness;
  if ($('stockMaterial')) $('stockMaterial').value = app.material;
  if (save) {
    saveSettings({ material: app.material });
    setupChanged();
  }
}

function applyTurretSide(side, save = true) {
  app.turretSide = TURRET_SIDES.includes(side) ? side : DEFAULT_TURRET_SIDE;
  scene.setTurretSide(app.turretSide);
  if (save) saveSettings({ turretSide: app.turretSide });
}

// notify = false quando quem chama é a abertura de um programa (não é uma mudança do aluno)
function applyTurret(cfg, save = true, notify = true) {
  if (sim.status === 'run' || sim.status === 'hold') {
    msgKey('S_STOCK_BUSY', {}, 'warn');
    renderToolList();
    return;
  }
  app.turretCfg = sanitizeTurret(cfg);
  app.turret = buildTurret(app.turretCfg);
  scene.setTurret(app.turret);
  sim.setTurret(app.turret);
  if (save) saveSettings({ turret: app.turretCfg });
  renderToolList();
  doReset();
  if (notify) setupChanged();
}

function setTurretSlot(n, type) {
  applyTurret({ ...app.turretCfg, [n]: type });
  const tool = app.turret[n];
  msgKey('turret_changed', { t: n, name: tool ? toolName(tool, app.lang) : tr('empty_station') }, 'info');
}

// ---------------------------------------------------------------- peça bruta
const clampNum = (v, min, max, def) => {
  const n = Number(v);
  return Number.isFinite(n) && v !== '' ? Math.min(max, Math.max(min, n)) : def;
};

/**
 * Lê os campos da peça bruta. O modelo usa o comprimento em balanço (length);
 * na tela o aluno informa, como no SinuTrain: XA (Ø), XI (tubo), ZI (total), ZB (de trabalho,
 * fora das castanhas) e ZA (face do bruto); o trecho preso na placa é ZI − ZB.
 * Devolve { params } ou { error } (chave de tradução).
 */
function readStockInputs() {
  const diameter = clampNum($('stockD').value, 5, 200, 50);
  const bore = clampNum($('stockDi').value, 0, 190, 0);
  const total = clampNum($('stockT').value, 15, 400, 105);
  const length = clampNum($('stockB').value, 0, 400, 80);
  const faceZ = clampNum($('stockF').value, 0, 300, 0);
  const clamp = total - length;
  if (length < 10 || length > 300 || clamp < 5 || clamp > 100) return { error: 'stock_bad_len' };
  if (bore > 0 && bore > diameter - 2) return { error: 'stock_bad_bore' };
  const params = { diameter, length, faceZ, clamp };
  if (bore > 0) params.bore = bore;
  return { params };
}

function setStockInputs(s) {
  const clamp = s.clamp ?? 25;
  $('stockD').value = s.diameter;
  $('stockDi').value = s.bore || 0;
  $('stockT').value = s.length + clamp;
  $('stockB').value = s.length;
  $('stockF').value = s.faceZ;
  updateStockInfo();
}

function updateStockInfo() {
  const { params, error } = readStockInputs();
  $('stockInfo').textContent = error ? tr('stock_bad', { msg: tr(error) }) : tr('stock_info', { clamp: fmtNum(params.clamp) });
  $('stockInfo').classList.toggle('err', !!error);
}

const fmtNum = (n) => String(Math.round(n * 100) / 100);

function announceWorkpiece(st) {
  if (st?.source !== 'workpiece') return;
  msgKey('S_STOCK_WORKPIECE', {
    d: fmtNum(st.diameter),
    bore: st.bore ? ` / Ø${fmtNum(st.bore)}` : '',
    total: fmtNum(st.length + st.clamp),
    len: fmtNum(st.length),
    clamp: fmtNum(st.clamp),
    face: fmtNum(st.faceZ),
  }, 'info');
}

function sameStock(a, b) {
  if (!a || !b) return false;
  const eq = (x, y) => Math.abs((x || 0) - (y || 0)) < 1e-6;
  return eq(a.diameter, b.diameter) && eq(a.bore, b.bore) && eq(a.faceZ, b.faceZ) &&
    eq(a.clamp ?? 25, b.clamp) && eq(a.length, b.length);
}

function applyStock() {
  const { params: p, error } = readStockInputs();
  updateStockInfo();
  if (error) {
    msgKey('stock_bad', { msg: tr(error) }, 'err');
    return false;
  }
  scene.setStock(p);
  app.stock = p;
  rulers.clearRef();
  ui.home = { x: Math.max(150, p.diameter + 40), z: 100 };
  sim.home = ui.home;
  sim.setStock(scene.stock);
  saveSettings({ stock: p });
  doReset();
  setupChanged();
  return true;
}

// Ajusta os campos da peça bruta conforme o programa: WORKPIECE(...) do Operate ou o
// comentário "; Bruto: ..." (ver stockFromProgram). Descrevem o bruto inteiro: sem tubo, é maciço.
function stockFromHeaderInputs(code, announce = true) {
  const st = stockFromProgram(code);
  if (!st) return false;
  if (announce) announceWorkpiece(st);
  // sem o trecho preso no programa ("; Bruto: D50 x 80"), mantém o que está na tela (ZI − ZB)
  const clamp = st.clamp ?? (readStockInputs().params?.clamp ?? 25);
  setStockInputs({
    diameter: st.diameter,
    bore: st.bore || 0,
    length: st.length,
    clamp,
    faceZ: st.faceZ ?? clampNum($('stockF').value, 0, 300, 0),
  });
  return true;
}

// ---------------------------------------------------------------- controle
function setStatus(s) {
  droDirty = true;
  const pill = $('statusState');
  pill.textContent = tr(`st_${s}`);
  pill.className = `pill ${s === 'reset' ? '' : s}`;
  ta.readOnly = s === 'run' || s === 'hold';
  if (s !== 'run') ui.turbo = false;
}

// Contornos do CYCLE95 chamados pelo nome (CYCLE95("CONT1", ...)): programas salvos do aluno
// com esse nome (CONT1, CONT1.SPF ou CONT1.MPF). Buscados a cada início, só os citados.
async function loadSubprograms(code) {
  const names = new Set([...code.matchAll(/CYCLE95\s*\(\s*"([^":]+)"/gi)].map((m) => m[1].trim().toUpperCase()));
  const subs = {};
  for (const name of names) {
    const p = app.mine.find((q) => q.name.toUpperCase().replace(/\.(SPF|MPF)$/, '') === name);
    if (!p) continue;
    try {
      subs[name] = (await api('GET', `/api/programs/${p.id}`)).code;
    } catch {
      /* sem acesso: o interpretador dá o alarme de contorno não encontrado */
    }
  }
  return subs;
}

function prepare(subprograms = {}) {
  clearMessages();
  lineMarks = new Map();
  const res = parseProgram(ta.value, {
    home: ui.home, dialect: app.settings.dialect || 'sinumerik', turret: app.turret, subprograms, stockFaceZ: app.stock?.faceZ ?? null,
  });
  ui.result = res;
  ui.lines = ta.value.split('\n');

  for (const w of res.warnings) {
    lineMarks.set(w.line, { cls: 'warn', fmt: () => formatMessage(app.lang, w) });
    msgCode(w, 'warn', w.line);
  }
  if (res.alarm) {
    const a = res.alarm;
    lineMarks.set(a.line, { cls: 'err', fmt: () => formatMessage(app.lang, a) });
    message(() => tr('S_WILL_ALARM', { msg: formatMessage(app.lang, a) }), 'err', a.line);
  }
  const s = res.stats;
  msgKey(
    'S_SUMMARY',
    { blocks: s.blocks, time: fmtTime(s.totalTime), tools: s.tools.map((n) => 'T' + n).join(', '), rpm: s.maxRpm },
    'ok'
  );
  updateGutter();
  scene.setPath(res.events);
  sim.load(res.events);
}

// "Peça pronta": só a peça fabricada (a última separada no corte, ou a que está na placa)
function showFinished(on) {
  scene.setFinished(on, on ? sim.parts.at(-1) || null : null);
  $('btnFinished').classList.toggle('on', on);
  if (on) msgKey('S_FINISHED', {}, 'info');
}

// ---------------------------------------------------------------- desenho técnico
// Peça desenhada: a última separada no corte ou, sem corte, a que está na placa
const drawingPart = () => sim.parts.at(-1) || sim.stock;

function drawingMeta() {
  const st = app.stock;
  const mat = materialOf(app.material).name;
  return {
    program: app.doc.name || '',
    student: $('drawingStudent').value.trim(),
    turma: $('drawingTurma').value.trim(),
    dims: $('drawingDims').value,
    date: new Date().toLocaleDateString(app.lang === 'pt' ? 'pt-BR' : 'en-GB'),
    material: mat[app.lang] || mat.pt,
    stock: st ? `Ø${fmtNum(st.diameter)}${st.bore ? `/${fmtNum(st.bore)}` : ''} × ${fmtNum(st.length + (st.clamp ?? 25))}` : '',
  };
}

function renderDrawing() {
  const sheet = drawingSheet(drawingPart(), drawingMeta(), tr);
  ui.drawing = sheet;
  $('drawingPreview').innerHTML = sheet ? sheet.svg : '';
  return sheet;
}

function openDrawing() {
  if (!$('drawingStudent').value) $('drawingStudent').value = store.get('drawingStudent') ?? app.user?.name ?? '';
  if (!$('drawingTurma').value) $('drawingTurma').value = store.get('drawingTurma') ?? '';
  $('drawingDims').value = store.get('drawingDims') ?? 'chain';
  if (!renderDrawing()) return msgKey('S_DRAWING_EMPTY', {}, 'warn');
  $('dlgDrawing').showModal();
}

const drawingFileName = () => (app.doc.name || tr('drawing_title')).replace(/[\\/:*?"<>|]+/g, '_');

// Impressão só da folha (A4 deitada, sem margem do navegador) num iframe escondido;
// "Salvar como PDF" na janela de impressão gera o arquivo
function printDrawing() {
  const sheet = renderDrawing();
  if (!sheet) return;
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  doc.open();
  doc.write(
    '<!doctype html><html><head><meta charset="utf-8"><title></title>' +
      '<style>@page{size:A4 landscape;margin:0}html,body{margin:0}svg{display:block;width:297mm;height:210mm}</style>' +
      `</head><body>${sheet.svg}</body></html>`
  );
  doc.close();
  doc.title = drawingFileName();
  const title = document.title;
  document.title = doc.title; // o Chrome sugere o nome do PDF pelo título
  const done = () => {
    document.title = title;
    setTimeout(() => frame.remove(), 1000);
  };
  frame.contentWindow.addEventListener('afterprint', done, { once: true });
  frame.contentWindow.focus();
  frame.contentWindow.print();
}

function downloadDrawingSvg() {
  const sheet = renderDrawing();
  if (!sheet) return;
  const url = URL.createObjectURL(new Blob([sheet.svg], { type: 'image/svg+xml' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${drawingFileName()}.svg`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function setView(view) {
  scene.frameView(view);
  document.querySelectorAll('[data-view]').forEach((b) => b.classList.toggle('on', b.dataset.view === scene.view));
}

// Volta a cena ao estado inicial (o Simulator já foi rebobinado)
function resetScene() {
  ui.alarmInfo = null;
  if (scene.finished) showFinished(false);
  $('btnFinished').classList.remove('on');
  scene.clearFalling();
  ui.edgeDz = 0;
  scene.setTool(sim.tool);
  scene.setToolPos(sim.pos.z, sim.pos.r);
  scene.setToolAlarm(false);
  scene.setProgress(0, 0);
  $('alarm').classList.add('hidden');
  highlightLine(-1);
}

async function cycleStart(turbo = false) {
  if (sim.status === 'run') {
    if (turbo) ui.turbo = true;
    return;
  }
  if (sim.status !== 'hold') {
    const subs = /CYCLE95\s*\(\s*"[^":]+"/i.test(ta.value) ? await loadSubprograms(ta.value) : {};
    // reset / fim / alarme -> reinicia o programa.
    // WORKPIECE no programa define a peça bruta (como no SinuTrain): aplica se mudou.
    const wp = stockFromProgram(ta.value);
    const changed = wp?.source === 'workpiece' && !sameStock(wp, readStockInputs().params);
    if (changed) {
      stockFromHeaderInputs(ta.value, false);
      if (!applyStock()) return;
    }
    prepare(subs);
    if (changed) announceWorkpiece(wp);
    resetScene();
  }
  sim.run();
  ui.turbo = turbo;
}

function feedHold() {
  sim.hold();
}

function doReset() {
  if (!scene.stock) return;
  sim.rewind();
  resetScene();
  if (ui.result) scene.setPath(ui.result.events);
}

function showAlarmBox(info) {
  const box = $('alarm');
  box.textContent = tr('S_ALARM_BOX', { n: info.line + 1, msg: info.fmt() });
  box.classList.remove('hidden');
}

// a = { code, params, line } vindo do Simulator (colisões) ou do interpretador
function raiseAlarm(a) {
  const fmt = () => formatMessage(app.lang, a);
  ui.alarmInfo = { fmt, line: a.line };
  scene.setToolAlarm(true);
  scene.setToolPos(sim.pos.z, sim.pos.r);
  showAlarmBox(ui.alarmInfo);
  lineMarks.set(a.line, { cls: 'err', fmt });
  updateGutter();
  highlightLine(a.line, true);
  message(fmt, 'err', a.line);
}

// ---------------------------------------------------------------- DRO
// Só escreve no DOM quando o texto muda (evita recalcular o layout a cada quadro)
function setText(id, text) {
  const el = $(id);
  const v = String(text);
  if (el.textContent !== v) el.textContent = v;
}

function updateDRO() {
  setText('droX', (sim.pos.r * 2).toFixed(3));
  setText('droZ', sim.pos.z.toFixed(3));
  const st = sim.state;
  const ev = sim.events[Math.min(sim.idx, sim.events.length - 1)];
  setText('droS', Math.round(sim.status === 'run' || sim.status === 'hold' ? sim.rpm : 0));
  setText('droDir', sim.dir === 3 ? '↻ M3' : sim.dir === 4 ? '↺ M4' : 'M5');
  $('droDir').style.color = sim.dir ? 'var(--ok)' : 'var(--muted)';
  if (ev && ev.type === 'rapid' && sim.status === 'run') {
    setText('droF', tr('rapid'));
    setText('droFu', '');
  } else if (st) {
    setText('droF', st.feedPerRev ? st.F.toFixed(3) : Math.round(st.F));
    setText('droFu', st.feedPerRev ? 'mm/rot' : 'mm/min');
  }
  setText('droT', sim.tool);
  setText('droTn', toolName(app.turret[sim.tool], app.lang));
  if (st) {
    setText('droG', st.motion === 33 ? 'G33' : `G${st.motion}`);
    setText('droMode', `${st.abs ? 'G90' : 'G91'} ${st.feedPerRev ? 'G95' : 'G94'} ${st.css ? `G96 ${st.Vc}m/min` : 'G97'}${st.tnrc ? ` G${st.tnrc}` : ''}`);
  }
  setText('statusTime', `${fmtTime(sim.elapsed)} / ${fmtTime(ui.result?.stats.totalTime)}`);
}

// ---------------------------------------------------------------- placa de vídeo / quadros por segundo
// Etiqueta no canto da vista: mostra se o 3D usa a placa de vídeo ou software (CPU)
function updateGlInfo() {
  const info = scene.rendererInfo();
  $('glInfo').classList.toggle('sw', info.software);
  $('glKind').textContent = tr(info.software ? 'gl_sw' : 'gl_hw');
  $('glName').textContent = info.name;
  $('glInfo').title = tr('gl_help', { name: info.name });
}

let lastRenders = 0;
function updateFps() {
  const n = scene.renders || 0;
  $('fps').textContent = n - lastRenders; // desenhos no último segundo (0 = parado, sem gastar)
  lastRenders = n;
}

// ---------------------------------------------------------------- laço
let last = performance.now();
let droDirty = true; // mostrador só é atualizado quando algo muda
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (sim.status === 'run') {
    // "até o fim": sem limite de tempo de máquina, mas no máximo 30 ms por quadro
    if (ui.turbo) sim.advance(Infinity, 30);
    else sim.advance(dt * ui.speed);
    scene.setToolPos(sim.pos.z, sim.pos.r);
    if (sim.events.length) scene.setProgress(sim.idx, sim.k);
    // giro da torre: a fração já passada da troca de ferramenta (1 fora dela)
    const cur = sim.events[sim.idx];
    scene.setTurretProgress(cur?.type === 'toolchange' && cur.duration ? sim.t / cur.duration : 1);
    if (sim.chipAcc > 0 && !ui.turbo) {
      scene.spawnChips(sim.pos.z, sim.pos.r, Math.min(12, 1 + Math.floor(sim.chipAcc * 3)));
    }
    sim.chipAcc = 0;
  }
  const spinning = sim.status === 'run' || sim.status === 'hold';
  scene.updateSpindle(spinning ? sim.rpm : 0, spinning ? sim.dir : 0, dt);
  scene.render(dt);
  if (sim.status === 'run' || droDirty) {
    updateDRO();
    droDirty = sim.status === 'run';
  }
  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------- conta
async function logout() {
  saveDraft();
  await api('POST', '/api/auth/logout', {}).catch(() => {});
  location.href = '/login.html';
}

function openPasswordDialog() {
  $('pwCurrent').value = '';
  $('pwNext').value = '';
  $('pwError').textContent = '';
  $('dlgPassword').showModal();
}

$('formPassword').onsubmit = async (e) => {
  e.preventDefault();
  try {
    await api('POST', '/api/auth/password', { current: $('pwCurrent').value, next: $('pwNext').value });
    $('dlgPassword').close();
    msgKey('password_changed', {}, 'ok');
  } catch (ex) {
    $('pwError').textContent = ex.code === 'login_failed' ? tr('login_failed') : errorText(ex);
  }
};
$('pwCancel').onclick = () => $('dlgPassword').close();

// ---------------------------------------------------------------- eventos de UI
$('btnStart').onclick = () => cycleStart(false);
$('btnHold').onclick = feedHold;
$('btnReset').onclick = doReset;
$('btnFinish').onclick = () => cycleStart(true);
$('btnSingle').onclick = () => {
  sim.single = !sim.single;
  $('btnSingle').classList.toggle('on', sim.single);
};
$('btnOpen').onclick = openSelected;
$('btnNew').onclick = newProgram;
$('btnSave').onclick = () => saveProgram(false);
$('btnSaveAs').onclick = () => saveProgram(true);
$('btnDelete').onclick = deleteProgram;
$('btnSubmit').onclick = openSubmitDialog;
$('btnLogout').onclick = logout;
$('btnPassword').onclick = openPasswordDialog;
$('langSelect').onchange = (e) => {
  setLang(e.target.value);
  saveSettings({ lang: app.lang });
};
$('dialectSelect').onchange = (e) => saveSettings({ dialect: e.target.value });
$('stockMaterial').onchange = (e) => applyMaterial(e.target.value);
$('btnStockDlg').onclick = () => {
  setStockInputs(app.stock || readStockInputs().params); // descarta o que não foi aplicado
  $('dlgStock').showModal();
};
$('btnTurretDlg').onclick = () => $('dlgTurret').showModal();
cycleDlg = initCycleDialog({
  ta,
  lang: () => app.lang,
  tr: (key, params) => tr(key, params),
  changed: (line) => {
    ta.dispatchEvent(new Event('input'));
    selectLine(line);
  },
});
$('btnCycleDlg').onclick = () => cycleDlg.open();
$('stockClose').onclick = () => $('dlgStock').close();
$('turretClose').onclick = () => $('dlgTurret').close();
$('turretSide').onchange = (e) => applyTurretSide(e.target.value);
$('btnApplyStock').onclick = () => {
  if (sim.status === 'run' || sim.status === 'hold') return msgKey('S_STOCK_BUSY', {}, 'warn');
  if (applyStock()) $('dlgStock').close();
};
$('speed').oninput = (e) => {
  const i = Number(e.target.value);
  ui.speed = SPEEDS[i];
  $('speedVal').textContent = `${ui.speed}×`;
  saveSettings({ speed: i });
};
$('chkPath').onchange = (e) => {
  scene.setShowPath(e.target.checked);
  saveSettings({ showPath: e.target.checked });
};
$('chkRulers').onchange = (e) => {
  rulers.setEnabled(e.target.checked);
  saveSettings({ rulers: e.target.checked });
};
for (const id of ['stockD', 'stockDi', 'stockT', 'stockB', 'stockF']) $(id).addEventListener('input', updateStockInfo);
$('chkTurret').onchange = (e) => {
  scene.setFullTurret(e.target.checked);
  saveSettings({ fullTurret: e.target.checked });
};
$('chkSection').onchange = (e) => {
  scene.setSection(e.target.checked);
  saveSettings({ section: e.target.checked });
};
document.querySelectorAll('[data-view]').forEach((b) => (b.onclick = () => setView(b.dataset.view)));
$('btnFinished').onclick = () => showFinished(!scene.finished);
$('btnDrawing').onclick = openDrawing;
$('drawingClose').onclick = () => $('dlgDrawing').close();
$('drawingPrint').onclick = printDrawing;
$('drawingSvg').onclick = downloadDrawingSvg;
$('drawingDims').addEventListener('change', (e) => {
  store.set('drawingDims', e.target.value);
  renderDrawing();
});
for (const id of ['drawingStudent', 'drawingTurma']) {
  $(id).addEventListener('input', (e) => {
    store.set(id, e.target.value);
    renderDrawing();
  });
}

// ---------------------------------------------------------------- início
(async function init() {
  applyI18n(app.lang);
  let me;
  try {
    me = await api('GET', '/api/auth/me');
  } catch {
    return; // api() já redirecionou para o login
  }
  app.user = me.user;
  $('userName').textContent = app.user.name;
  $('linkAdmin').classList.toggle('hidden', !app.user.isAdmin);

  app.settings = await api('GET', '/api/settings').catch(() => ({}));
  const s = app.settings;
  if (s.stock) setStockInputs(s.stock);
  applyMaterial(s.material, false);
  applyTurretSide(s.turretSide, false);
  // quem nunca mexeu na torre de 8 posições (padrão antigo) passa ao magazine do SinuTrain
  if (s.turret && !isLegacyDefault(s.turret)) {
    app.turretCfg = sanitizeTurret(s.turret);
    app.turret = buildTurret(app.turretCfg);
    scene.setTurret(app.turret);
    sim.setTurret(app.turret);
  }
  if (s.dialect) $('dialectSelect').value = s.dialect;
  const speedIdx = Number.isInteger(s.speed) ? Math.min(SPEEDS.length - 1, s.speed) : 3;
  ui.speed = SPEEDS[speedIdx];
  $('speed').value = speedIdx;
  $('speedVal').textContent = `${ui.speed}×`;
  $('chkPath').checked = s.showPath ?? true;
  $('chkSection').checked = s.section ?? false;
  scene.setShowPath($('chkPath').checked);
  scene.setSection($('chkSection').checked);
  $('chkTurret').checked = s.fullTurret ?? false;
  scene.setFullTurret($('chkTurret').checked);
  $('chkRulers').checked = s.rulers ?? true;
  rulers.setEnabled($('chkRulers').checked);
  setLang(LANGS.includes(s.lang) ? s.lang : app.lang);

  await refreshPrograms();

  const draft = store.get(draftKey());
  if (draft && typeof draft.code === 'string') {
    app.doc = draft.doc || { kind: 'new', id: null, name: '', savedCode: '' };
    ta.value = draft.code;
    updateGutter();
    renderProgramSelect();
    if (!applySetup(draft.setup)) applyStock();
    updateDocTitle();
    msgKey('S_RESTORED', {}, 'info');
  } else {
    applyStock();
    const first = app.examples.find((n) => n.startsWith('02_')) || app.examples[0];
    if (first) {
      $('programSelect').value = `ex:${first}`;
      await openSelected();
    }
  }
  setStatus('reset');
  if (scene.isSoftwareRendering()) msgKey('S_SOFTWARE_GL', {}, 'warn'); // a cena já entrou no modo econômico
  updateGlInfo();
  setInterval(updateFps, 1000);
  requestAnimationFrame(frame);
})();
