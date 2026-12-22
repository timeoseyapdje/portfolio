// Les objets du monde, tous modelés en code. Chacun est un groupe posé sur y = 0, face à +z.
// Un objet peut définir agir(t, a) : t en secondes, a va de 1 à 0 après un clic.
import * as THREE from 'three';
import { RoundedBoxGeometry } from './vendor/RoundedBoxGeometry.js';

export const NOIR = '#111113';
const ROUGE = '#E3122B';
export const PIXEL = '#FF1F8F';
const cache = new Map();
export const mat = (couleur, o = {}) => {
  const cle = couleur + JSON.stringify(o);
  if (!cache.has(cle)) cache.set(cle, new THREE.MeshStandardMaterial({ color: couleur, roughness: 0.55, metalness: 0, ...o }));
  return cache.get(cle);
};
const METAL = { metalness: 0.85, roughness: 0.25 };
const pose = (geo, m, [x = 0, y = 0, z = 0] = [], [rx = 0, ry = 0, rz = 0] = []) => {
  const o = new THREE.Mesh(geo, typeof m === 'string' ? mat(m) : m);
  o.position.set(x, y, z); o.rotation.set(rx, ry, rz);
  o.castShadow = o.receiveShadow = true;
  return o;
};
const bloc = (l, H, p, m, pos, rot, r = 0.06) => pose(new RoundedBoxGeometry(l, H, p, 4, Math.min(r, l / 2.01, H / 2.01, p / 2.01)), m, pos, rot);
const cyl = (r1, r2, H, m, pos, rot, n = 40) => pose(new THREE.CylinderGeometry(r1, r2, H, n), m, pos, rot);
const boule = (r, m, pos) => pose(new THREE.SphereGeometry(r, 28, 20), m, pos);
const tore = (R, r, m, pos, rot, arc = Math.PI * 2) => pose(new THREE.TorusGeometry(R, r, 16, 56, arc), m, pos, rot);
const tube = (pts, r, m) => pose(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), 90, r, 12), m);
const groupe = (...e) => { const g = new THREE.Group(); if (e.length) g.add(...e); return g; };
const toile = (l, H, dessin) => {
  const c = Object.assign(document.createElement('canvas'), { width: l, height: H });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const x = c.getContext('2d'); const tracer = () => { dessin(x, l, H); t.needsUpdate = true; };
  tracer(); document.fonts?.load('900 40px Anybody').then(tracer, () => {});
  return t;
};
const ecrit = (x, texte, taille, cx, cy, couleur = '#fff') => {
  x.fillStyle = couleur; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = `900 ${taille}px Anybody, sans-serif`; x.fillText(texte, cx, cy);
};
const plan = (l, H, t, pos, rot) => pose(new THREE.PlaneGeometry(l, H), new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 }), pos, rot);

/* Portrait du logo : une lettre par pixel (# noir, o blanc). */
export const PORTRAIT = `
......#######......
.....#########.....
....###########....
....###########....
....###ooooo###....
....##ooooooo##....
....###########....
....##oo#o#oo##....
....##oo#o#oo##....
.....####o####.....
.....#ooooooo#.....
......#ooooo#......
.......#####.......
.......#ooo#.......
....####ooo#####...
..###############..
.#################.
###################`.trim().split('\n');

const cubes = (liste, taille) => {
  const m = new THREE.InstancedMesh(new THREE.BoxGeometry(taille, taille, taille), new THREE.MeshStandardMaterial({ roughness: 0.6 }), liste.length);
  const M = new THREE.Matrix4(); const C = new THREE.Color();
  liste.forEach(([x, y, z, c], i) => { m.setMatrixAt(i, M.makeTranslation(x * taille, y * taille, z * taille)); m.setColorAt(i, C.set(c)); });
  m.castShadow = m.receiveShadow = true;
  return m;
};

/* Son masque : r rouge, w blanc, # noir. Même silhouette que la tête. */
const MASQUE = `
......###r###......
.....r###r###r.....
....##r##r##r##....
....###r#r#r###....
....r##rrrrr##r....
....ww###r###ww....
....#www#r#www#....
....##ww#r#ww##....
....r##rrrrr##r....
.....#r##r##r#.....
.....##r#r#r##.....
......##rrr##......
.......##r##.......`.trim().split('\n');

