// Torre completa (opção "Torre completa" na vista 3D): disco com eixo paralelo ao Z, como a
// torre de 8 posições da máquina da escola, com todas as ferramentas montadas. Na troca de
// ferramenta o disco gira até a nova posição (tempo da troca no programa: 1,5 s).
//
// Só aparência: o corte e as colisões continuam usando só a ferramenta ativa.
//
// Coordenadas do plano de trabalho (como a ferramenta em scene.js): x = Z da máquina,
// y = raio (para fora da peça), z = fora do plano. O grupo fica na ponta da ferramenta ativa.
//
// Montagem (simplificada):
//  - externas: a haste sobe radialmente até a borda do disco (presas na periferia);
//  - brocas, barras e ferramentas internas: axiais, numa bucha presa na face do disco,
//    com o eixo da ferramenta a R − 22 mm do eixo da torre.
// Cada ferramenta tem a sua distância até o eixo da torre (como os corretores da máquina):
// na troca o disco também se desloca, junto com o giro.

import * as THREE from 'three';

const THICK = 36; // espessura do disco (mm, ao longo de Z)
const SHANK = 30; // haste das ferramentas externas até a borda do disco
const AXIAL_IN = 22; // eixo das ferramentas axiais: R − isto
const smooth = (p) => p * p * (3 - 2 * p);

export class FullTurret {
  constructor(holderMat) {
    this.holderMat = holderMat;
    this.group = new THREE.Group(); // na ponta da ferramenta ativa
    this.mount = new THREE.Group(); // centro da torre (desloca na troca)
    this.rotor = new THREE.Group(); // gira com o disco
    this.group.add(this.mount);
    this.mount.add(this.rotor);
    this.bodyMat = new THREE.MeshStandardMaterial({ color: 0x8a939e, metalness: 0.45, roughness: 0.45 });
    this.housingMat = new THREE.MeshStandardMaterial({ color: 0xb9c0c8, metalness: 0.2, roughness: 0.6 });
    this.tools = {}; // id → { offset: Vector2 (ponta → centro), angle, insertMat }
    this.anim = null;
    this.active = null;
  }

  /** Posições do disco: 8 (torre da escola), ou 16 se alguma ferramenta estiver além da 8ª. */
  static stationsFor(turret) {
    return Object.keys(turret).some((k) => Number(k) > 8) ? 16 : 8;
  }