/* ---------- Timéo, en pixels, version tisseur de toile ---------- */
export function personnage() {
  const T = 0.066; const tete = [];
  const lignes = PORTRAIT.slice(0, 13);
  lignes.forEach((l, j) => {
    const a = l.search(/[#o]/); const b = l.length - 1 - [...l].reverse().join('').search(/[#o]/);
    for (let z = 0; z < 9; z++) for (let i = a; i <= b; i++) {
      if (z > 0 && z < 8 && i > a && i < b && j > 0 && j < 12) continue; // intérieur invisible
      if (z === 8 && (i === a || i === b)) continue;
      let c = l[i] === 'o' ? '#ffffff' : NOIR;
      if (z > 0 && j > 9) c = '#ffffff';
      if (z > 0 && j <= 9) c = z < 3 && j > 5 ? (j === 6 ? NOIR : '#ffffff') : NOIR;
      if (z === 0 && j > 9) c = '#ffffff';
      tete.push([i - 9, 12 - j, 4 - z, c]);
    }
  });
  const T1 = groupe(cubes(tete, T)); T1.position.y = 1.02;
  const oeil = () => pose(new THREE.BoxGeometry(T, T, T * 0.4), NOIR, [0, 0, 4.4 * T]);
  const g1 = oeil(); const g2 = oeil(); const yeux = groupe(g1, g2);
  g1.position.set(-2.5 * T, 4.5 * T, 4.45 * T); g2.position.set(2.5 * T, 4.5 * T, 4.45 * T); T1.add(yeux);
  // Le masque : mêmes cubes que la tête, un peu plus grands, posés de haut en bas.
  const peau = []; MASQUE.forEach((l, j) => {
    const a = l.search(/[^.]/); const b = 18 - a;
    for (let z = 0; z < 9; z++) for (let i = a; i <= b; i++) {
      if (z > 0 && z < 8 && i > a && i < b && j > 0 && j < 12) continue;
      if (z === 8 && (i === a || i === b)) continue;
      const c = z === 0 ? { r: ROUGE, w: '#ffffff' }[l[i]] || NOIR : i === 9 || j === 4 || j === 8 || (z === 4 && j < 11) ? ROUGE : NOIR;
      peau.push([i - 9, 12 - j, 4 - z, c]);
    }
  });
  const masque = cubes(peau, T); masque.scale.setScalar(1.06); masque.position.y = -0.02; masque.frustumCulled = false; T1.add(masque);

  // Combinaison à toile, veste ouverte, capuche rouge et casque autour du cou.
  const VESTE = '#3b3b46'; const P = 0.03; const embleme = [];
  ['.r.....r.', 'r..r.r..r', '.r..r..r.', '..rrrrr..', '.r.rrr.r.', 'r...r...r', '.r.....r.'].forEach((l, y) => [...l].forEach((k, x) => { if (k === 'r') embleme.push([x - 4, 6 - y, 0, ROUGE]); }));
  const araignee = cubes(embleme, P); araignee.position.set(0, 0.66, 0.185);
  const corps = groupe(bloc(0.6, 0.56, 0.34, NOIR, [0, 0.7, 0], [], 0.05), araignee,
    ...[-1, 1].map((c) => bloc(0.17, 0.52, 0.42, VESTE, [c * 0.25, 0.71, 0], [], 0.04)), bloc(0.62, 0.5, 0.08, VESTE, [0, 0.71, -0.19], [], 0.03),
    bloc(0.56, 0.2, 0.16, ROUGE, [0, 0.94, -0.24], [0.25, 0, 0], 0.06), bloc(0.62, 0.05, 0.36, ROUGE, [0, 0.44, 0], [], 0.02),
    tore(0.23, 0.032, '#f4f4f6', [0, 0.99, 0.02], [Math.PI / 2 - 0.25, 0, 0]), ...[-1, 1].map((c) => cyl(0.085, 0.085, 0.09, ROUGE, [c * 0.2, 0.93, 0.2], [Math.PI / 2, 0, c * 0.4], 20)));
  const membre = (x, y, H, l, couleur, ...bouts) => { const g = groupe(bloc(l, H, l, couleur, [0, -H / 2, 0], [], 0.03), ...bouts); g.position.set(x, y, 0); return g; };
  const jambe = (x) => membre(x, 0.44, 0.34, 0.22, NOIR, bloc(0.23, 0.03, 0.23, ROUGE, [0, -0.2, 0], [], 0.01), bloc(0.25, 0.11, 0.37, ROUGE, [0, -0.36, 0.06], [], 0.04), bloc(0.26, 0.05, 0.39, '#ffffff', [0, -0.415, 0.06], [], 0.02));
  const bras = (x) => membre(x, 0.95, 0.38, 0.17, VESTE, bloc(0.175, 0.04, 0.175, ROUGE, [0, -0.37, 0], [], 0.01), bloc(0.15, 0.1, 0.15, NOIR, [0, -0.43, 0], [], 0.03), bloc(0.15, 0.05, 0.15, ROUGE, [0, -0.5, 0], [], 0.02));
  const jg = jambe(-0.16); const jd = jambe(0.16); const bg = bras(-0.4); const bd = bras(0.4);
  const main = new THREE.Object3D(); main.position.y = -0.52; bd.add(main);

  // L'ordinateur : le capot, tourné vers le visiteur, porte son logo.
  const capot = groupe(bloc(0.62, 0.42, 0.03, '#24242b', [0, 0.21, 0], [], 0.02), plan(0.4, 0.2, toile(256, 128, (x, l, H) => { x.fillStyle = '#24242b'; x.fillRect(0, 0, l, H); ecrit(x, '</>', 92, l / 2, H * 0.52, '#FF3B52'); }), [0, 0.21, 0.018]));
  capot.position.set(0, 0, 0.2); capot.rotation.x = 0.3;
  const ordi = groupe(bloc(0.62, 0.03, 0.4, '#5a5a66', [0, 0, 0], [], 0.01), capot); ordi.position.set(0, 0.62, 0.52); ordi.visible = false;

  const g = groupe(T1, corps, jg, jd, bg, bd, ordi);
  // La couronne : un cube par pixel retrouvé, dorée quand elle est complète.
  const couronne = groupe(); couronne.position.y = 13.6 * T; T1.add(couronne);
  g.userData = {
    main,
    coiffer(n, total) {
      couronne.clear(); const m = mat(n === total ? '#FFC21A' : PIXEL, n === total ? { metalness: 0.5, roughness: 0.3 } : {});
      for (let i = 0; i < n; i++) { const t = Math.PI / 2 + ((i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.PI * 2) / total; couronne.add(bloc(0.15, 0.17, 0.15, m, [Math.cos(t) * 0.36, i % 2 ? 0.02 : 0.08, Math.sin(t) * 0.24], [], 0.015)); }
    },
    masquer(f) { masque.count = Math.round(peau.length * f); masque.visible = f > 0; yeux.visible = f < 0.6; },
    /* force : marche ; salut : bras levé ; code : tape sur l'ordinateur ; vol : suspendu à la toile */
    marcher(t, phase, force, regard, salut, code, vol) {
      const s = Math.sin(phase) * force * (1 - vol); const frappe = Math.sin(t * 17) * 0.07 * code;
      jg.rotation.x = s * 0.9 - vol * 1.15; jd.rotation.x = -s * 0.9 - vol * 0.35; bg.rotation.x = -s * 0.8 * (1 - code) - code * (1.05 + frappe) + vol * 0.7;
      bd.rotation.x = s * 0.8 * (1 - salut) * (1 - code) - code * (1.05 - frappe) * (1 - salut); bd.rotation.z = salut * (2.55 + Math.sin(t * 7) * 0.25 * (1 - vol)) - code * 0.25 * (1 - salut); bg.rotation.z = code * 0.25;
      ordi.visible = code > 0.05; ordi.scale.setScalar(Math.max(0.01, code)); capot.rotation.x = 0.3 + (1 - code) * -1.6;
      corps.position.y = Math.abs(Math.cos(phase)) * 0.05 * force; T1.position.y = 1.02 + corps.position.y;
      T1.rotation.y = regard.x * 0.5 * (1 - code * 0.6); T1.rotation.x = -regard.y * 0.25 + code * 0.14;
      yeux.position.set(Math.round(regard.x * 0.9) * T * 0.5, Math.round(regard.y * 0.9) * T * 0.5, 0);
    },
  };
  return g;
}

/* ---------- Le dossier CODE du logo ---------- */
const formeDossier = (l, H, onglet) => {
  const s = new THREE.Shape(); const r = 0.16;
  s.moveTo(r, 0); s.lineTo(l - r, 0); s.quadraticCurveTo(l, 0, l, r);
  if (onglet) { s.lineTo(l, H - r); s.quadraticCurveTo(l, H, l - r, H); s.lineTo(l * 0.46, H); s.lineTo(l * 0.38, H + 0.32); s.lineTo(r, H + 0.32); s.quadraticCurveTo(0, H + 0.32, 0, H + 0.32 - r); }
  else { s.lineTo(l, H - r); s.quadraticCurveTo(l, H, l - r, H); s.lineTo(r, H); s.quadraticCurveTo(0, H, 0, H - r); }
  s.lineTo(0, r); s.quadraticCurveTo(0, 0, r, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 3 });
  g.translate(-l / 2, 0, 0); return g;
};
function classeur(couleur, devant, feuilles) {
  const dos = pose(formeDossier(3.1, 2.15, true), couleur, [0, 0.02, -0.3]);
  const face = groupe(pose(formeDossier(3.1, 1.95, false), couleur), devant); face.position.set(0, 0.02, 0.12); face.rotation.x = 0.14;
  const papiers = feuilles.map((c, i) => bloc(2.6, 2, 0.03, c, [(i - (feuilles.length - 1) / 2) * 0.16, 1.2 + i * 0.03, -0.18 + i * 0.07], [0, 0, (i - 1.5) * -0.035], 0.02));
  const g = groupe(dos, face, ...papiers);
  g.userData.agir = (t, a) => {
    face.rotation.x = 0.14 + Math.sin(a * Math.PI) * 0.75;
    papiers.forEach((p, i) => { p.position.y = 1.2 + i * 0.03 + Math.sin(Math.min(1, a * 1.1) * Math.PI) * (0.35 + i * 0.16); });
  };
  return g;
}
function dossier(couleurs = []) {
  const px = []; const T = 0.058;
  PORTRAIT.forEach((l, j) => [...l].forEach((k, i) => px.push([i - 9, 17 - j, k === '#' ? 0 : 0.55, k === '#' ? NOIR : '#ffffff'])));
  const relief = cubes(px, T); relief.position.set(0, 0.66, 0.1);
  const mot = plan(1.5, 0.42, toile(512, 143, (x, l, H) => { x.fillStyle = NOIR; x.fillRect(0, 0, l, H); ecrit(x, 'CODE', 128, l / 2, H * 0.55); }), [0, 0.34, 0.085]);
  return classeur(NOIR, groupe(relief, mot), couleurs.slice(0, 5));
}
const chemise = (couleur) => classeur('#ffffff', bloc(1.5, 0.5, 0.03, couleur, [0, 1.1, 0.09], [], 0.02), ['#f4f4f4', '#e2e2e2', '#ffffff']);

/* ---------- AkwaOne : l'étal de marché ---------- */
function etal() {
  const g = groupe(
    bloc(3, 0.14, 1.2, '#8a4f2a', [0, 0.95, 0.1]), bloc(2.85, 0.85, 1, '#146B4F', [0, 0.45, 0.05]),
    ...[-1.38, 1.38].map((x) => cyl(0.05, 0.05, 2.7, '#8a4f2a', [x, 1.35, -0.4])), ...[-1.38, 1.38].map((x) => cyl(0.045, 0.045, 2.35, '#8a4f2a', [x, 1.17, 0.62])),
  );
  // motif du site : triangles, carrés, cercles
  ['#D94F2B', '#F2B94E', '#fff', '#D94F2B', '#F2B94E'].forEach((c, i) => {
    const m = i % 3 === 0 ? pose(new THREE.CylinderGeometry(0.2, 0.2, 0.04, 3), c, [-1.12 + i * 0.56, 0.42, 0.57], [Math.PI / 2, 0, 0]) : i % 3 === 1 ? bloc(0.3, 0.3, 0.05, c, [-1.12 + i * 0.56, 0.45, 0.56], [], 0.01) : cyl(0.17, 0.17, 0.05, c, [-1.12 + i * 0.56, 0.45, 0.56], [Math.PI / 2, 0, 0]);
    g.add(m);
  });
  for (let i = 0; i < 8; i++) {
    const c = i % 2 ? '#ffffff' : '#D94F2B'; const x = -1.4 + i * 0.4;
    g.add(bloc(0.4, 0.05, 1.5, c, [x, 2.56, 0.18], [0.3, 0, 0], 0.01));
    g.add(pose(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 24, 1, false, -Math.PI / 2, Math.PI), c, [x, 2.34, 0.9], [Math.PI / 2, 0, 0]));
  }
  const fruits = [];
  [['#F28C1E', -0.95], ['#5FA83B', 0], ['#C93A3A', 0.95]].forEach(([c, x0], k) => {
    g.add(bloc(0.82, 0.2, 0.8, '#c98f56', [x0, 1.1, 0.2], [0.12, 0, 0], 0.02));
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
      const f = boule(0.135, c, [x0 - 0.25 + i * 0.25, 1.27 + (2 - j) * 0.03, -0.05 + j * 0.25]); g.add(f); if (k === 0) fruits.push([f, f.position.clone(), i, j]);
    }
    const h = boule(0.135, c, [x0, 1.45, 0.18]); g.add(h); if (k === 0) fruits.push([h, h.position.clone(), 1, 1]);
  });
  g.userData.agir = (t, a) => fruits.forEach(([f, p, i, j], n) => {
    const u = Math.min(1, Math.max(0, (1 - a) * 1.5 - n * 0.05)); const s = a ? Math.sin(u * Math.PI) : 0;
    f.position.set(p.x + s * (i - 1.6) * 0.5, p.y + s * (0.75 + n * 0.05), p.z + s * 0.9);
  });
  return g;
}

/* ---------- Nkap : la calculatrice et ses pièces ---------- */
function calculatrice() {
  const c = groupe(bloc(1.75, 2.5, 0.42, '#17201b', [0, 1.25, 0], [], 0.16), bloc(1.5, 2.25, 0.1, '#24332b', [0, 1.25, 0.2], [], 0.08));
  const ecran = toile(512, 170, (x, l, H) => { x.fillStyle = '#c9f7d9'; x.fillRect(0, 0, l, H); x.fillStyle = '#0d3b22'; x.textAlign = 'right'; x.textBaseline = 'middle'; x.font = '900 92px Anybody, sans-serif'; x.fillText('19,25 %', l - 24, H / 2); });
  c.add(plan(1.3, 0.44, ecran, [0, 2, 0.265]));
  const touches = [];
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
    const k = bloc(0.27, 0.24, 0.13, i === 3 ? (j === 3 ? '#21c45d' : '#F2B94E') : '#f3f6f4', [-0.51 + i * 0.34, 1.44 - j * 0.32, 0.29], [], 0.05); touches.push(k); c.add(k);
  }
  const ticket = groupe(plan(0.95, 1.5, toile(300, 474, (x, l, H) => {
    x.fillStyle = '#fff'; x.fillRect(0, 0, l, H); ecrit(x, 'FACTURE', 42, l / 2, 50, '#111'); x.fillStyle = '#111';
    [110, 150, 190, 230].forEach((y, i) => { x.fillRect(24, y, 120 - i * 14, 12); x.fillRect(210, y, 66, 12); }); x.fillRect(24, 282, 252, 5); ecrit(x, 'PAYÉ', 66, l / 2, 370, '#159447');
  }), [0, 0, 0]));
  ticket.children[0].material.side = THREE.DoubleSide; ticket.position.set(0, 1.9, -0.05); c.add(ticket);
  c.position.set(-0.1, 0.02, 0); c.rotation.set(-0.12, 0.12, 0);
  const g = groupe(c); const or = mat('#FFC83D', METAL);
  [[1.25, 6, 0.35], [1.7, 3, -0.15], [1.45, 2, 0.95]].forEach(([x, n, z]) => { for (let i = 0; i < n; i++) g.add(cyl(0.3, 0.3, 0.1, or, [x + Math.sin(i * 7) * 0.025, 0.06 + i * 0.115, z + Math.cos(i * 5) * 0.025])); });
  g.add(cyl(0.3, 0.3, 0.1, or, [-1.35, 0.32, 0.45], [1.25, 0, 0.3]));
  // Le tableau de bord, avec des chiffres fictifs.
  const tableau = groupe(bloc(2.3, 1.6, 0.1, '#17201b', [0, 0, 0], [], 0.08), plan(2.12, 1.42, toile(848, 568, (x, l, H) => {
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, l, H); x.fillStyle = '#111113'; x.textAlign = 'left'; x.textBaseline = 'middle';
    x.font = '900 64px Anybody, sans-serif'; x.fillText('Trésorerie', 44, 76); x.font = '600 34px "Hanken Grotesk", sans-serif'; x.fillText('Exemple, chiffres fictifs', 46, 138);
    x.fillStyle = '#dfe5e1'; for (const y of [230, 330, 430]) x.fillRect(44, y, l - 88, 3); x.fillStyle = '#111113'; x.fillRect(44, 520, l - 88, 5);
  }), [0, 0, 0.056]));
  const barres = [0.32, 0.44, 0.38, 0.58, 0.66, 0.84].map((v, i) => { const b = groupe(bloc(0.2, v, 0.1, i === 5 ? '#F2B94E' : '#21c45d', [0, v / 2, 0], [], 0.02)); b.position.set(-0.82 + i * 0.33, -0.59, 0.1); tableau.add(b); return b; });
  tableau.position.set(1.5, 1.95, -0.75); tableau.rotation.set(-0.08, -0.22, 0); g.add(tableau, cyl(0.05, 0.05, 1.4, '#17201b', [1.5, 0.7, -0.85]), cyl(0.42, 0.46, 0.07, '#17201b', [1.5, 0.04, -0.85]));
  g.userData.agir = (t, a) => {
    barres.forEach((b, i) => { b.scale.y = a ? Math.max(0.02, 1 - (1 - Math.min(1, Math.max(0, (1 - a) * 2.2 - i * 0.17))) ** 3) : 1; });
    ticket.position.y = 1.9 + Math.sin(Math.min(1, a * 1.15) * Math.PI) * 1.25;
    touches.forEach((k, i) => { k.position.z = 0.29 - (a && Math.floor((1 - a) * 26) % 16 === (i * 7) % 16 ? 0.07 : 0); });
  };
  return g;
}