  dispose() {
    this.group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material && o.material !== this.holderMat && o.material !== this.bodyMat && o.material !== this.housingMat) o.material.dispose();
    });
  }

  /** (Re)monta o disco com as ferramentas da torre { posição: ferramenta }. */
  build(turret) {
    this.dispose();
    this.mount.clear();
    this.rotor = new THREE.Group();
    this.mount.add(this.rotor);
    this.tools = {};
    const N = FullTurret.stationsFor(turret);
    this.N = N;
    const R = N <= 8 ? 55 : 85; // ~35–43 mm entre posições na borda
    this.R = R;

    // disco e cubo
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(R, R, THICK, 48), this.bodyMat);
    disc.rotation.z = Math.PI / 2; // eixo do cilindro (y) → x
    this.rotor.add(disc);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.35, R * 0.35, THICK + 6, 24), this.bodyMat);
    hub.rotation.z = Math.PI / 2;
    this.rotor.add(hub);
    // carcaça atrás do disco (não gira)
    const housing = new THREE.Mesh(new THREE.BoxGeometry(60, R * 1.4, R * 1.5), this.housingMat);
    housing.position.set(THICK / 2 + 30, R * 0.3, 0);
    this.mount.add(housing);

    for (let s = 1; s <= N; s++) {
      const station = new THREE.Group();
      const angle = ((s - 1) * 2 * Math.PI) / N;
      station.rotation.x = angle;
      this.rotor.add(station);
      const t = turret[s];
      if (!t) {
        // posição vazia: só o encaixe na borda
        const pocket = new THREE.Mesh(new THREE.BoxGeometry(THICK * 0.7, 8, 22), this.holderMat);
        pocket.position.set(0, -R - 3, 0);
        station.add(pocket);
        continue;
      }
      const { mesh, offset, insertMat } = this.toolMesh(t, R);
      // a ponta da ferramenta fica em −offset a partir do centro do disco
      mesh.position.set(-offset.x, -offset.y, 0);
      station.add(mesh);
      this.tools[s] = { offset, angle, insertMat };
    }
    if (this.active) this.setActive(this.active.id, this.active.edgeDz, false);
  }

  // malha de uma ferramenta (ponta na origem) e o vetor ponta → centro do disco
  toolMesh(t, R) {
    const g = new THREE.Group();
    const shape = new THREE.Shape(t.insert.map(([z, x]) => new THREE.Vector2(z, x)));
    const insGeo = new THREE.ExtrudeGeometry(shape, { depth: 5, bevelEnabled: false });
    insGeo.translate(0, 0, -2.5);
    const insertMat = new THREE.MeshStandardMaterial({ color: t.color, metalness: 0.7, roughness: 0.3 });
    g.add(new THREE.Mesh(insGeo, insertMat));
    const h = t.holder;
    let offset;
    if (t.kind === 'external') {
      const top = h.x0 + SHANK;
      const shank = new THREE.Mesh(new THREE.BoxGeometry(h.z1 - h.z0, top - h.x0, 20), this.holderMat);
      shank.position.set((h.z0 + h.z1) / 2, (h.x0 + top) / 2, -2);
      // grampo na borda do disco
      const clamp = new THREE.Mesh(new THREE.BoxGeometry(THICK * 0.8, 8, 30), this.holderMat);
      clamp.position.set((h.z0 + h.z1) / 2, top + 2, -2);
      g.add(shank, clamp);
      offset = new THREE.Vector2((h.z0 + h.z1) / 2, top + R);
    } else {
      // axial: a bucha (o suporte do catálogo) encosta na face do disco
      const sleeve = new THREE.Mesh(new THREE.BoxGeometry(h.z1 - h.z0, h.x1 - h.x0, 22), this.holderMat);
      sleeve.position.set((h.z0 + h.z1) / 2, (h.x0 + h.x1) / 2, -2);
      g.add(sleeve);
      offset = new THREE.Vector2(h.z1 + THICK / 2, R - AXIAL_IN);
    }
    return { mesh: g, offset, insertMat };
  }

  /**
   * Ferramenta ativa: a posição `id` vira para baixo (para a peça). animate: começa um giro
   * a partir da posição atual (o progresso vem de setProgress); senão vai direto.
   */
  setActive(id, edgeDz = 0, animate = false) {
    const tool = this.tools[id];
    const toAngle = tool ? -tool.angle : this.rotor.rotation.x;
    const toOff = tool ? tool.offset.clone() : new THREE.Vector2(0, this.R + 40);
    const target = { angle: toAngle, off: toOff, edgeDz };
    if (animate && this.current) {
      // gira pelo caminho mais curto
      let a = target.angle;
      const from = this.current.angle;
      while (a - from > Math.PI) a -= 2 * Math.PI;
      while (a - from < -Math.PI) a += 2 * Math.PI;
      target.angle = a;
      this.anim = { from: { ...this.current, off: this.current.off.clone() }, to: target };
      this.apply(this.anim.from);
    } else {
      this.anim = null;
      this.apply(target);
    }
    this.active = { id, edgeDz };
  }

  /** Progresso do giro (0…1) durante a troca. */
  setProgress(p) {
    if (!this.anim) return false;
    const k = smooth(Math.min(1, Math.max(0, p)));
    const { from, to } = this.anim;
    this.apply({
      angle: from.angle + (to.angle - from.angle) * k,
      off: from.off.clone().lerp(to.off, k),
      edgeDz: from.edgeDz + (to.edgeDz - from.edgeDz) * k,
    });
    if (p >= 1) this.anim = null;
    return true;
  }

  apply(st) {
    this.current = { angle: st.angle, off: st.off.clone(), edgeDz: st.edgeDz };
    this.rotor.rotation.x = st.angle;
    this.mount.position.set(st.off.x + st.edgeDz, st.off.y, 0);
  }

  setAlarm(on) {
    const t = this.active && this.tools[this.active.id];
    for (const x of Object.values(this.tools)) x.insertMat.emissive.setHex(on && x === t ? 0xaa0000 : 0x000000);
  }
}