/* ---------- RS485 : la carte et le bus ---------- */
function carte() {
  const pcb = groupe(bloc(2.7, 0.1, 1.75, '#1d2a6b', [0, 0, 0], [], 0.05));
  const or = mat('#e8b84a', METAL); const gris = mat('#c4c8d0', METAL);
  pcb.add(bloc(0.95, 0.13, 0.8, gris, [-0.55, 0.12, 0], [], 0.03), bloc(0.42, 0.04, 0.8, '#15151a', [-1.22, 0.07, 0], [], 0.01), bloc(0.4, 0.14, 0.32, NOIR, [0.55, 0.12, -0.35], [], 0.03), bloc(0.3, 0.12, 0.28, NOIR, [0.45, 0.11, 0.35], [], 0.03), bloc(0.3, 0.16, 0.36, gris, [1.25, 0.13, -0.05], [], 0.04));
  const etiquette = plan(0.8, 0.3, toile(320, 120, (x, l, H) => { x.fillStyle = '#c4c8d0'; x.fillRect(0, 0, l, H); ecrit(x, 'ESP32', 72, l / 2, H / 2, '#111'); }), [-0.55, 0.188, 0], [-Math.PI / 2, 0, 0]); pcb.add(etiquette);
  for (let i = 0; i < 4; i++) pcb.add(pose(new THREE.TorusGeometry(0.001 + 0.07, 0.012, 6, 12), or, [-1.22, 0.1, -0.28 + i * 0.18], [Math.PI / 2, 0, 0]));
  for (const z of [-0.8, 0.8]) for (let i = 0; i < 14; i++) pcb.add(cyl(0.028, 0.028, 0.34, or, [-1.17 + i * 0.18, -0.05, z], [], 8));
  const leds = ['#ff3b30', '#34ff7a', '#ffd60a'].map((c, i) => { const m = new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.3 }); const l = boule(0.075, m, [0.9, 0.12, 0.2 + i * 0.22]); pcb.add(l); return l; });
  pcb.position.y = 1.55; pcb.rotation.set(0.75, -0.25, 0);
  const g = groupe(pcb); const points = [[0.85, 1.75, 0.1], [1.6, 2.1, 0.3], [2, 1.2, 0.4], [1.3, 0.3, 0.7], [0, 0.14, 0.95], [-1.4, 0.2, 0.8], [-1.95, 0.8, 0.2]];
  // paire torsadée
  const courbe = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  [['#D94F2B', 0], ['#ffffff', Math.PI]].forEach(([c, ph]) => {
    const pts = []; for (let i = 0; i <= 120; i++) { const p = courbe.getPoint(i / 120); const w = i * 0.55 + ph; pts.push([p.x + Math.cos(w) * 0.06, p.y + Math.sin(w) * 0.06, p.z + Math.cos(w) * 0.03]); }
    const m = pose(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), 300, 0.045, 8), c); g.add(m);
  });
  g.add(bloc(0.42, 0.55, 0.42, '#2f9e62', [-1.95, 1.05, 0.15], [], 0.05), cyl(0.07, 0.07, 0.04, gris, [-2.03, 1.33, 0.15]), cyl(0.07, 0.07, 0.04, gris, [-1.86, 1.33, 0.15]));
  const bits = Array.from({ length: 6 }, () => { const b = bloc(0.17, 0.17, 0.17, new THREE.MeshStandardMaterial({ color: '#fff37a', emissive: '#ffe600', emissiveIntensity: 0.9 }), [0, 0, 0], [], 0.03); b.visible = false; g.add(b); return b; });
  g.userData.agir = (t, a) => {
    leds.forEach((l, i) => { l.material.emissiveIntensity = a ? (Math.floor(t * 14 + i * 1.7) % 3 === 0 ? 2.4 : 0.2) : 0.35 + 0.35 * Math.sin(t * 2 + i * 2); });
    bits.forEach((b, i) => { const u = (1 - a) * 1.7 - i * 0.12; b.visible = a > 0 && u > 0 && u < 1; if (b.visible) { courbe.getPoint(u, b.position); b.rotation.set(t * 4, t * 3, 0); } });
  };
  return g;
}

/* ---------- TOEIC : le chronomètre ---------- */
function chrono() {
  const acier = mat('#dfe5f2', METAL); const c = groupe(
    cyl(1.15, 1.15, 0.4, '#2349b8', [0, 0, 0], [Math.PI / 2, 0, 0], 72), tore(1.13, 0.11, acier, [0, 0, 0.18]), tore(1.13, 0.08, acier, [0, 0, -0.18]),
    cyl(0.17, 0.17, 0.3, acier, [0, 1.3, 0]), cyl(0.24, 0.24, 0.2, '#D94F2B', [0, 1.52, 0]), tore(0.3, 0.05, acier, [0, 1.78, 0]),
    cyl(0.1, 0.1, 0.3, acier, [0.85, 0.98, 0], [0, 0, -0.72]), cyl(0.14, 0.14, 0.13, '#D94F2B', [0.97, 1.11, 0], [0, 0, -0.72]),
  );
  const cadran = pose(new THREE.CircleGeometry(1.06, 72), new THREE.MeshStandardMaterial({ roughness: 0.6, map: toile(768, 768, (x, l) => {
    x.fillStyle = '#fff'; x.fillRect(0, 0, l, l); x.save(); x.translate(l / 2, l / 2);
    for (let i = 0; i < 60; i++) { x.fillStyle = '#111'; x.fillRect(i % 5 ? -3 : -8, -l / 2 + 26, i % 5 ? 6 : 16, i % 5 ? 28 : 60); x.rotate(Math.PI / 30); }
    x.restore(); ecrit(x, '990', 128, l / 2, l * 0.7, '#2F5FDB');
  }) }), [0, 0, 0.21]);
  const aiguille = groupe(bloc(0.06, 0.95, 0.04, '#D94F2B', [0, 0.34, 0], [], 0.02), cyl(0.11, 0.11, 0.06, NOIR, [0, 0, 0], [Math.PI / 2, 0, 0])); aiguille.position.z = 0.26;
  c.add(cadran, aiguille); c.position.set(0, 1.62, 0); c.rotation.set(-0.12, -0.2, 0.08);
  const g = groupe(c); // socle : deux manuels
  g.add(bloc(2.1, 0.22, 1.3, '#ffffff', [0, 0.13, 0], [0, 0.12, 0], 0.03), bloc(2.18, 0.05, 1.36, '#D94F2B', [0, 0.26, 0], [0, 0.12, 0], 0.02), bloc(1.8, 0.2, 1.15, '#ffffff', [0.05, 0.38, 0], [0, -0.1, 0], 0.03), bloc(1.88, 0.05, 1.2, '#17307a', [0.05, 0.5, 0], [0, -0.1, 0], 0.02));
  c.position.y = 1.72;
  g.userData.agir = (t, a) => { aiguille.rotation.z = -(Math.floor(t * 4) / 4) * (Math.PI / 30) - (1 - (1 - a) ** 3) * (a ? 1 : 0) * -Math.PI * 6; c.rotation.z = 0.08 + (a > 0.7 ? Math.sin(t * 60) * 0.04 : 0); };
  return g;
}

/* ---------- Couture : la bobine et l'aiguille ---------- */
function bobine() {
  const bois = '#e8c79a'; const b = groupe(cyl(0.95, 0.95, 0.22, bois, [0, 0.12, 0]), cyl(0.95, 0.95, 0.22, bois, [0, 2.2, 0]), cyl(0.68, 0.68, 1.9, '#1b4f8f', [0, 1.16, 0]), cyl(0.2, 0.2, 0.02, '#6b4423', [0, 2.32, 0]));
  for (let i = 0; i < 17; i++) b.add(tore(0.68, 0.062, i % 6 < 3 ? '#1b4f8f' : '#2b67b3', [0, 0.32 + i * 0.105, 0], [Math.PI / 2 + 0.03, 0, 0]));
  const g = groupe(b); const acier = mat('#e9edf2', METAL);
  const aig = groupe(pose(new THREE.ConeGeometry(0.055, 2.3, 16), acier, [0, -1.15, 0], [Math.PI, 0, 0]), pose(new THREE.TorusGeometry(0.1, 0.035, 10, 28), acier, [0, 0.12, 0])); aig.children[1].scale.y = 1.8; aig.position.set(1.7, 2.35, 0.35); aig.rotation.z = -0.22; g.add(aig);
  g.add(tube([[0.68, 1.1, 0.25], [1.1, 0.5, 0.7], [0.5, 0.1, 1.2], [-0.4, 0.08, 1.25], [0.2, 0.08, 1.6], [1.4, 0.3, 1.2], [2.1, 1.5, 0.6], [1.73, 2.47, 0.35], [1.35, 2.75, 0.2], [1.1, 2.6, 0.5]], 0.035, '#1b4f8f'));
  // chute de wax
  const wax = toile(512, 512, (x, l) => { x.fillStyle = '#F2B94E'; x.fillRect(0, 0, l, l); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const X = 64 + i * 128, Y = 64 + j * 128; [['#8c2f1b', 58], ['#F2B94E', 44], ['#1b4f8f', 34], ['#ffffff', 14]].forEach(([c, r]) => { x.fillStyle = c; x.beginPath(); x.arc(X, Y, r, 0, 7); x.fill(); }); } });
  const geo = new THREE.PlaneGeometry(2.4, 1.9, 40, 30); const p = geo.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, 0.05 + 0.05 * Math.sin(p.getX(i) * 5 + p.getY(i) * 2) ** 2); geo.computeVertexNormals();
  g.add(pose(geo, new THREE.MeshStandardMaterial({ map: wax, side: THREE.DoubleSide, roughness: 0.8 }), [-0.75, 0.02, 0.75], [-Math.PI / 2, 0, 0.35])); b.position.y = 0.07;
  g.userData.agir = (t, a) => { b.rotation.y = -((1 - a) ** 2) * (a ? 1 : 0) * Math.PI * 4; aig.position.y = 2.35 + Math.sin(a * Math.PI * 6) * 0.35 * a; };
  return g;
}

/* ---------- ShopLink : le scooter ---------- */
function scooter() {
  const bleu = '#2F6BFF'; const gris = mat('#cfd5df', METAL); const s = groupe();
  const roue = (x) => { const r = groupe(tore(0.36, 0.13, '#18181b'), cyl(0.24, 0.24, 0.14, gris, [0, 0, 0], [Math.PI / 2, 0, 0]), bloc(0.4, 0.06, 0.17, '#8a909c', [0, 0, 0]), bloc(0.06, 0.4, 0.17, '#8a909c', [0, 0, 0])); r.position.set(x, 0.49, 0); s.add(r); return r; };
  const r1 = roue(-1.05); const r2 = roue(1.1);
  s.add(bloc(1.25, 0.14, 0.6, '#22242c', [0.12, 0.52, 0], [], 0.05), bloc(1.15, 0.68, 0.62, bleu, [-0.85, 0.98, 0], [0, 0, 0.06], 0.26), bloc(0.95, 0.17, 0.56, '#22242c', [-0.62, 1.4, 0], [], 0.08));
  s.add(bloc(0.16, 1.15, 0.66, bleu, [0.86, 1.05, 0], [0, 0, 0.28], 0.08), bloc(0.62, 0.16, 0.34, bleu, [1.12, 0.92, 0], [0, 0, -0.1], 0.08), cyl(0.05, 0.05, 1.5, gris, [0.9, 1.15, 0], [0, 0, 0.28]), cyl(0.045, 0.045, 0.95, gris, [0.66, 1.85, 0], [Math.PI / 2, 0, 0]), bloc(0.34, 0.32, 0.4, bleu, [0.72, 1.78, 0], [], 0.12));
  s.add(pose(new THREE.SphereGeometry(0.13, 20, 16), new THREE.MeshStandardMaterial({ color: '#fff6c8', emissive: '#ffe98a', emissiveIntensity: 0.7 }), [0.89, 1.78, 0]), ...[-1, 1].map((z) => cyl(0.06, 0.06, 0.2, NOIR, [0.66, 1.85, z * 0.45], [Math.PI / 2, 0, 0])));
  const etiq = toile(256, 256, (x, l) => { x.fillStyle = '#D4AF37'; x.fillRect(0, 0, l, l); ecrit(x, 'SL', 120, l / 2, l / 2, '#050816'); });
  s.add(bloc(0.95, 0.85, 0.9, '#D4AF37', [-1.15, 1.93, 0], [], 0.06), plan(0.7, 0.7, etiq, [-1.15, 1.93, 0.456]), bloc(0.98, 0.1, 0.93, '#050816', [-1.15, 2.32, 0], [], 0.03));
  s.add(bloc(0.5, 0.1, 0.3, bleu, [1.1, 0.9, 0], [], 0.05));
  const pivot = groupe(s); pivot.rotation.y = -0.42; const g = groupe(pivot);
  g.userData.agir = (t, a) => {
    const u = 1 - a; let x = 0; if (a) x = u < 0.5 ? (u * 2) ** 2.5 * 9 : -((2 - u * 2) ** 2.5 * 9);
    s.position.x = x; s.rotation.z = a && u < 0.2 ? Math.sin(u * 5 * Math.PI) * 0.22 : 0; s.position.y = a ? Math.abs(Math.sin(t * 22)) * 0.03 : 0; r1.rotation.z = r2.rotation.z = -x / 0.49;
  };
  return g;
}

/* ---------- Colco : le cartable ---------- */
function cartable() {
  const cuir = '#8C5836'; const g = groupe(bloc(2.2, 1.75, 0.85, cuir, [0, 0.95, 0], [], 0.16), bloc(1.75, 0.75, 0.22, '#a56a43', [0, 0.52, 0.47], [], 0.08));
  const rabat = groupe(bloc(2.26, 1.02, 0.1, '#2b67a8', [0, -0.46, 0.05], [], 0.05), ...[-0.6, 0.6].map((x) => bloc(0.2, 1.12, 0.05, '#D9A441', [x, -0.52, 0.11], [], 0.02)), ...[-0.6, 0.6].map((x) => bloc(0.3, 0.2, 0.08, mat('#F2D27A', METAL), [x, -1, 0.13], [], 0.03)));
  rabat.position.set(0, 1.8, 0.42); g.add(rabat, bloc(2.26, 0.1, 0.9, '#2b67a8', [0, 1.82, 0], [], 0.05), tore(0.36, 0.06, '#D9A441', [0, 1.86, 0], [], Math.PI));
  const contenu = groupe(bloc(0.55, 1.2, 0.12, '#D94F2B', [-0.6, 0, 0], [0, 0, 0.08], 0.02), bloc(0.6, 1.15, 0.12, '#ffffff', [-0.05, 0, -0.1], [0, 0, -0.05], 0.02), cyl(0.07, 0.07, 1.2, '#F2B94E', [0.45, 0.05, 0], [0, 0, -0.12], 6), pose(new THREE.ConeGeometry(0.07, 0.2, 6), '#f3dcb8', [0.53, 0.74, 0], [0, 0, -0.12]), bloc(0.2, 1.3, 0.04, '#8FD3EA', [0.75, 0, 0.05], [0, 0, -0.16], 0.01));
  contenu.position.y = 1.05; contenu.visible = false; g.add(contenu);
  g.userData.agir = (t, a) => { const s = Math.sin(Math.min(1, a * 1.1) * Math.PI); contenu.visible = a > 0; contenu.position.y = 1.05 + s * 1.15; rabat.rotation.x = -s * 2.1; };
  return g;
}

/* ---------- Contact : la boîte aux lettres ---------- */
function boite() {
  const jaune = '#FFC21A'; const corps = new THREE.Shape(); corps.moveTo(-0.62, 0); corps.lineTo(-0.62, 0.7); corps.absarc(0, 0.7, 0.62, Math.PI, 0, true); corps.lineTo(0.62, 0); corps.closePath();
  const geo = new THREE.ExtrudeGeometry(corps, { depth: 1.7, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 3, curveSegments: 32 }); geo.translate(0, 0, -0.85);
  const b = groupe(pose(geo, jaune), bloc(0.8, 0.09, 0.04, NOIR, [0, 0.78, 0.89], [], 0.02), plan(0.8, 0.3, toile(320, 120, (x, l, H) => { x.fillStyle = jaune; x.fillRect(0, 0, l, H); ecrit(x, 'TIMÉO', 70, l / 2, H / 2, '#111'); }), [0, 0.4, 0.885]));
  const drapeau = groupe(bloc(0.06, 0.75, 0.06, '#D94F2B', [0, 0.32, 0], [], 0.02), bloc(0.06, 0.26, 0.42, '#D94F2B', [0, 0.6, 0.2], [], 0.02)); drapeau.position.set(0.7, 0.55, -0.1); b.add(drapeau);
  b.position.y = 1.2; b.rotation.y = -0.5;
  const lettre = groupe(bloc(0.95, 0.62, 0.04, '#ffffff', [0, 0, 0], [], 0.02), pose(new THREE.CylinderGeometry(0.34, 0.34, 0.03, 3), '#e9e9ee', [0, 0.12, 0.02], [Math.PI / 2, Math.PI, 0]), cyl(0.08, 0.08, 0.05, '#D94F2B', [0, 0, 0.04], [Math.PI / 2, 0, 0]));
  lettre.children[1].scale.set(1.5, 1, 0.8);
  const g = groupe(b, cyl(0.1, 0.1, 1.25, '#8a4f2a', [0, 0.6, 0]), cyl(0.5, 0.56, 0.1, '#5fae5a', [0, 0.05, 0]), lettre);
  g.userData.agir = (t, a) => { const u = a ? Math.min(1, (1 - a) * 1.6) : 0; lettre.position.set(1.5 - u * 1.9, 2.6 + Math.sin(t * 1.6) * 0.08 * (1 - u) - u * 0.62, 0.9 + u * 0.1); lettre.rotation.set(-0.1, -0.5, 0.2 * (1 - u)); lettre.scale.setScalar(u > 0.75 ? Math.max(0.001, (1 - u) * 4) : 1); drapeau.rotation.x = -1.4 + (a ? Math.min(1, (1 - a) * 3) * 1.4 : 0); };
  return g;
}

/* Où se cache le pixel de chaque monde, dans le repère de l'objet. */
export const CACHETTES = {
  dossier: [-1.05, 2.68, -0.3], chemise: [-1.05, 2.68, -0.3], etal: [0.6, 0.2, -0.95], calculatrice: [-0.55, 0.2, -0.85], carte: [-0.5, 0.2, -0.5],
  chrono: [-0.72, 0.72, -0.4], bobine: [-0.5, 0.2, -1.15], scooter: [-1.2, 0.2, -0.85], cartable: [0.85, 2.05, -0.2], boite: [-0.1, 2.78, -0.3],
};
export const OBJETS = { dossier, chemise, etal, calculatrice, carte, chrono, bobine, scooter, cartable, boite };
/* Deux ou trois notes par objet : [fréquence, départ, durée, forme]. */
export const SONS = {
  etal: [[300, 0, 0.12, 'triangle'], [380, 0.09, 0.12, 'triangle'], [470, 0.18, 0.16, 'triangle']],
  calculatrice: [[1200, 0, 0.04, 'square'], [1200, 0.08, 0.04, 'square'], [1900, 0.2, 0.3, 'sine'], [2500, 0.28, 0.5, 'sine']],
  carte: [[900, 0, 0.05, 'square'], [450, 0.06, 0.05, 'square'], [900, 0.12, 0.05, 'square'], [900, 0.18, 0.05, 'square'], [450, 0.24, 0.05, 'square']],
  chrono: [[2100, 0, 0.03, 'square'], [1700, 0.25, 0.03, 'square'], [2100, 0.5, 0.03, 'square'], [1700, 0.75, 0.03, 'square']],
  bobine: [[520, 0, 0.5, 'sine'], [780, 0.12, 0.5, 'sine']],
  scooter: [[85, 0, 0.5, 'sawtooth'], [120, 0.35, 0.6, 'sawtooth'], [620, 0.05, 0.12, 'square']],
  cartable: [[240, 0, 0.08, 'triangle'], [620, 0.12, 0.2, 'triangle']],
  masque: [[180, 0, 0.07, 'sawtooth'], [420, 0.05, 0.12, 'triangle']],
  pixel: [[660, 0, 0.1, 'square'], [880, 0.08, 0.1, 'square'], [1320, 0.16, 0.25, 'square']],
  complet: [[523, 0, 0.14, 'square'], [659, 0.13, 0.14, 'square'], [784, 0.26, 0.14, 'square'], [1047, 0.39, 0.5, 'square']],
  defaut: [[330, 0, 0.12, 'triangle'], [495, 0.1, 0.2, 'triangle']],
};
