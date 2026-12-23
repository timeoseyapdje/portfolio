// Les objets du monde, tous modelés en code. Chacun est un groupe posé sur y = 0, face à +z.
// Un objet peut définir agir(t, u) : t en secondes pour la vie au repos ; u va de 0 à 1 pendant son animation.
// La pose est la même à u = 0 et u = 1. `duree` : secondes que dure l'animation.
import * as THREE from 'three';
import { RoundedBoxGeometry } from './vendor/RoundedBoxGeometry.js';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import { MeshoptDecoder } from './vendor/meshopt_decoder.module.js';

export const NOIR = '#111113';
const ROUGE = '#E3122B';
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
/* Fusionne les pièces fixes d'un groupe, par matière : beaucoup moins d'appels de dessin. */
const souder = (g, ...mobiles) => {
  const lots = new Map(); const prendre = (o, M) => {
    for (const e of [...o.children]) {
      if (mobiles.includes(e) || e.isInstancedMesh) continue;
      e.updateMatrix(); const m = M.clone().multiply(e.matrix); prendre(e, m); if (!e.isMesh) { if (!e.children.length) o.remove(e); continue; }
      const geo = e.geometry.index ? e.geometry.toNonIndexed() : e.geometry.clone(); geo.applyMatrix4(m); if (!lots.has(e.material)) lots.set(e.material, []); lots.get(e.material).push(geo); o.remove(e);
    }
  };
  prendre(g, new THREE.Matrix4());
  for (const [m, geos] of lots) {
    const geo = new THREE.BufferGeometry();
    for (const [n, t] of [['position', 3], ['normal', 3], ['uv', 2]]) { const v = new Float32Array(geos.reduce((s, x) => s + x.attributes.position.count * t, 0)); let d = 0; for (const x of geos) { v.set(x.attributes[n].array, d); d += x.attributes.position.count * t; } geo.setAttribute(n, new THREE.BufferAttribute(v, t)); }
    const o = new THREE.Mesh(geo, m); o.castShadow = o.receiveShadow = true; g.add(o);
  }
  return g;
};
/* Les modèles téléchargés (voir modeles/LICENCES.md) : à charger avant de créer le monde. */
const MODELES = {}; const FICHIERS = ['chaise', 'bedDouble', 'pottedPlant', 'lampRoundFloor', 'speaker', 'books', 'bear', 'plantSmall1'];
export const charger = () => { const l = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder); return Promise.all(FICHIERS.map(async (n) => { MODELES[n] = (await l.loadAsync(`/assets/modeles/${n}.glb`)).scene; })); };
/* Un meuble mis à l'échelle (hauteur H), centré sur son pied, repeint matière par matière. */
const meuble = (n, H, pos, ry = 0, teintes = {}) => {
  const o = MODELES[n].clone(true); const b = new THREE.Box3().setFromObject(o); const e = H / (b.max.y - b.min.y); const g = groupe(o); o.position.set(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2); g.scale.setScalar(e); g.position.set(...pos); g.rotation.y = ry;
  o.traverse((m) => { if (!m.isMesh) return; m.castShadow = m.receiveShadow = true; if (teintes[m.material.name]) m.material = typeof teintes[m.material.name] === 'string' ? mat(teintes[m.material.name], { roughness: 0.8 }) : teintes[m.material.name]; if (!m.geometry.attributes.uv) m.geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(m.geometry.attributes.position.count * 2), 2)); });
  return g;
};
const alea = (n) => { const v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v); };
/* Le mouvement : prise d'élan, dépassement, décalage entre les pièces, amorti. */
const part = (u, d, f) => Math.min(1, Math.max(0, (u - d) / (f - d))); // où en est u entre d et f
const doux = (x) => x * x * (3 - 2 * x); const sortie = (x) => 1 - (1 - x) ** 3; const entree = (x) => x ** 3;
const elan = (x) => 1 + 2.9 * (x - 1) ** 3 + 1.9 * (x - 1) ** 2; // dépasse la cible, puis revient
const onde = (x, tours = 2, amorti = 4) => (x <= 0 || x >= 1 ? 0 : Math.sin(x * Math.PI * 2 * tours) * Math.exp(-amorti * x) * (1 - x)); // secousse qui s'éteint
const arc = (x) => 4 * x * (1 - x); // un saut
const ecraser = (o, v) => o.scale.set(1 - v * 0.5, 1 + v, 1 - v * 0.5); // v < 0 : tassé ; v > 0 : étiré
const toile = (l, H, dessin) => {
  const c = Object.assign(document.createElement('canvas'), { width: l, height: H });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const x = c.getContext('2d'); const tracer = () => { dessin(x, l, H); t.needsUpdate = true; };
  t.userData.tracer = tracer; tracer(); document.fonts?.load('800 condensed 40px "Open Sans"').then(tracer, () => {});
  return t;
};
const ecrit = (x, texte, taille, cx, cy, couleur = '#fff') => {
  x.fillStyle = couleur; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = `800 condensed ${taille * 1.18}px "Open Sans", sans-serif`; x.fillText(texte, cx, cy);
};
const plan = (l, H, t, pos, rot) => pose(new THREE.PlaneGeometry(l, H), new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 }), pos, rot);
/* Une sphère ou une forme étirée. */
const lisseG = (geo, m, pos, rot, ech) => { const o = pose(geo, m, pos, rot); if (ech) o.scale.set(...ech); return o; };
const lisseB = (r, m, pos, ech, rot) => lisseG(new THREE.SphereGeometry(r, 28, 20), m, pos, rot, ech);
/* Une basket montante : à ses pieds, et sur l'étagère de sa chambre. */
const basket = (teinte) => {
  return groupe(lisseG(new RoundedBoxGeometry(0.142, 0.055, 0.35, 4, 0.024), mat('#ffffff'), [0, -0.06, 0.06]), lisseG(new RoundedBoxGeometry(0.146, 0.018, 0.354, 3, 0.008), mat(teinte), [0, -0.086, 0.06]),
      lisseB(0.068, '#f7f7f9', [0, -0.02, 0.15], [0.98, 0.72, 1.15]), lisseB(0.07, teinte, [0, -0.02, 0.2], [0.93, 0.5, 0.55]), lisseG(new RoundedBoxGeometry(0.128, 0.09, 0.2, 5, 0.04), mat('#f7f7f9'), [0, 0, 0.05]), lisseG(new RoundedBoxGeometry(0.136, 0.1, 0.12, 5, 0.045), mat(teinte), [0, 0, -0.045]),
      cyl(0.066, 0.068, 0.1, teinte, [0, 0.085, -0.01]), tore(0.06, 0.017, NOIR, [0, 0.135, -0.01], [Math.PI / 2, 0, 0]), bloc(0.06, 0.12, 0.02, '#ffffff', [0, 0.1, 0.06], [-0.25, 0, 0], 0.01), ...[0, 1, 2, 3].map((i) => tube([[-0.045, 0.05 + i * 0.025, 0.1 - i * 0.014], [0, 0.062 + i * 0.025, 0.112 - i * 0.014], [0.045, 0.05 + i * 0.025, 0.1 - i * 0.014]], 0.006, NOIR)));
};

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

/* Le logo de son ordinateur : une araignée dans son anneau, en argent. */
export const ARAIGNEE = 'M-4 -19L-15 -29L-11 -46L-7 -33L0 -28L7 -33L11 -46L15 -29L4 -19L12 -16L15 -2L8 8L13 27L0 54L-13 27L-8 8L-15 -2L-12 -16Z M6 -15L42 -40L24 -100L56 -36L10 -6Z M10 -7L60 -24L46 -84L74 -19L12 1Z M12 -1L74 8L46 94L60 14L10 8Z M10 6L54 26L24 106L41 30L6 14Z M-6 -15L-42 -40L-24 -100L-56 -36L-10 -6Z M-10 -7L-60 -24L-46 -84L-74 -19L-12 1Z M-12 -1L-74 8L-46 94L-60 14L-10 8Z M-10 6L-54 26L-24 106L-41 30L-6 14Z';
const logo = (x, ech = 1) => {
  const c = x.createLinearGradient(-90, -100, 90, 100); [[0, '#ffffff'], [0.28, '#aeb5c0'], [0.5, '#f6f8fb'], [0.72, '#7f8793'], [1, '#e3e7ed']].forEach((e) => c.addColorStop(...e));
  x.save(); x.scale(ech, ech); x.fillStyle = x.strokeStyle = c; x.lineWidth = 7; x.beginPath(); x.arc(0, 0, 78, 0, 7); x.stroke(); x.fill(new Path2D(ARAIGNEE)); x.restore();
};
/* Le dos de l'ordinateur : un autocollant par passion, le logo au centre. */
const capotColle = () => toile(1200, 800, (x, l, H) => {
  x.fillStyle = '#d3d6dc'; x.fillRect(0, 0, l, H);
  [[170, 150, -0.12, 250, 170, '#111113', IMAGES.mot(x, '</>', 112, '#FF3B52')], [440, 140, 0.09, 200, 190, '#3a5bd9', IMAGES.toile(x)], [720, 135, -0.07, 210, 190, '#f0a24a', IMAGES.dune(x)], [1010, 150, 0.1, 200, 205, '#2a2350', IMAGES.michael(x)],
    [165, 400, 0.1, 210, 210, '#7B5CFF', IMAGES.manette(x), 105], [1030, 410, -0.09, 190, 190, '#fff1d0', IMAGES.boule(x), 95],
    [170, 655, -0.08, 220, 170, '#8fd3ea', IMAGES.basket(x)], [445, 665, 0.08, 190, 175, ROUGE, IMAGES.clap(x)], [725, 670, -0.06, 185, 185, '#17171c', IMAGES.ballon(x), 93], [1015, 660, 0.09, 200, 205, '#e9574b', IMAGES.cathedrale(x)]].forEach(([px, py, a, L, h, f, d, ray = 26]) => autocollant(x, [px, py, a, L, h, f, ray], d));
  autocollant(x, [598, 400, 0, 300, 300, '#15151b', 150], () => logo(x, 1.22));
});

/* ---------- Timéo, tisseur de toile et développeur ---------- */
const PEAU = '#96613F'; // une seule valeur à changer pour ajuster le teint
export function personnage() {
  const cuir = mat(NOIR, { roughness: 0.42 }); const peau = mat(PEAU, { roughness: 0.6 });
  const lisse = (geo, m, pos, rot, ech) => { const o = pose(geo, m, pos, rot); if (ech) o.scale.set(...ech); return o; };
  const rond = (r, m, pos, ech, rot) => lisse(new THREE.SphereGeometry(r, 32, 24), m, pos, rot, ech);
  const tour = (pts, m, a = 0, b = Math.PI * 2, prof = 0.68) => { const o = pose(new THREE.LatheGeometry(new THREE.SplineCurve(pts.map((p) => new THREE.Vector2(...p))).getPoints(40), 48, a, b), m); o.scale.z = prof; return o; };
  // un segment de membre : cône adouci, arrondi aux deux bouts, qui part de l'articulation vers le bas
  const segment = (r1, r2, l, m) => groupe(pose(new THREE.CylinderGeometry(r1, r2, l, 28, 1, true), m, [0, -l / 2, 0]), rond(r1, m, [0, 0, 0]), rond(r2, m, [0, -l, 0]));

  /* Tête : une sphère affinée vers le menton. */
  const formeTete = (r) => {
    const geo = new THREE.SphereGeometry(r, 56, 44); const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i) / r; const f = y < 0 ? 1 - 0.27 * (-y) ** 1.6 : 1; p.setXYZ(i, p.getX(i) * f * 0.93, p.getY(i) * 1.13, p.getZ(i) * f * (y < 0 ? 1 : 0.98)); }
    geo.computeVertexNormals(); return geo;
  };
  const visage = groupe(pose(formeTete(0.27), peau)); const traits = groupe(
    rond(0.055, peau, [-0.25, -0.02, 0], [0.5, 1, 0.75]), rond(0.055, peau, [0.25, -0.02, 0], [0.5, 1, 0.75]),
    rond(0.036, peau, [0, -0.045, 0.268], [0.95, 0.85, 0.9]), rond(0.026, peau, [0, -0.005, 0.258], [0.7, 1.7, 0.7]));
  const bouche = rond(0.034, '#4a1f1a', [0, -0.142, 0.228], [1, 1.15, 0.5]); const sourire = (tube([[-0.062, -0.142, 0.226], [-0.02, -0.156, 0.238], [0.025, -0.155, 0.238], [0.07, -0.134, 0.224]], 0.0085, '#5b2f22'));
  const sourcil = (c) => tube([[c * 0.045, 0.118, 0.256], [c * 0.1, 0.136, 0.243], [c * 0.155, 0.118, 0.216]], 0.0125, NOIR);
  const oeil = (c) => groupe(rond(0.046, '#ffffff', [0, 0, 0], [1.05, 0.95, 0.55]));
  const yeux = [-1, 1].map((c) => { const o = oeil(c); o.position.set(c * 0.098, 0.032, 0.222); o.rotation.y = c * 0.28; visage.add(o); traits.add(sourcil(c)); return o; });
  const iris = yeux.map((o) => { const i = groupe(rond(0.024, '#2b1710', [0, 0, 0], [1, 1, 0.4]), rond(0.006, new THREE.MeshBasicMaterial({ color: '#ffffff' }), [0.008, 0.009, 0.009])); i.position.z = 0.02; o.add(i); return i; });
  // lunettes carrées du logo
  const verre = (c) => {
    const f = new THREE.Shape(); const l = 0.083, h = 0.066, r = 0.026; const cadre = (s, d) => { const L = l - d, H = h - d; s.moveTo(-L + r, -H); s.lineTo(L - r, -H); s.quadraticCurveTo(L, -H, L, -H + r); s.lineTo(L, H - r); s.quadraticCurveTo(L, H, L - r, H); s.lineTo(-L + r, H); s.quadraticCurveTo(-L, H, -L, H - r); s.lineTo(-L, -H + r); s.quadraticCurveTo(-L, -H, -L + r, -H); };
    cadre(f, 0); const t = new THREE.Path(); cadre(t, 0.014); f.holes.push(t);
    return lisse(new THREE.ExtrudeGeometry(f, { depth: 0.012, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 2 }), cuir, [c * 0.102, 0.03, 0.262], [0, c * 0.2, 0]);
  };
  const lunettes = groupe(verre(-1), verre(1), tube([[-0.024, 0.045, 0.28], [0, 0.052, 0.284], [0.024, 0.045, 0.28]], 0.008, NOIR), ...[-1, 1].map((c) => tube([[c * 0.18, 0.045, 0.248], [c * 0.235, 0.04, 0.14], [c * 0.255, 0.03, 0.01]], 0.008, NOIR)));
  // cheveux bouclés, courts sur les côtés
  const boucles = [];
  for (let i = 0; i < 260; i++) {
    const y = 1 - (i / 260) * 1.15; const a = i * 2.39996; const q = Math.sqrt(1 - y * y); const x = Math.cos(a) * q, z = Math.sin(a) * q;
    if (y < 0.5 && z > 0.42 - (0.5 - y) * 0.6) continue; // le front et le visage restent dégagés
    const haut = Math.max(0, y); boucles.push([x * (0.262 + haut * 0.03), y * (0.3 + haut * 0.055), z * (0.27 + haut * 0.02) - 0.004, 0.03 + haut * 0.03 + alea(i) * 0.012]);
  }
  const cheveux = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshStandardMaterial({ color: '#17141a', roughness: 0.75 }), boucles.length); cheveux.castShadow = true;
  boucles.forEach(([x, y, z, r], i) => cheveux.setMatrixAt(i, new THREE.Matrix4().makeScale(r, r, r).setPosition(x, y, z)));

  const T1 = groupe(visage, souder(traits), souder(lunettes), cheveux, sourire, bouche); T1.position.y = 1.815; T1.scale.setScalar(0.64);

  /* Sa combinaison : une toile fine, et l'araignée peinte à la bombe sur le torse. */
  const filets = (x, l, cx, cy, rayons, pas, ex, epais, teinte) => {
    x.strokeStyle = teinte; x.lineWidth = epais; const pt = (a, r) => [cx + Math.cos(a) * r * ex, cy + Math.sin(a) * r];
    for (let i = 0; i < rayons; i++) { const a = (i / rayons) * Math.PI * 2 + Math.PI / 2; x.beginPath(); x.moveTo(...pt(a, 0)); x.lineTo(...pt(a, l)); x.stroke(); }
    for (let r = pas; r < l * 0.75; r += pas) { x.beginPath(); for (let i = 0; i <= rayons; i++) { const a = (i / rayons) * Math.PI * 2 + Math.PI / 2; const b = a - Math.PI / rayons; if (i) x.quadraticCurveTo(...pt(b, r * 0.86), ...pt(a, r)); else x.moveTo(...pt(a, r)); } x.stroke(); }
  };
  const suit = new THREE.MeshStandardMaterial({ roughness: 0.5, map: toile(512, 512, (x, l) => { x.fillStyle = '#17171c'; x.fillRect(0, 0, l, l); x.strokeStyle = '#4a4a58'; x.lineWidth = 4; for (let i = 0; i <= 8; i++) { x.beginPath(); x.moveTo(i * 64, 0); x.lineTo(i * 64, l); x.stroke(); x.beginPath(); for (let j = 0; j < 8; j++) { x.moveTo(j * 64, i * 64); x.quadraticCurveTo(j * 64 + 32, i * 64 + 22, j * 64 + 64, i * 64); } x.stroke(); } }) });
  const profil = [[0.17, 0.86], [0.185, 0.95], [0.18, 1.08], [0.215, 1.25], [0.25, 1.4], [0.21, 1.51], [0.1, 1.58], [0.075, 1.63]];
  const tBuste = toile(1536, 768, (x, l, H) => {
    x.fillStyle = '#17171c'; x.fillRect(0, 0, l, H); const cx = l / 2, cy = H * 0.4; filets(x, l, cx, cy, 18, 62, 0.9, 3, '#4a4a58');
    x.fillStyle = x.strokeStyle = ROUGE; x.lineWidth = 17; x.lineCap = x.lineJoin = 'round';
    x.beginPath(); x.ellipse(cx, cy - 26, 23, 27, 0, 0, 7); x.ellipse(cx, cy + 34, 30, 48, 0, 0, 7); x.fill();
    for (const c of [-1, 1]) for (const [y0, x1, y1, x2, y2] of [[-22, 70, -66, 54, -122], [-8, 100, -36, 120, -92], [8, 100, 34, 120, 92], [20, 66, 66, 52, 126]]) { x.beginPath(); x.moveTo(cx, cy + y0); x.lineTo(cx + c * x1, cy + y1); x.lineTo(cx + c * x2, cy + y2); x.stroke(); }
    for (let i = 0; i < 90; i++) { x.globalAlpha = 0.75; x.beginPath(); const a = alea(i) * 7, r = 60 + alea(i + 200) * 110; x.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 1 + alea(i + 400) * 4, 0, 7); x.fill(); } x.globalAlpha = 1;
    for (const [dx, h] of [[-14, 70], [8, 96], [92, 44], [-96, 52]]) x.fillRect(cx + dx, cy + 70, 6, h); // coulures
  });
  /* Veste verte ouverte, bords rouges, bord-côtes noirs, grande capuche rouge. */
  const tissu = new THREE.MeshStandardMaterial({ color: '#14574F', roughness: 0.85, side: THREE.DoubleSide }); const cote = mat('#15151a', { roughness: 0.9, side: THREE.DoubleSide });
  const ouvert = 0.68; const tourVeste = Math.PI * 2 - ouvert * 2; const pan = [[0.235, 0.97], [0.272, 1.03], [0.268, 1.15], [0.275, 1.3], [0.288, 1.42], [0.24, 1.53], [0.13, 1.6]];
  const torse = groupe(tour(profil, new THREE.MeshStandardMaterial({ map: tBuste, roughness: 0.5 }), Math.PI), tour(pan, tissu, ouvert, tourVeste, 0.76), tour([[0.23, 0.92], [0.242, 0.95], [0.238, 0.985]], cote, ouvert, tourVeste, 0.76),
    ...[-1, 1].map((c) => tube([[0.23, 0.92], ...pan].map(([r, y]) => [c * r * Math.sin(ouvert), y, r * Math.cos(ouvert) * 0.76 + 0.004]), 0.021, ROUGE)), cyl(0.07, 0.078, 0.16, peau, [0, 1.63, 0]), tore(0.077, 0.016, NOIR, [0, 1.61, 0], [Math.PI / 2, 0, 0]),
    tube([[-0.13, 1.5, 0.155], [-0.185, 1.58, 0.02], [-0.12, 1.65, -0.15], [0, 1.67, -0.2], [0.12, 1.65, -0.15], [0.185, 1.58, 0.02], [0.13, 1.5, 0.155]], 0.058, ROUGE), rond(0.16, ROUGE, [0, 1.53, -0.2], [1.15, 0.85, 0.55], [0.35, 0, 0]),
    ...[-1, 1].map((c) => tube([[c * 0.1, 1.52, 0.19], [c * 0.105, 1.42, 0.222], [c * 0.1, 1.32, 0.215]], 0.008, '#ffffff')),
    rond(0.19, '#23282f', [0, 0.87, 0], [1.02, 0.62, 0.78]), lisse(new THREE.TorusGeometry(0.183, 0.024, 12, 48), mat('#f4f4f6'), [0, 0.945, 0], [Math.PI / 2, 0, 0], [1, 0.74, 1.2]), bloc(0.075, 0.055, 0.02, mat('#c9ccd2', METAL), [0, 0.945, 0.15], [], 0.008));

  const main = (c) => {
    const g = groupe(rond(0.05, suit, [0, -0.045, 0], [0.6, 1.1, 1]));
    g.userData.doigts = [-0.034, -0.011, 0.011, 0.034].map((z, i) => { const l = i === 0 || i === 3 ? 0.056 : 0.066; const d = groupe(segment(0.0145, 0.013, l * 0.5, suit)); const b = segment(0.0142, 0.011, l * 0.6, mat(ROUGE)); b.position.y = -l * 0.45; d.add(b); d.position.set(0, -0.088, -z); g.add(souder(d)); return d; });
    const pouce = segment(0.016, 0.012, 0.052, mat(ROUGE)); pouce.position.set(c * -0.016, -0.035, 0.042); pouce.rotation.x = -0.7; g.add(pouce); return souder(g, ...g.userData.doigts);
  };
  const bras = (c) => {
    const m = main(c); m.position.y = -0.33; const coude = groupe(segment(0.079, 0.066, 0.24, tissu), rond(0.079, tissu, [0, -0.2, 0], [1, 0.7, 1]), cyl(0.055, 0.05, 0.05, cote, [0, -0.28, 0]), cyl(0.04, 0.036, 0.06, suit, [0, -0.32, 0]), m); coude.position.y = -0.31;
    const g = groupe(rond(0.1, tissu, [0, 0, 0]), segment(0.094, 0.079, 0.31, tissu), coude); g.position.set(c * 0.272, 1.45, 0); g.userData = { coude, m }; souder(coude, m); return souder(g, coude);
  };
  /* Baskets montantes : blanc, rouge et noir. */
  const jambe = (c) => {
    const pied = basket(ROUGE);
    pied.position.y = -0.41; const genou = groupe(segment(0.073, 0.05, 0.36, suit), rond(0.067, suit, [0, -0.13, -0.022], [0.95, 1.7, 0.95]), pied); genou.position.y = -0.4;
    const short = mat('#23282f', { roughness: 0.9, side: THREE.DoubleSide });
    const g = groupe(segment(0.1, 0.073, 0.4, suit), pose(new THREE.CylinderGeometry(0.112, 0.128, 0.37, 28, 1, true), short, [0, -0.185, 0]), rond(0.112, short, [0, 0, 0]), tore(0.127, 0.006, '#15151a', [0, -0.368, 0], [Math.PI / 2, 0, 0]), genou); g.position.set(c * 0.098, 0.87, 0); g.userData = { genou }; souder(genou); return souder(g, genou);
  };
  const jg = jambe(-1); const jd = jambe(1); const bg = bras(-1); const bd = bras(1); const tire = new THREE.Object3D(); tire.position.y = -0.06; bd.userData.m.add(tire);

  /* L'ordinateur portable en aluminium et ses autocollants, côté visiteur. */
  const stickers = capotColle();
  const alu = mat('#c3c7ce', { metalness: 0.35, roughness: 0.35 }); const capot = groupe(bloc(0.6, 0.4, 0.016, alu, [0, 0.2, 0], [], 0.007), plan(0.576, 0.384, stickers, [0, 0.2, 0.0095]), plan(0.56, 0.36, toile(420, 270, (x, l, H) => { x.fillStyle = '#14141a'; x.fillRect(0, 0, l, H); for (let i = 0; i < 11; i++) { x.fillStyle = ['#FF3B52', '#5CFF9D', '#FFC21A', '#8FAEFF'][i % 4]; x.fillRect(24 + (i % 3) * 26, 20 + i * 22, 70 + alea(i) * 200, 9); } }), [0, 0.2, -0.0095], [0, Math.PI, 0]));
  capot.position.set(0, 0.008, 0.19); const ordi = groupe(bloc(0.6, 0.018, 0.4, alu, [0, 0, 0], [], 0.008), bloc(0.5, 0.004, 0.17, '#1d1d22', [0, 0.01, 0.04], [], 0.002), capot); ordi.position.set(0, 0.665, 0.4); ordi.visible = false;

  /* La chaise de joueur, son moteur et ses arcs électriques. */
  const siege = MODELES.chaise.clone(true); siege.scale.setScalar(0.85); siege.traverse((m) => { if (m.isMesh) m.castShadow = m.receiveShadow = true; }); const chaise = groupe(siege);
  const lueur = new THREE.MeshBasicMaterial({ color: '#4D6BFF', transparent: true, opacity: 0.85 }); const coeur = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const flammes = [-1, 1].map((c) => { const f = groupe(...[[0.07, 0.55, lueur], [0.036, 0.34, coeur]].map(([r, l, m]) => { const o = new THREE.Mesh(new THREE.ConeGeometry(r, l, 18), m); o.position.z = -l / 2; o.rotation.x = -Math.PI / 2; return o; })); f.position.set(c * 0.085, 0.5, -0.47); f.visible = false; chaise.add(f); return f; });
  const ARCS = 7, BOUTS = 6; const arcs = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.009, 0.009, 1, 5), new THREE.MeshBasicMaterial(), ARCS * BOUTS); arcs.frustumCulled = false; arcs.visible = false; for (let i = 0; i < ARCS * BOUTS; i++) arcs.setColorAt(i, new THREE.Color(Math.floor(i / BOUTS) % 2 ? '#ffffff' : '#2F4BFF'));
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), H0 = new THREE.Vector3(0, 1, 0), a0 = new THREE.Vector3(), b0 = new THREE.Vector3(), d0 = new THREE.Vector3(), p0 = new THREE.Vector3(), q0 = new THREE.Vector3(), e0 = new THREE.Vector3(1, 1, 1);

  const interieur = groupe(souder(torse), T1, bg, bd); interieur.position.y = -0.87; const haut = groupe(interieur); const g = groupe(haut, jg, jd, ordi, chaise, arcs);
  const mix = (a, b, w) => a.map((v, i) => v + (b[i] - v) * w); const placerBras = (o, c, [x, y, z, ex, ez]) => { o.rotation.set(x, c * y, c * z); o.userData.coude.rotation.set(ex, 0, c * ez); };
  g.userData = {
    main: tire,
    /* Tout va de 0 à 1. salut, code : à l'arrêt. tirer : la toile tracte la chaise. voler : il se balance au-dessus d'elle.
       jus : bioélectricité dans le moteur. atchi : secondes depuis le début de l'éternuement (-1 sinon). */
    animer({ t, regard, salut, code, tirer, voler, jus, atchi, pendu, hauteur }) {
      const assis = pendu ? 0 : 1 - voler; const y = 0.87 - 0.355 * assis; const ante = atchi < 0 ? 0 : atchi < 0.5 ? Math.sin((atchi / 0.5) * Math.PI / 2) : Math.max(0, 1 - (atchi - 0.5) * 12); const jet = atchi < 0.5 ? 0 : Math.exp(-(atchi - 0.5) * 2.6);
      chaise.visible = !pendu; chaise.position.y = -hauteur; haut.position.y = y + Math.sin(t * 1.7) * 0.005; const s = Math.sin(t * 9);
      haut.rotation.x = code * 0.06 - tirer * (0.2 + s * 0.05) - ante * 0.2 + jet * 0.5 - jus * 0.12 + voler * 0.12 - 0.05 * assis;
      for (const [j, c] of [[jg, -1], [jd, 1]]) {
        j.position.y = y; const v = c < 0 ? [1.25, 1.5] : [0.4, 0.95]; j.rotation.set(-1.47 * assis - v[0] * voler - jet * 0.12, 0, c * (0.13 * assis)); j.userData.genou.rotation.x = 1.42 * assis + v[1] * voler - (jet * 0.95 + tirer * 0.55 + jus * 0.45) * assis + Math.sin(t * 2.3 + c) * 0.03 * code;
        if (pendu) { j.rotation.set(-1.5, 0, c * 0.75); j.userData.genou.rotation.x = 2.15; }
      }
      const frappe = Math.sin(t * 17) * 0.05; const repos = pendu ? [0.05, 0, 0.14, -0.25, 0] : [-0.12, 0, 0.2, -1.25, 0];
      let D = mix(repos, [-0.24, -0.26, 0.06, -1.06 + frappe, 0], code); let G = mix(repos, [-0.24, -0.26, 0.06, -1.06 - frappe, 0], code);
      D = mix(D, [-1.42 - s * 0.22, -0.12, 0.06, -0.35 + s * 0.3, 0], tirer); G = mix(G, [-1.32 + s * 0.22, -0.12, 0.06, -0.45 - s * 0.3, 0], tirer);
      D = mix(D, [0.85, 0, 0.42, -0.35, 0], jus); D = mix(D, [0, 0, 1.75, 0, 1 + Math.sin(t * 7) * 0.32], salut); D = mix(D, [0, 0, 2.9, 0, 0], voler); G = mix(G, [0.5, 0, 0.5, -0.3, 0], voler);
      if (jet > 0.02) { D = mix(D, [-0.7, 0, 0.75, -0.5, 0], Math.min(1, jet)); G = mix(G, [-0.7, 0, 0.75, -0.5, 0], Math.min(1, jet)); }
      placerBras(bd, 1, D); placerBras(bg, -1, G); const geste = Math.max(tirer, voler);
      bg.userData.m.userData.doigts.forEach((d, i) => { d.rotation.z = 0.28 + 0.1 * i * (1 - code) + tirer * 0.9; }); bd.userData.m.userData.doigts.forEach((d, i) => { d.rotation.z = -(0.28 * (1 - salut) + geste * (i === 1 || i === 2 ? 1.9 : 0)); });
      const ouvertOrdi = code * assis; ordi.visible = ouvertOrdi > 0.05; ordi.scale.setScalar(Math.max(0.01, ouvertOrdi)); capot.rotation.x = 0.3 - (1 - ouvertOrdi) * 1.7;
      T1.rotation.set(-regard.y * 0.22 + code * 0.12 - ante * 0.5 + jet * 0.45, regard.x * 0.55 * (1 - code * 0.5), Math.sin(t * 0.9) * 0.03);
      const ferme = ante > 0.35 || jet > 0.35 || (t % 3.7 < 0.13 && t > 1) ? 0.08 : 1; yeux.forEach((o) => { o.scale.y = ferme; }); iris.forEach((o) => o.position.set(regard.x * 0.014, regard.y * 0.01 - code * 0.006, 0.02)); bouche.scale.setScalar(Math.max(0.001, ante * 0.8 + jet * 1.3)); sourire.visible = ante + jet < 0.15;
      flammes.forEach((f) => { f.visible = jus > 0.05; f.scale.set(1, 1, Math.max(0.01, jus * (0.75 + Math.random() * 0.5))); }); arcs.visible = jus > 0.15;
      if (arcs.visible) {
        g.updateWorldMatrix(true, true); g.worldToLocal(tire.getWorldPosition(a0));
        for (let i = 0; i < ARCS; i++) {
          b0.set((Math.random() - 0.5) * 0.36, 0.42 + Math.random() * 0.2, -0.4 - Math.random() * 0.15); if (i > 3) { a0.set((Math.random() - 0.5) * 0.7, 0.2 + Math.random() * 0.5, -0.3 - Math.random() * 0.3); } p0.copy(a0);
          for (let k = 1; k <= BOUTS; k++) { q0.lerpVectors(a0, b0, k / BOUTS); if (k < BOUTS) q0.add(d0.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.16)); d0.subVectors(q0, p0); const l = d0.length() || 0.001; Q.setFromUnitVectors(H0, d0.divideScalar(l)); arcs.setMatrixAt(i * BOUTS + k - 1, M.compose(d0.addVectors(p0, q0).multiplyScalar(0.5), Q, e0.set(1, l, 1))); p0.copy(q0); }
        }
        arcs.instanceMatrix.needsUpdate = true;
      }
    },
  };
  return g;
}

/* Les bulles de bande dessinée qui accompagnent ses déplacements. */
export const bulle = (texte, couleur) => toile(640, 400, (x, l, H) => {
  x.clearRect(0, 0, l, H); x.beginPath(); for (let i = 0; i < 28; i++) { const a = (i / 28) * Math.PI * 2; const r = i % 2 ? 0.68 : 0.93 + 0.05 * Math.sin(i * 3); x.lineTo(l / 2 + Math.cos(a) * r * l * 0.49, H / 2 + Math.sin(a) * r * H * 0.49); } x.closePath();
  x.fillStyle = couleur; x.fill(); x.lineJoin = 'round'; x.lineWidth = 12; x.strokeStyle = NOIR; x.stroke(); x.save(); x.translate(l / 2, H / 2); x.rotate(-0.09); x.lineWidth = 20; x.font = '800 condensed 99px "Open Sans", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.strokeText(texte, 0, 0); ecrit(x, texte, 84, 0, 0, '#ffffff'); x.restore();
});

/* ---------- Le dossier confidentiel ---------- */
let kraftMat; // papier kraft : grain, fibres et bords usés
const kraft = () => {
  if (kraftMat) return kraftMat;
  const grain = (fond, sombre, clair) => { const t = toile(512, 512, (x, l) => { x.fillStyle = fond; x.fillRect(0, 0, l, l); for (let i = 0; i < 2600; i++) { x.globalAlpha = 0.05 + alea(i) * 0.1; x.fillStyle = i % 2 ? sombre : clair; const r = 2 + alea(i + 9e3) * 14; x.beginPath(); x.ellipse(alea(i + 1e3) * l, alea(i + 2e3) * l, r, r * 0.45, alea(i + 3e3) * 3, 0, 7); x.fill(); } x.globalAlpha = 1; }); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(0.45, 0.45); return t; };
  kraftMat = new THREE.MeshStandardMaterial({ map: grain('#DDA956', '#9a6420', '#f6d08d'), bumpMap: grain('#808080', '#000', '#fff'), bumpScale: 1.6, roughness: 0.92 }); return kraftMat;
};
const formeDossier = (l, H, onglet) => {
  const s = new THREE.Shape(); const r = 0.07;
  s.moveTo(r, 0); s.lineTo(l - r, 0); s.quadraticCurveTo(l, 0, l, r); s.lineTo(l, H - r); s.quadraticCurveTo(l, H, l - r, H);
  if (onglet) { s.lineTo(l * 0.33, H); s.quadraticCurveTo(l * 0.3, H, l * 0.29, H + 0.06); s.lineTo(l * 0.28, H + 0.17); s.quadraticCurveTo(l * 0.27, H + 0.22, l * 0.25, H + 0.22); s.lineTo(0.08, H + 0.22); s.quadraticCurveTo(0, H + 0.22, 0, H + 0.14); }
  else { s.lineTo(l * 0.33, H); s.quadraticCurveTo(l * 0.3, H, l * 0.29, H - 0.07); s.quadraticCurveTo(l * 0.28, H - 0.15, l * 0.25, H - 0.15); s.lineTo(r, H - 0.15); s.quadraticCurveTo(0, H - 0.15, 0, H - 0.15 - r); }
  s.lineTo(0, r); s.quadraticCurveTo(0, 0, r, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.018, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 3, curveSegments: 10 }); g.translate(-l / 2, 0, 0); return g;
};
function classeur(devant, feuilles, sceau) {
  const dos = pose(formeDossier(3.1, 2.25, true), kraft(), [0, 0.03, -0.2]); const face = groupe(pose(formeDossier(3.1, 2.2, false), kraft()), devant); face.position.set(0, 0.03, 0.1); face.rotation.x = 0.1;
  const papiers = feuilles.map((c, i) => {
    const o = groupe(bloc(2.95, 2.2, 0.012, '#fbfaf6', [0, 0, 0], [], 0.004), plan(2.93, 2.18, toile(586, 436, (x, l, H) => { x.fillStyle = '#fbfaf6'; x.fillRect(0, 0, l, H); x.fillStyle = c; x.fillRect(34, 40, 150, 110); x.fillStyle = '#33333a'; x.fillRect(210, 44, 210, 20); x.fillStyle = '#b9b7b0'; for (let j = 0; j < 11; j++) x.fillRect(j < 3 ? 210 : 34, 84 + j * 28 + (j > 2 ? 10 : 0), (j < 3 ? 330 : 510) * (0.7 + alea(i * 20 + j) * 0.3), 9); x.fillStyle = '#17171c'; x.fillRect(34, 206, 190 + i * 30, 13); }), [0, 0, 0.0075]));
    o.position.set((i % 2 ? 1 : -1) * 0.03 + i * 0.012, 1.2 + i * 0.012, -0.14 + i * 0.035); o.rotation.z = (alea(i + 5) - 0.5) * 0.03; return o;
  });
  const tout = groupe(dos, face, ...papiers); const g = groupe(tout); const z0 = sceau.position.z; g.userData.duree = 3.4;
  g.userData.agir = (t, u) => { // il se tasse, s'ouvre, les pages jaillissent une à une, puis le tampon frappe
    const ouvre = elan(part(u, 0.07, 0.24)) * (1 - entree(part(u, 0.6, 0.7))); const frappe = part(u, 0.82, 1); face.rotation.x = 0.1 + ouvre * 1.05 + Math.abs(onde(part(u, 0.7, 0.8), 1.5)) * 0.25;
    papiers.forEach((p, i) => { const n = papiers.length - 1 - i; const h = elan(part(u, 0.12 + n * 0.035, 0.32 + n * 0.035)) * (1 - entree(part(u, 0.5 + i * 0.02, 0.62 + i * 0.02))); p.position.y = 1.2 + i * 0.012 + h * (0.45 + n * 0.22) + h * Math.sin(t * 3 + i) * 0.03; p.rotation.z = (alea(i + 5) - 0.5) * 0.03 + h * (n - 2) * 0.09; });
    const leve = doux(part(u, 0.68, 0.78)) * (1 - entree(part(u, 0.8, 0.84))); sceau.position.z = z0 + leve * 0.9; sceau.scale.setScalar(1 + leve * 0.7);
    ecraser(tout, -0.09 * arc(part(u, 0, 0.1)) + 0.05 * arc(part(u, 0.1, 0.24)) - onde(frappe, 2, 5) * 0.09 * (u > 0.82)); tout.rotation.z = onde(frappe, 3, 5) * 0.05;
  };
  return g;
}
/* Tampon à l'encre rouge, usé par endroits. */
const tampon = (texte, l, pos, rot) => { const H = l * 0.3; const t = toile(800, 240, (x, L, h) => { x.clearRect(0, 0, L, h); x.strokeStyle = '#C22A1C'; x.lineWidth = 13; x.strokeRect(16, 16, L - 32, h - 32); x.lineWidth = 5; x.strokeRect(36, 36, L - 72, h - 72); ecrit(x, texte, texte.length > 10 ? 104 : 128, L / 2, h * 0.53, '#C22A1C'); x.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 420; i++) { x.globalAlpha = 0.25 + alea(i) * 0.6; x.beginPath(); x.arc(alea(i + 50) * L, alea(i + 700) * h, 0.8 + alea(i + 90) * 4, 0, 7); x.fill(); } x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; }); const o = pose(new THREE.PlaneGeometry(l, H), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.9 }), pos, rot); o.castShadow = false; return o; };
function dossier(couleurs = []) {
  // sa photo : le portrait en pixels du logo, tenue par un trombone
  const photo = groupe(plan(0.98, 0.98, toile(490, 490, (x, l) => { x.fillStyle = '#e9e7e2'; x.fillRect(0, 0, l, l); for (let i = 0; i < 260; i++) { x.globalAlpha = 0.06; x.fillStyle = i % 2 ? '#777' : '#fff'; x.beginPath(); x.arc(alea(i) * l, alea(i + 300) * l, alea(i + 600) * 40, 0, 7); x.fill(); } x.globalAlpha = 1; PORTRAIT.forEach((r, j) => [...r].forEach((k, i) => { if (k === '#' || k === 'o') { x.fillStyle = k === '#' ? '#1b1b1f' : '#ffffff'; x.fillRect(55 + i * 20, 70 + j * 20, 20.5, 20.5); } })); }), [0, 0, 0.008]), bloc(0.99, 0.99, 0.008, '#f3f1ec', [0, 0, 0], [], 0.002));
  photo.position.set(0.82, 1.66, 0.045); photo.rotation.z = -0.035; const trombone = tube([[0.03, -0.16, 0], [0.03, 0.12, 0], [-0.03, 0.17, 0.004], [-0.09, 0.12, 0], [-0.09, -0.2, 0], [-0.02, -0.27, 0.004], [0.075, -0.2, 0], [0.075, 0.16, 0]].map(([x, y, z]) => [x * 0.9, y, z]), 0.011, mat('#9aa0aa', METAL)); trombone.position.set(0.72, 2.12, 0.065);
  const sceau = tampon('TOP SECRET', 1.12, [-0.86, 1.68, 0.032], [0, 0, 0.2]); return classeur(groupe(sceau, photo, trombone), couleurs.slice(0, 5), sceau);
}
const chemise = (couleur, sceau = tampon('NOUVEAU', 1.0, [-0.85, 1.6, 0.032], [0, 0, 0.16])) => classeur(groupe(sceau, bloc(1.1, 0.5, 0.01, couleur, [0.75, 1.5, 0.035], [], 0.004)), ['#f4f4f4', '#e2e2e2', couleur], sceau);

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
  const festons = [];
  for (let i = 0; i < 8; i++) {
    const c = i % 2 ? '#ffffff' : '#D94F2B'; const x = -1.4 + i * 0.4;
    g.add(bloc(0.4, 0.05, 1.5, c, [x, 2.56, 0.18], [0.3, 0, 0], 0.01));
    const f = groupe(pose(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 24, 1, false, -Math.PI / 2, Math.PI), c, [0, 0, 0], [Math.PI / 2, 0, 0])); f.position.set(x, 2.34, 0.9); g.add(f); festons.push(f);
  }
  const fruits = [];
  [['#F28C1E', -0.95], ['#5FA83B', 0], ['#C93A3A', 0.95]].forEach(([c, x0], k) => {
    g.add(bloc(0.82, 0.2, 0.8, '#c98f56', [x0, 1.1, 0.2], [0.12, 0, 0], 0.02));
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
      const f = boule(0.135, c, [x0 - 0.25 + i * 0.25, 1.27 + (2 - j) * 0.03, -0.05 + j * 0.25]); g.add(f); fruits.push([f, f.position.clone(), k * 3 + i + j * 0.6]);
    }
    const h = boule(0.135, c, [x0, 1.45, 0.18]); g.add(h); fruits.push([h, h.position.clone(), k * 3 + 1.2, 1]);
  });
  souder(g, ...festons, ...fruits.map(([f]) => f)); g.userData.duree = 2.6;
  g.userData.agir = (t, u) => { // une vague de fruits traverse l'étal, l'auvent se soulève à son passage
    fruits.forEach(([f, p, rang, sommet]) => { const d = rang * 0.055; const x = part(u, d, d + 0.34); const vol = part(x, 0.16, 0.84); const h = arc(vol); f.position.set(p.x, p.y + h * (sommet ? 1.05 : 0.62), p.z + h * 0.35); f.rotation.x = vol * Math.PI * 2; ecraser(f, -0.3 * arc(part(x, 0, 0.2)) + 0.22 * (vol > 0 && vol < 1) * Math.abs(1 - 2 * vol) - 0.34 * arc(part(x, 0.82, 1))); });
    festons.forEach((f, i) => { f.rotation.x = Math.sin(t * 1.7 - i * 0.7) * 0.1 - onde(part(u, i * 0.055, i * 0.055 + 0.5), 2, 3) * 0.9; });
  };
  return g;
}

/* ---------- Nkap : la calculatrice et ses pièces ---------- */
function calculatrice() {
  const c = groupe(bloc(1.75, 2.5, 0.42, '#17201b', [0, 1.25, 0], [], 0.16), bloc(1.5, 2.25, 0.1, '#24332b', [0, 1.25, 0.2], [], 0.08));
  let affiche = '19,25 %'; const ecran = toile(512, 170, (x, l, H) => { x.fillStyle = '#c9f7d9'; x.fillRect(0, 0, l, H); x.fillStyle = '#0d3b22'; x.textAlign = 'right'; x.textBaseline = 'middle'; x.font = '800 condensed 109px "Open Sans", sans-serif'; x.fillText(affiche, l - 24, H / 2); });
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
  const g = groupe(c); const or = mat('#FFC83D', METAL); const pieces = [];
  [[1.25, 6, 0.35], [1.7, 3, -0.15], [1.45, 2, 0.95]].forEach(([x, n, z]) => { for (let i = 0; i < n; i++) { const p = cyl(0.3, 0.3, 0.1, or, [x + Math.sin(i * 7) * 0.025, 0.06 + i * 0.115, z + Math.cos(i * 5) * 0.025]); g.add(p); pieces.push([p, p.position.y, i]); } });
  const lancee = groupe(cyl(0.3, 0.3, 0.1, or, [0, 0, 0], [1.25, 0, 0.3])); lancee.position.set(-1.35, 0.32, 0.45); g.add(lancee);
  // Le tableau de bord, avec des chiffres fictifs.
  const tableau = groupe(bloc(2.3, 1.6, 0.1, '#17201b', [0, 0, 0], [], 0.08), plan(2.12, 1.42, toile(848, 568, (x, l, H) => {
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, l, H); x.fillStyle = '#111113'; x.textAlign = 'left'; x.textBaseline = 'middle';
    x.font = '800 condensed 76px "Open Sans", sans-serif'; x.fillText('Trésorerie', 44, 76); x.font = '600 condensed 34px "Open Sans", sans-serif'; x.fillText('Exemple, chiffres fictifs', 46, 138);
    x.fillStyle = '#dfe5e1'; for (const y of [230, 330, 430]) x.fillRect(44, y, l - 88, 3); x.fillStyle = '#111113'; x.fillRect(44, 520, l - 88, 5);
  }), [0, 0, 0.056]));
  const barres = [0.32, 0.44, 0.38, 0.58, 0.66, 0.84].map((v, i) => { const b = groupe(bloc(0.2, v, 0.1, i === 5 ? '#F2B94E' : '#21c45d', [0, v / 2, 0], [], 0.02)); b.position.set(-0.82 + i * 0.33, -0.59, 0.1); tableau.add(b); return b; });
  tableau.position.set(1.5, 1.95, -0.75); tableau.rotation.set(-0.08, -0.22, 0); g.add(tableau, cyl(0.05, 0.05, 1.4, '#17201b', [1.5, 0.7, -0.85]), cyl(0.42, 0.46, 0.07, '#17201b', [1.5, 0.04, -0.85]));
  g.userData.duree = 3.2; const afficher = (v) => { if (v !== affiche) { affiche = v; ecran.userData.tracer(); } };
  g.userData.agir = (t, u) => { // on tape, le total défile, le ticket sort par à-coups, les barres poussent, la pièce saute
    const frappe = Math.floor(part(u, 0, 0.4) * 9.99); const dans = (part(u, 0, 0.4) * 9.99) % 1; const tape = u > 0 && u < 0.4;
    touches.forEach((k, i) => { k.position.z = 0.29 - (tape && i === (frappe * 7 + 3) % 16 ? 0.085 * arc(dans) : 0); }); afficher(u > 0 && u < 0.46 ? `${(19.25 * sortie(part(u, 0, 0.46))).toFixed(2).replace('.', ',')} %` : '19,25 %');
    const n = part(u, 0.36, 0.6) * 6; const crans = (Math.floor(n) + elan(part(n % 1, 0, 0.7))) / 6; ticket.position.y = 1.9 + (u < 0.6 ? crans * (n > 0) : 1 - doux(part(u, 0.84, 1))) * 1.25; ticket.rotation.z = onde(part(u, 0.6, 0.85), 2, 3) * 0.12;
    barres.forEach((b, i) => { b.scale.y = u > 0 && u < 1 ? Math.max(0.02, 1 - doux(part(u, i * 0.015, 0.1 + i * 0.015)), elan(part(u, 0.4 + i * 0.045, 0.6 + i * 0.045))) : 1; });
    const saut = part(u, 0.5, 0.8); lancee.position.y = 0.32 + arc(saut) * 2.1 + Math.abs(onde(part(u, 0.8, 1), 1.5)) * 0.3; lancee.rotation.set(sortie(saut) * Math.PI * 6, 0, Math.sin(t * 1.4) * 0.08);
    pieces.forEach(([p, y, i]) => { p.position.y = y + arc(part(u, 0.55 + i * 0.025, 0.75 + i * 0.025)) * (0.1 + i * 0.09); });
    c.position.y = 0.02 - (tape ? arc(dans) * 0.025 : 0); c.rotation.z = onde(part(u, 0.6, 0.9), 2, 4) * 0.04;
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
  const borne = groupe(bloc(0.42, 0.55, 0.42, '#2f9e62', [0, 0, 0], [], 0.05), cyl(0.07, 0.07, 0.04, gris, [-0.08, 0.28, 0]), cyl(0.07, 0.07, 0.04, gris, [0.09, 0.28, 0])); borne.position.set(-1.95, 1.05, 0.15); g.add(borne);
  const bits = Array.from({ length: 6 }, () => { const b = bloc(0.17, 0.17, 0.17, new THREE.MeshStandardMaterial({ color: '#fff37a', emissive: '#ffe600', emissiveIntensity: 0.9 }), [0, 0, 0], [], 0.03); b.visible = false; g.add(b); return b; });
  souder(pcb, etiquette, ...leds); g.userData.duree = 2.8; const devant = new THREE.Vector3();
  g.userData.agir = (t, u) => { // les octets filent dans le câble et la borne les avale un par un
    const envoi = u > 0 && u < 0.85; leds.forEach((l, i) => { const v = envoi ? Math.max(0, Math.sin(u * 60 - i * 1.6)) : 0.25 + 0.25 * Math.sin(t * 2 + i * 2); l.material.emissiveIntensity = 0.15 + v * 2.2; l.scale.setScalar(1 + (envoi ? v * 0.35 : 0)); }); let avale = 0;
    bits.forEach((b, i) => { const x = part(u, 0.06 + i * 0.075, 0.42 + i * 0.075); b.visible = x > 0 && x < 1; avale += arc(part(u, 0.4 + i * 0.075, 0.5 + i * 0.075)); if (!b.visible) return; const v = doux(x); courbe.getPoint(v, b.position); courbe.getPoint(Math.min(1, v + 0.02), devant); b.parent.localToWorld(devant); b.lookAt(devant); const vit = arc(x); b.scale.set(1 - vit * 0.35, 1 - vit * 0.35, 1 + vit * 1.6); });
    borne.scale.setScalar(1 + avale * 0.3); borne.position.y = 1.05 + onde(part(u, 0.84, 1), 2, 3) * 0.2; pcb.position.y = 1.55 + Math.sin(t * 1.3) * 0.035 - onde(part(u, 0, 0.35), 1.5, 3) * 0.22; pcb.rotation.x = 0.75 + onde(part(u, 0, 0.4), 2, 3) * 0.14;
  };
  return g;
}

/* ---------- TOEIC : le chronomètre ---------- */
function chrono() {
  const acier = mat('#dfe5f2', METAL); const c = groupe(
    cyl(1.15, 1.15, 0.4, '#2349b8', [0, 0, 0], [Math.PI / 2, 0, 0], 72), tore(1.13, 0.11, acier, [0, 0, 0.18]), tore(1.13, 0.08, acier, [0, 0, -0.18]),
    cyl(0.17, 0.17, 0.3, acier, [0, 1.3, 0]),
    cyl(0.1, 0.1, 0.3, acier, [0.85, 0.98, 0], [0, 0, -0.72]), cyl(0.14, 0.14, 0.13, '#D94F2B', [0.97, 1.11, 0], [0, 0, -0.72]),
  );
  const cadran = pose(new THREE.CircleGeometry(1.06, 72), new THREE.MeshStandardMaterial({ roughness: 0.6, map: toile(768, 768, (x, l) => {
    x.fillStyle = '#fff'; x.fillRect(0, 0, l, l); x.save(); x.translate(l / 2, l / 2);
    for (let i = 0; i < 60; i++) { x.fillStyle = '#111'; x.fillRect(i % 5 ? -3 : -8, -l / 2 + 26, i % 5 ? 6 : 16, i % 5 ? 28 : 60); x.rotate(Math.PI / 30); }
    x.restore(); ecrit(x, '990', 128, l / 2, l * 0.7, '#2F5FDB');
  }) }), [0, 0, 0.21]);
  const aiguille = groupe(bloc(0.06, 0.95, 0.04, '#D94F2B', [0, 0.34, 0], [], 0.02), cyl(0.11, 0.11, 0.06, NOIR, [0, 0, 0], [Math.PI / 2, 0, 0])); aiguille.position.z = 0.26;
  const poussoir = cyl(0.24, 0.24, 0.2, '#D94F2B', [0, 1.52, 0]); const anneau = groupe(tore(0.3, 0.05, acier, [0, 0.2, 0])); anneau.position.y = 1.58; c.add(cadran, aiguille, poussoir, anneau); c.position.set(0, 1.62, 0); c.rotation.set(-0.12, -0.2, 0.08);
  const g = groupe(c); // socle : deux manuels
  g.add(bloc(2.1, 0.22, 1.3, '#ffffff', [0, 0.13, 0], [0, 0.12, 0], 0.03), bloc(2.18, 0.05, 1.36, '#D94F2B', [0, 0.26, 0], [0, 0.12, 0], 0.02), bloc(1.8, 0.2, 1.15, '#ffffff', [0.05, 0.38, 0], [0, -0.1, 0], 0.03), bloc(1.88, 0.05, 1.2, '#17307a', [0.05, 0.5, 0], [0, -0.1, 0], 0.02));
  c.position.y = 1.72;
  souder(c, aiguille, poussoir, anneau); g.userData.duree = 3;
  g.userData.agir = (t, u) => { // on presse le bouton, l'aiguille s'emballe, il sonne et saute sur place
    const tic = Math.floor(t) + elan(part(t % 1, 0, 0.22)); aiguille.rotation.z = -tic * (Math.PI / 30) + 0.35 * arc(part(u, 0.04, 0.2)) - doux(part(u, 0.12, 0.6)) * Math.PI * 8;
    poussoir.position.y = 1.52 - 0.11 * arc(part(u, 0, 0.12)); const sonne = part(u, 0.6, 0.86); const f = sonne > 0 && sonne < 1 ? 1 : 0; const bond = (sonne * 3) % 1;
    c.position.y = 1.72 + f * arc(bond) * 0.42 * (1 - sonne * 0.6); c.rotation.z = 0.08 + f * Math.sin(u * 420) * 0.07 + onde(part(u, 0.86, 1), 2, 3) * 0.12; anneau.rotation.z = Math.sin(t * 1.2) * 0.04 + f * Math.sin(u * 300) * 0.5 + onde(part(u, 0.86, 1), 3, 2) * 0.6;
    ecraser(c, -0.07 * arc(part(u, 0, 0.12)) + (f ? (bond < 0.12 || bond > 0.88 ? -0.09 : 0.04) : 0));
  };
  return g;
}

/* ---------- Couture : la bobine et l'aiguille ---------- */
function bobine() {
  const bois = '#e8c79a'; const b = groupe(cyl(0.95, 0.95, 0.22, bois, [0, 0.12, 0]), cyl(0.95, 0.95, 0.22, bois, [0, 2.2, 0]), cyl(0.68, 0.68, 1.9, '#1b4f8f', [0, 1.16, 0]), cyl(0.2, 0.2, 0.02, '#6b4423', [0, 2.32, 0]));
  for (let i = 0; i < 17; i++) b.add(tore(0.68, 0.062, i % 6 < 3 ? '#1b4f8f' : '#2b67b3', [0, 0.32 + i * 0.105, 0], [Math.PI / 2 + 0.03, 0, 0]));
  const g = groupe(b); const acier = mat('#e9edf2', METAL);
  const aig = groupe(pose(new THREE.ConeGeometry(0.055, 2.3, 16), acier, [0, -1.15, 0], [Math.PI, 0, 0]), pose(new THREE.TorusGeometry(0.1, 0.035, 10, 28), acier, [0, 0.12, 0])); aig.children[1].scale.y = 1.8; aig.position.set(1.7, 2.35, 0.35); aig.rotation.z = -0.22; g.add(aig);
  /* le fil suit l'aiguille */
  const fil = tube([[0, 0, 0], [0, 1, 0]], 0.035, '#1b4f8f'); g.add(fil); const chas = new THREE.Vector3(); const dernier = new THREE.Vector3();
  const suivre = () => { chas.set(0, 0.12, 0).applyEuler(aig.rotation).add(aig.position); if (chas.distanceToSquared(dernier) < 1e-5) return; dernier.copy(chas); const { x, y, z } = chas; fil.geometry.dispose(); fil.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0.68, 1.1, 0.25], [1.1, 0.5, 0.7], [0.9, 0.1, 1.25], [x * 0.4 + 0.9, 0.12, z * 0.5 + 1.3], [x + 0.5, y * 0.55, z + 0.25], [x, y, z], [x - 0.38, y + 0.28, z - 0.15], [x - 0.62, y + 0.12, z + 0.15]].map((q) => new THREE.Vector3(...q))), 64, 0.035, 8); };
  // chute de wax
  const wax = toile(512, 512, (x, l) => { x.fillStyle = '#F2B94E'; x.fillRect(0, 0, l, l); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const X = 64 + i * 128, Y = 64 + j * 128; [['#8c2f1b', 58], ['#F2B94E', 44], ['#1b4f8f', 34], ['#ffffff', 14]].forEach(([c, r]) => { x.fillStyle = c; x.beginPath(); x.arc(X, Y, r, 0, 7); x.fill(); }); } });
  const geo = new THREE.PlaneGeometry(2.4, 1.9, 40, 30); const p = geo.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, 0.05 + 0.05 * Math.sin(p.getX(i) * 5 + p.getY(i) * 2) ** 2); geo.computeVertexNormals();
  g.add(pose(geo, new THREE.MeshStandardMaterial({ map: wax, side: THREE.DoubleSide, roughness: 0.8 }), [-0.75, 0.02, 0.75], [-Math.PI / 2, 0, 0.35])); b.position.y = 0.07;
  const POINTS = 5; const base = (q) => [-0.51 + q * 0.94, 1.41 - q * 0.34]; const points = Array.from({ length: POINTS }, (_, i) => { const [x, z] = base(0.8 - i * 0.36); const q = pose(new THREE.CapsuleGeometry(0.035, 0.16, 4, 10), '#ffffff', [x, 0.13, z], [Math.PI / 2, 0, Math.PI / 2 - 0.35]); q.rotation.set(0, 0.35, Math.PI / 2); g.add(q); return q; });
  g.userData.duree = 3.6; const A0 = [1.7, 0.35];
  g.userData.agir = (t, u) => { // l'aiguille coud une ligne de points, la bobine se déroule à chaque tirage
    const va = doux(part(u, 0.03, 0.17)); const rev = doux(part(u, 0.8, 0.96)); const n = part(u, 0.17, 0.8) * POINTS; const i = Math.min(POINTS - 1, Math.floor(n)); const f = n - i; const [x, z] = base(0.8 - (i + (i < POINTS - 1 ? doux(part(f, 0.5, 1)) : 0)) * 0.36);
    const w = va * (1 - rev); const pique = u > 0.17 && u < 0.8 ? arc(part(f, 0, 0.5)) : 0; const leve = arc(part(u, 0.03, 0.17)) * 0.5 + arc(part(u, 0.8, 0.96)) * 0.5;
    aig.position.set(A0[0] + (x - A0[0]) * w, 2.35 + w * 0.32 - pique * 0.75 + leve + Math.sin(t * 1.5) * 0.02 * (1 - w), A0[1] + (z - A0[1]) * w); aig.rotation.z = -0.22 + w * 0.12 + (u > 0.17 && u < 0.8 ? arc(part(f, 0.5, 1)) * 0.22 : 0); suivre();
    points.forEach((q, k) => { const v = elan(part(n, k + 0.35, k + 0.8)) * (1 - entree(part(u, 0.9 + k * 0.015, 0.94 + k * 0.015))); q.visible = u > 0 && u < 1 && v > 0.01; q.scale.setScalar(Math.max(0.01, v)); });
    b.rotation.y = -(i + elan(part(f, 0.45, 0.95))) * (u > 0.17) * (Math.PI * 2 / POINTS) * (u < 1);
  };
  return g;
}

/* ---------- ShopLink : le scooter ---------- */
/* Une pièce de carrosserie : un profil lissé dans le plan xy, épaissi en z, aux arêtes arrondies. */
const carrosse = (pts, l, m, b = 0.04, tension = 0.35) => {
  const s = new THREE.Shape(new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y, 0)), true, 'catmullrom', tension).getPoints(72).slice(0, -1).map((p) => new THREE.Vector2(p.x, p.y)));
  const g = new THREE.ExtrudeGeometry(s, { depth: l - 2 * b, bevelSize: b, bevelThickness: b, bevelOffset: -b, bevelSegments: 5 }); g.translate(0, 0, -l / 2 + b); return pose(g, m);
};
function scooter() {
  const bleu = mat('#17A2B8', { roughness: 0.28 }); const sombre = mat('#26282e', { roughness: 0.6 }); const noir = mat('#141417', { roughness: 0.45 }); const gris = mat('#aab0ba', METAL); const orange = mat('#FF9A1F', { roughness: 0.3 }); const s = groupe();
  const roue = (x) => {
    const r = groupe(tore(0.33, 0.115, mat('#19191c', { roughness: 0.85 })), tore(0.33, 0.119, mat('#0f0f11', { roughness: 0.9 })), tore(0.235, 0.028, noir), cyl(0.075, 0.075, 0.2, gris, [0, 0, 0], [Math.PI / 2, 0, 0]), cyl(0.15, 0.15, 0.012, gris, [0, 0, 0.085], [Math.PI / 2, 0, 0]));
    r.children[1].scale.set(0.985, 0.985, 0.6); r.children[0].scale.z = 1.15;
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; for (const d of [-0.13, 0.13]) r.add(bloc(0.2, 0.03, 0.06, noir, [Math.cos(a + d * 0.6) * 0.15, Math.sin(a + d * 0.6) * 0.15, 0], [0, 0, a + d], 0.012)); }
    for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2; r.add(bloc(0.02, 0.012, 0.15, noir, [Math.cos(a) * 0.443, Math.sin(a) * 0.443, 0], [0, i % 2 ? 0.5 : -0.5, a + Math.PI / 2], 0.004)); } // sculptures du pneu
    r.position.set(x, 0.45, 0); souder(r); s.add(r); return r;
  };
  const r1 = roue(-1.02); const r2 = roue(1.12);
  /* carrosserie */
  s.add(carrosse([[-1.02, 1.2], [-0.6, 1.24], [-0.16, 1.16], [-0.02, 0.9], [-0.06, 0.62], [-0.42, 0.6], [-0.62, 0.86], [-0.98, 0.98]], 0.56, bleu, 0.09), carrosse([[-0.7, 0.86], [-0.2, 0.8], [0, 0.56], [-0.5, 0.52]], 0.46, sombre, 0.04)); // flancs sous la selle
  s.add(carrosse([[-0.98, 1.24], [-0.96, 1.36], [-0.62, 1.38], [-0.3, 1.32], [0.02, 1.3], [0.06, 1.18], [-0.1, 1.13], [-0.55, 1.2]], 0.5, mat('#1d1d21', { roughness: 0.75 }), 0.085)); // selle
  s.add(carrosse([[-0.34, 0.5], [0.66, 0.5], [0.72, 0.4], [0.6, 0.31], [-0.3, 0.31], [-0.5, 0.4]], 0.62, sombre, 0.05), ...[0, 1, 2, 3, 4, 5].map((i) => bloc(0.03, 0.02, 0.44, noir, [0.05 + i * 0.09, 0.51, 0], [], 0.008)), ...[-1, 1].map((z) => carrosse([[-0.72, 0.52], [-0.3, 0.52], [0.1, 0.4], [0, 0.32], [-0.6, 0.38]], 0.05, gris, 0.02)).map((o, i) => { o.position.z = i ? 0.31 : -0.31; return o; }));
  s.add(carrosse([[0.52, 0.42], [0.76, 0.44], [0.84, 0.78], [0.78, 1.1], [0.76, 1.5], [0.68, 1.62], [0.56, 1.58], [0.56, 1.2], [0.6, 0.8]], 0.6, bleu, 0.08), carrosse([[0.5, 0.5], [0.58, 0.5], [0.62, 0.9], [0.56, 1.45], [0.5, 1.42], [0.52, 0.95]], 0.44, sombre, 0.03), bloc(0.1, 0.62, 0.3, sombre, [0.82, 0.76, 0], [0, 0, 0.03], 0.04)); // tablier
  /* avant : fourche, garde-boue, phare, saute-vent */
  for (const z of [-1, 1]) s.add(tube([[1.12, 0.45, z * 0.16], [0.97, 0.95, z * 0.16], [0.86, 1.3, z * 0.12]], 0.032, gris), tube([[1.12, 0.45, z * 0.16], [1.04, 0.72, z * 0.16]], 0.048, noir), cyl(0.03, 0.03, 0.02, orange, [1.0, 0.98, z * 0.205], [Math.PI / 2, 0, 0]));
  const aile = carrosse([[0.66, 0.88], [0.86, 0.99], [1.14, 1.03], [1.4, 0.94], [1.58, 0.76], [1.5, 0.77], [1.34, 0.87], [1.12, 0.93], [0.88, 0.89]], 0.34, bleu, 0.035); s.add(aile);
  const verreM = new THREE.MeshStandardMaterial({ color: '#fffbe8', emissive: '#fff3c0', emissiveIntensity: 0.65, roughness: 0.2 });
  s.add(bloc(0.2, 0.25, 0.36, noir, [0.8, 1.6, 0], [0, 0, 0.14], 0.07), bloc(0.06, 0.15, 0.25, verreM, [0.9, 1.6, 0], [0, 0, 0.14], 0.03), bloc(0.05, 0.05, 0.3, noir, [0.86, 1.45, 0], [], 0.02), ...[-1, 1].flatMap((z) => [cyl(0.018, 0.018, 0.12, noir, [0.76, 1.58, z * 0.22], [Math.PI / 2, 0, 0]), lisseB(0.055, orange, [0.78, 1.58, z * 0.29], [0.8, 1, 1])]));
  const fume = new THREE.MeshStandardMaterial({ color: '#15171c', transparent: true, opacity: 0.72, roughness: 0.12, side: THREE.DoubleSide }); const sv = pose(new THREE.CylinderGeometry(0.2, 0.26, 0.36, 24, 1, true, Math.PI / 2 - 0.8, 1.6), fume, [0.58, 1.86, 0], [0, 0, 0.3]); sv.castShadow = false; s.add(sv);
  /* guidon, leviers, rétroviseurs */
  s.add(cyl(0.05, 0.06, 0.3, noir, [0.62, 1.66, 0], [0, 0, 0.2]), bloc(0.16, 0.09, 0.26, noir, [0.56, 1.8, 0], [0, 0, 0.3], 0.03), tube([[0.44, 1.83, -0.5], [0.56, 1.83, -0.24], [0.58, 1.8, 0], [0.56, 1.83, 0.24], [0.44, 1.83, 0.5]], 0.022, noir));
  for (const z of [-1, 1]) s.add(pose(new THREE.CylinderGeometry(0.036, 0.036, 0.2, 20), sombre, [0.465, 1.83, z * 0.46], [Math.PI / 2, 0, z * 0.42]), tube([[0.56, 1.83, z * 0.27], [0.6, 1.82, z * 0.4], [0.55, 1.81, z * 0.56]], 0.011, gris), tube([[0.55, 1.84, z * 0.3], [0.6, 2.02, z * 0.36], [0.56, 2.16, z * 0.47]], 0.012, noir), lisseB(0.1, noir, [0.55, 2.22, z * 0.5], [0.35, 0.8, 1.15]), lisseB(0.088, mat('#dfe8f0', { metalness: 0.9, roughness: 0.08 }), [0.53, 2.22, z * 0.5], [0.3, 0.76, 1.1]));
  /* arrière : bras, amortisseurs, moteur, porte-bagages, plaque */
  for (const z of [-1, 1]) {
    s.add(bloc(0.62, 0.075, 0.05, gris, [-0.74, 0.47, z * 0.17], [0, 0, 0.06], 0.02), cyl(0.022, 0.022, 0.6, gris, [-1.0, 0.82, z * 0.21], [0, 0, 0.12]), ...[0, 1, 2, 3, 4, 5, 6].map((i) => tore(0.047, 0.012, orange, [-1.02 + i * 0.006, 0.7 + i * 0.045, z * 0.21], [Math.PI / 2, 0.12, 0])));
    s.add(tube([[-0.62, 1.3, z * 0.24], [-0.9, 1.43, z * 0.3], [-1.62, 1.43, z * 0.3]], 0.02, noir), tube([[-1.62, 1.43, z * 0.3], [-1.66, 1.62, z * 0.28], [-1.66, 1.64, 0]], 0.02, noir), tube([[-0.86, 1.1, z * 0.24], [-1.3, 1.42, z * 0.28]], 0.018, noir));
  }
  s.add(cyl(0.12, 0.12, 0.24, sombre, [-1.02, 0.45, 0], [Math.PI / 2, 0, 0]), ...[0, 1, 2, 3, 4].map((i) => cyl(0.017, 0.017, 0.6, noir, [-0.95 - i * 0.16, 1.43, 0], [Math.PI / 2, 0, 0])), cyl(0.085, 0.085, 0.42, gris, [-1.12, 1.26, 0], [Math.PI / 2, 0, 0]), carrosse([[-1.0, 1.08], [-1.34, 1.1], [-1.52, 0.86], [-1.46, 0.84], [-1.28, 1.0], [-1.02, 1.0]], 0.22, noir, 0.025), bloc(0.05, 0.07, 0.26, mat('#ff2a3c', { roughness: 0.25 }), [-1.4, 1.14, 0], [], 0.02), bloc(0.02, 0.15, 0.24, '#f4f4f6', [-1.52, 0.92, 0], [0, 0, -0.35], 0.008));
  /* le colis */
  const carton = mat('#D9A866', { roughness: 0.9 }); const colis = groupe(bloc(0.92, 0.72, 0.8, carton, [0, 0, 0], [], 0.015), bloc(0.93, 0.73, 0.1, mat('#A9743A', { roughness: 0.5 }), [0, 0, 0], [], 0.01), bloc(0.1, 0.73, 0.81, mat('#A9743A', { roughness: 0.5 }), [0.14, 0, 0], [], 0.01),
    ...[1, -1].map((c) => plan(0.3, 0.24, toile(300, 240, (x, l, H) => { x.fillStyle = '#fff'; x.fillRect(0, 0, l, H); ecrit(x, 'ShopLink', 50, l / 2, 60, '#111'); x.fillStyle = '#111'; for (let i = 0; i < 34; i++) x.fillRect(40 + i * 6.5, 110, alea(i) * 5 + 1, 90); }), [-0.24, 0.05, c * 0.4015], [0, c > 0 ? 0 : Math.PI, 0])));
  colis.position.set(-1.2, 1.82, 0); s.add(colis); souder(colis); souder(s, r1, r2, colis);
  const fumee = Array.from({ length: 9 }, (_, i) => { const p = boule(0.17, new THREE.MeshStandardMaterial({ color: '#ffffff', transparent: true, roughness: 1 }), [0, 0, 0]); p.castShadow = false; p.visible = false; return p; });
  const pivot = groupe(s, ...fumee); pivot.rotation.y = -0.5; const g = groupe(pivot); g.userData.duree = 3.2;
  g.userData.agir = (t, u) => { // il recule, cabre, file, revient de l'autre côté, freine en plongeant ; le colis suit avec retard
    const recul = doux(part(u, 0, 0.12)); const file = entree(part(u, 0.12, 0.42)); const revient = u >= 0.46; const x = revient ? -11 * (1 - sortie(part(u, 0.46, 0.8))) : -0.3 * recul + 11.3 * file;
    const cabre = arc(part(u, 0.1, 0.4)) * 0.42; const plonge = arc(part(u, 0.68, 0.84)) * -0.1 + onde(part(u, 0.8, 1), 2, 3) * 0.08; const roul = u > 0.12 && u < 0.78 ? Math.abs(Math.sin(u * 190)) * 0.02 : 0;
    s.visible = !(u > 0.42 && u < 0.46); s.position.set(x, cabre * 0.95 + roul - 0.03 * arc(part(u, 0, 0.14)), 0); s.rotation.z = cabre + plonge; r1.rotation.z = r2.rotation.z = -x / 0.45;
    colis.rotation.z = arc(part(u, 0.12, 0.42)) * 0.12 - arc(part(u, 0.7, 0.86)) * 0.16 + onde(part(u, 0.84, 1), 2.5, 3) * 0.12; colis.position.y = 1.82 + arc(part(u, 0.8, 0.9)) * 0.12;
    fumee.forEach((p, i) => { const v = part(u, 0.1 + i * 0.012, 0.36 + i * 0.012); const w = part(u, 0.7 + i * 0.01, 0.92 + i * 0.01); const q = v > 0 && v < 1 ? v : i % 3 === 0 && w > 0 && w < 1 ? w : 0; p.visible = q > 0; if (!q) return; p.position.set(-1.35 - i * 0.07 - q * (0.5 + alea(i) * 0.8), 0.15 + q * (0.25 + alea(i + 20) * 0.6), (alea(i + 40) - 0.5) * 0.7); p.scale.setScalar(0.4 + sortie(q) * (0.9 + alea(i) * 0.7)); p.material.opacity = 0.8 * (1 - q); });
  };
  return g;
}

/* ---------- Colco : le cartable ---------- */
function cartable() {
  const cuir = '#8C5836'; const sac = groupe(bloc(2.2, 1.75, 0.85, cuir, [0, 0.95, 0], [], 0.16), bloc(1.75, 0.75, 0.22, '#a56a43', [0, 0.52, 0.47], [], 0.08));
  const rabat = groupe(bloc(2.26, 1.02, 0.1, '#2b67a8', [0, -0.46, 0.05], [], 0.05), ...[-0.6, 0.6].map((x) => bloc(0.2, 1.12, 0.05, '#D9A441', [x, -0.52, 0.11], [], 0.02)), ...[-0.6, 0.6].map((x) => bloc(0.3, 0.2, 0.08, mat('#F2D27A', METAL), [x, -1, 0.13], [], 0.03)));
  rabat.position.set(0, 1.8, 0.42); sac.add(rabat, bloc(2.26, 0.1, 0.9, '#2b67a8', [0, 1.82, 0], [], 0.05), tore(0.36, 0.06, '#D9A441', [0, 1.86, 0], [], Math.PI));
  const crayon = groupe(cyl(0.07, 0.07, 1.2, '#F2B94E', [0, 0, 0], [], 6), pose(new THREE.ConeGeometry(0.07, 0.2, 6), '#f3dcb8', [0, 0.7, 0])); crayon.position.set(0.45, 0.05, 0); crayon.rotation.z = -0.12;
  const contenu = groupe(bloc(0.55, 1.2, 0.12, '#D94F2B', [-0.6, 0, 0], [0, 0, 0.08], 0.02), bloc(0.6, 1.15, 0.12, '#ffffff', [-0.05, 0, -0.1], [0, 0, -0.05], 0.02), crayon, bloc(0.2, 1.3, 0.04, '#8FD3EA', [0.75, 0, 0.05], [0, 0, -0.16], 0.01));
  contenu.position.y = 1.05; contenu.visible = false; sac.add(contenu); const g = groupe(sac);
  const affaires = contenu.children.map((o) => [o, o.position.clone(), o.rotation.z]); g.userData.duree = 3;
  g.userData.agir = (t, u) => { // il gigote, le rabat claque, les affaires jaillissent en éventail puis replongent
    const gigote = part(u, 0, 0.16); const ouvre = elan(part(u, 0.15, 0.3)) * (1 - entree(part(u, 0.78, 0.86))); contenu.visible = u > 0.15 && u < 0.84; rabat.rotation.x = -ouvre * 2.1 - Math.abs(onde(part(u, 0.86, 1), 1.5, 3)) * 0.3;
    affaires.forEach(([o, p, rz], i) => { const h = elan(part(u, 0.18 + i * 0.035, 0.4 + i * 0.035)) * (1 - entree(part(u, 0.62 + i * 0.025, 0.76 + i * 0.025))); const c = i - 1.5; o.position.set(p.x + h * c * 0.32, p.y + h * (1.3 + (i % 2) * 0.25) + h * Math.sin(t * 2.6 + i * 1.7) * 0.05, p.z + h * 0.1); o.rotation.set(0, sortie(part(u, 0.18 + i * 0.035, 0.55)) * Math.PI * 2 * (u < 0.84), rz - h * c * 0.16); });
    sac.rotation.z = (gigote > 0 && gigote < 1 ? Math.sin(gigote * 30) * 0.05 : 0) + onde(part(u, 0.86, 1), 2, 3) * 0.05; ecraser(sac, -0.12 * arc(part(u, 0.1, 0.2)) + 0.09 * arc(part(u, 0.18, 0.34)) - 0.1 * arc(part(u, 0.82, 0.92)));
  };
  return g;
}

/* ---------- Contact : la boîte aux lettres française, ses autocollants et l'enveloppe ---------- */
/* Un autocollant : bord blanc, fond, dessin centré. */
const autocollant = (x, [px, py, a, L, h, fond, r], dessin) => {
  x.save(); x.translate(px, py); x.rotate(a); x.shadowColor = 'rgba(0,0,0,.28)'; x.shadowBlur = 9; x.shadowOffsetY = 4; x.fillStyle = '#fff'; x.beginPath(); x.roundRect(-L / 2 - 10, -h / 2 - 10, L + 20, h + 20, r + 8); x.fill();
  x.shadowColor = 'transparent'; x.beginPath(); x.roundRect(-L / 2, -h / 2, L, h, r); x.fillStyle = fond; x.fill(); x.clip(); dessin(L, h); x.restore();
};
const disque = (x, c, px, py, r) => { x.fillStyle = c; x.beginPath(); x.arc(px, py, r, 0, 7); x.fill(); };
const forme = (x, c, ...pts) => { x.fillStyle = c; x.beginPath(); pts.forEach((p) => x.lineTo(...p)); x.closePath(); x.fill(); };
const IMAGES = {
  // une araignée au bout de son fil, sur la ville
  toile: (x) => () => { disque(x, '#ffe9a8', 34, -30, 34); for (const [a, h] of [[-90, 60], [-52, 88], [-8, 52], [34, 96], [70, 66]]) { x.fillStyle = '#17171c'; x.fillRect(a, 90 - h, 34, h); } x.strokeStyle = '#fff'; x.lineWidth = 4; x.beginPath(); x.moveTo(-30, -90); x.lineTo(-30, -18); x.stroke(); disque(x, ROUGE, -30, 6, 22); disque(x, '#fff', -38, 4, 7); disque(x, '#fff', -22, 4, 7); },
  // dunes, deux lunes et le ver des sables
  dune: (x) => () => { disque(x, '#ffe2b0', 46, -48, 18); disque(x, '#fff3d6', 14, -62, 9); forme(x, '#b8561c', [-110, 40], [-30, -8], [50, 44], [110, 12], [110, 100], [-110, 100]); x.strokeStyle = '#6e2f12'; x.lineWidth = 30; x.lineCap = 'round'; x.beginPath(); x.moveTo(-58, 80); x.quadraticCurveTo(-66, -34, 4, -20); x.stroke(); disque(x, '#2a0f06', 10, -18, 13); forme(x, '#dd8a3b', [-110, 66], [10, 40], [110, 74], [110, 100], [-110, 100]); },
  // chapeau, gant blanc et pas de danse sur dalle lumineuse
  michael: (x) => () => { x.fillStyle = '#ffd34d'; x.fillRect(-90, 56, 180, 40); x.strokeStyle = '#17171c'; x.lineWidth = 3; for (let i = -60; i < 90; i += 40) { x.beginPath(); x.moveTo(i, 56); x.lineTo(i * 1.3, 96); x.stroke(); } x.strokeStyle = '#fff'; x.lineCap = 'round'; x.lineWidth = 13; x.beginPath(); x.moveTo(8, 8); x.lineTo(-20, 48); x.moveTo(8, 8); x.lineTo(28, 32); x.lineTo(20, 52); x.stroke(); x.lineWidth = 17; x.beginPath(); x.moveTo(8, 6); x.lineTo(16, -30); x.stroke(); x.lineWidth = 9; x.beginPath(); x.moveTo(16, -26); x.lineTo(46, -8); x.stroke(); disque(x, '#ffd34d', 50, -6, 8); disque(x, '#fff', 20, -48, 11); x.fillStyle = '#fff'; x.fillRect(0, -62, 42, 7); x.fillRect(9, -78, 23, 17); },
  manette: (x) => () => { x.fillStyle = '#f5f5fa'; x.beginPath(); x.roundRect(-72, -34, 144, 70, 34); x.fill(); disque(x, '#f5f5fa', -52, 28, 26); disque(x, '#f5f5fa', 52, 28, 26); x.fillStyle = '#17171c'; x.fillRect(-56, -8, 36, 12); x.fillRect(-44, -20, 12, 36); disque(x, ROUGE, 50, -6, 8); disque(x, '#21c45d', 34, 8, 8); disque(x, '#2F6BFF', 34, -20, 8); disque(x, '#FFC21A', 18, -6, 8); },
  // petit monstre en gros pixels
  monstre: (x) => () => { x.fillStyle = '#5CFF9D'; ['..#...#..', '...#.#...', '.#######.', '##.###.##', '#########', '#.#####.#', '#.#...#.#', '...#.#...'].forEach((l, j) => [...l].forEach((c, i) => { if (c === '#') x.fillRect(-63 + i * 14, -56 + j * 14, 14.5, 14.5); })); },
  // chapeau de paille au ruban rouge
  paille: (x) => () => { x.fillStyle = '#d99a2b'; x.beginPath(); x.ellipse(0, 26, 82, 22, 0, 0, 7); x.fill(); x.fillStyle = '#f2bd4a'; x.beginPath(); x.ellipse(0, 20, 80, 19, 0, 0, 7); x.fill(); x.beginPath(); x.ellipse(0, 14, 46, 56, 0, Math.PI, 0); x.fill(); x.fillStyle = ROUGE; x.fillRect(-46, -4, 92, 18); },
  // boule orange à quatre étoiles
  boule: (x) => () => { disque(x, '#ff9a1f', 0, 0, 66); disque(x, '#ffd08a', -24, -28, 15); for (const [a, b] of [[-18, -10], [20, -16], [-14, 26], [24, 20]]) forme(x, ROUGE, ...Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? 6 : 15; const t = (i / 10) * Math.PI * 2 - Math.PI / 2; return [a + Math.cos(t) * r, b + Math.sin(t) * r]; })); },
  ninja: (x) => () => { x.fillStyle = '#17171c'; x.fillRect(-100, -32, 200, 64); x.fillStyle = '#c9ccd2'; x.beginPath(); x.roundRect(-58, -26, 116, 52, 8); x.fill(); x.strokeStyle = '#17171c'; x.lineWidth = 6; x.beginPath(); for (let i = 0; i < 40; i++) { const t = i * 0.3; x.lineTo(Math.cos(t) * t * 1.5, Math.sin(t) * t * 1.5); } x.stroke(); },
  // montante rouge, blanche et noire, de profil
  basket: (x) => () => { x.lineJoin = 'round'; forme(x, ROUGE, [-60, -58], [-16, -62], [-10, -22], [30, 0], [66, 10], [72, 34], [-66, 34]); forme(x, '#ffffff', [-40, -8], [-8, -14], [24, 6], [30, 32], [-44, 32]); x.strokeStyle = '#17171c'; x.lineWidth = 3; x.strokeRect(-41, 30, 1, 1); forme(x, '#17171c', [-62, -62], [-14, -66], [-12, -52], [-62, -46]); x.lineWidth = 5; for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(-24 + i * 11, -36 + i * 12); x.lineTo(-4 + i * 11, -42 + i * 12); x.stroke(); } x.fillStyle = '#e9e9ee'; x.beginPath(); x.roundRect(-70, 32, 146, 20, 9); x.fill(); x.fillStyle = '#17171c'; x.fillRect(-68, 46, 142, 6); },
  // la cathédrale et sa flèche unique
  cathedrale: (x) => () => { disque(x, '#ffc9a8', 44, -56, 20); x.fillStyle = '#5b1f2a'; x.fillRect(-46, -20, 92, 130); forme(x, '#5b1f2a', [-44, -20], [-36, -58], [-27, -104], [-18, -58], [-10, -20]); disque(x, '#ffd34d', 0, 18, 15); disque(x, '#5b1f2a', 0, 18, 6); for (const c of [-30, 0, 30]) { x.fillStyle = '#ffc9a8'; x.beginPath(); x.moveTo(c - 9, 110); x.lineTo(c - 9, 66); x.quadraticCurveTo(c, 46, c + 9, 66); x.lineTo(c + 9, 110); x.fill(); } },
  clap: (x) => () => { x.fillStyle = '#fff'; x.fillRect(-64, -14, 128, 72); x.save(); x.translate(-64, -20); x.rotate(-0.2); for (let i = 0; i < 6; i++) { x.fillStyle = i % 2 ? '#fff' : '#17171c'; x.fillRect(i * 22, -18, 22, 22); } x.restore(); ecrit(x, 'ACTION', 30, 0, 24, '#17171c'); },
  ballon: (x) => () => { disque(x, '#f08a2c', 0, 0, 72); x.strokeStyle = '#17171c'; x.lineWidth = 6; for (const [a, b, c, d, e] of [[0, 0, 72, 0, 7], [-92, 0, 62, -0.95, 0.95], [92, 0, 62, 2.2, 4.1]]) { x.beginPath(); x.arc(a, b, c, d, e); x.stroke(); } x.beginPath(); x.moveTo(-72, 0); x.lineTo(72, 0); x.moveTo(0, -72); x.lineTo(0, 72); x.stroke(); },
  mot: (x, t, taille, c = '#fff') => () => ecrit(x, t, taille, 0, 4, c),
};
function boite() {
  const jaune = '#FFC800'; const bleu = '#17479E'; const b = groupe(); const m = mat(jaune, { roughness: 0.42 });
  const face = (l, H, dessin, fond = jaune) => toile(l, H, (x) => { x.fillStyle = fond; x.fillRect(0, 0, l, H); dessin(x); });
  // le coffre est creux : on voit l'intérieur quand la porte s'ouvre
  b.add(bloc(1.5, 0.07, 1.05, m, [0, 0.035, 0], [], 0.03), bloc(0.07, 1.6, 1.05, m, [-0.715, 0.8, 0], [], 0.03), bloc(0.07, 1.6, 1.05, m, [0.715, 0.8, 0], [], 0.03), bloc(1.5, 1.6, 0.07, m, [0, 0.8, -0.49], [], 0.03), bloc(1.6, 0.13, 1.2, m, [0, 1.63, 0.03], [], 0.06), bloc(1.5, 0.42, 0.1, m, [0, 1.37, 0.475], [], 0.03));
  b.add(bloc(0.98, 0.13, 0.03, '#0d0d10', [0, 1.41, 0.52], [], 0.03), bloc(1.06, 0.05, 0.11, m, [0, 1.505, 0.565], [0.5, 0, 0], 0.02), plan(1.3, 0.13, face(1040, 104, (x) => ecrit(x, 'LETTRES ET MESSAGES', 62, 520, 56), bleu), [0, 1.24, 0.527]));
  const eclaire = (o) => { o.material = new THREE.MeshStandardMaterial({ map: o.material.map, emissive: '#ffffff', emissiveMap: o.material.map, emissiveIntensity: 0.42, roughness: 0.6 }); return o; };
  b.add(eclaire(plan(1.36, 1.1, face(1360, 1100, (x) => {
    [[270, 220, -0.08, 1.5, 200, 200, '#3a5bd9', IMAGES.toile(x)], [690, 225, 0.06, 1.5, 220, 200, '#f0a24a', IMAGES.dune(x)], [1090, 225, -0.05, 1.5, 200, 205, '#2a2350', IMAGES.michael(x)], [270, 560, 0.07, 1.45, 210, 160, '#7B5CFF', IMAGES.manette(x)], [690, 570, -0.05, 1.5, 230, 140, '#17171c', IMAGES.mot(x, '</>', 100, '#5CFF9D')], [1090, 565, 0.08, 1.5, 180, 180, '#fff1d0', IMAGES.boule(x)], [270, 880, -0.06, 1.45, 200, 170, '#8fd3ea', IMAGES.basket(x)], [690, 880, 0.05, 1.45, 200, 170, ROUGE, IMAGES.clap(x)], [1090, 880, -0.07, 1.45, 170, 170, '#17171c', IMAGES.ballon(x)]]
      .forEach(([px, py, a, e, L, h, f, d]) => { x.save(); x.translate(px, py); x.scale(e, e); autocollant(x, [0, 0, a, L, h, f, 24], d); x.restore(); });
  }), [0, 0.62, -0.45])), ...[-1, 1].map((c) => eclaire(plan(0.86, 1.1, face(860, 1100, (x) => {
    (c < 0 ? [[430, 260, 0.08, '#e9574b', IMAGES.cathedrale(x)], [430, 720, -0.08, '#8fd3ea', IMAGES.paille(x)]] : [[430, 260, -0.08, '#17171c', IMAGES.monstre(x)], [430, 720, 0.08, '#e05a1f', IMAGES.ninja(x)]])
      .forEach(([px, py, a, f, d]) => { x.save(); x.translate(px, py); x.scale(1.9, 1.9); autocollant(x, [0, 0, a, 210, 190, f, 24], d); x.restore(); });
  }), [c * 0.672, 0.62, 0], [0, (-c * Math.PI) / 2, 0]))));
  const porte = groupe(bloc(1.36, 1.06, 0.06, m, [0.68, 0, 0], [], 0.025), plan(1.3, 1.0, face(1300, 1000, (x) => {
    x.strokeStyle = '#d9a800'; x.lineWidth = 6; x.strokeRect(14, 14, 1272, 972);
    autocollant(x, [205, 180, -0.1, 200, 190, '#3a5bd9', 24], IMAGES.toile(x)); autocollant(x, [480, 170, 0.07, 200, 190, '#f0a24a', 24], IMAGES.dune(x)); autocollant(x, [760, 180, -0.06, 190, 200, '#2a2350', 24], IMAGES.michael(x)); autocollant(x, [1070, 170, 0.1, 250, 170, '#17171c', 26], IMAGES.mot(x, '</>', 108, '#FF3B52'));
    autocollant(x, [200, 480, 0.09, 190, 190, '#7B5CFF', 95], IMAGES.manette(x)); autocollant(x, [1090, 460, -0.09, 200, 190, '#17171c', 24], IMAGES.monstre(x));
    autocollant(x, [645, 480, 0, 520, 190, '#ffffff', 14], () => { ecrit(x, 'TIMÉO', 96, 0, -26, '#17171c'); ecrit(x, 'Levée : tous les jours', 32, 0, 54, bleu); });
    autocollant(x, [190, 800, -0.08, 200, 180, '#8fd3ea', 24], IMAGES.paille(x)); autocollant(x, [440, 800, 0.1, 170, 170, '#fff1d0', 85], IMAGES.boule(x)); autocollant(x, [700, 805, -0.05, 230, 130, '#e05a1f', 20], IMAGES.ninja(x)); autocollant(x, [950, 800, 0.08, 180, 170, ROUGE, 24], IMAGES.clap(x)); autocollant(x, [1165, 790, -0.1, 180, 160, '#8fd3ea', 24], IMAGES.basket(x));
  }), [0.68, 0, 0.032]), plan(1.3, 1.0, face(1300, 1000, (x) => { autocollant(x, [400, 330, -0.08, 420, 240, '#17171c', 30], IMAGES.mot(x, 'sudo ouvre', 68, '#5CFF9D')); autocollant(x, [930, 330, 0.1, 190, 190, '#fff1d0', 95], IMAGES.boule(x)); autocollant(x, [420, 700, 0.07, 230, 130, '#e05a1f', 20], IMAGES.ninja(x)); autocollant(x, [900, 700, -0.07, 190, 200, '#2a2350', 24], IMAGES.michael(x)); }), [0.68, 0, -0.032], [0, Math.PI, 0]), boule(0.035, '#8d93a0', [1.27, 0.0, 0.05]));
  porte.position.set(-0.68, 0.61, 0.5); b.add(porte);
  const cotes = (s, dessin) => plan(0.94, 1.42, face(752, 1136, dessin), [s * 0.752, 0.78, 0], [0, (s * Math.PI) / 2, 0]);
  b.add(cotes(1, (x) => { autocollant(x, [230, 240, -0.1, 200, 190, '#f0a24a', 24], IMAGES.dune(x)); autocollant(x, [530, 330, 0.12, 190, 190, '#17171c', 95], IMAGES.monstre(x)); autocollant(x, [370, 640, -0.06, 420, 170, bleu, 26], IMAGES.mot(x, 'NEW GAME +', 58)); autocollant(x, [250, 910, 0.1, 170, 170, '#8fd3ea', 85], IMAGES.boule(x)); autocollant(x, [530, 900, -0.1, 180, 170, ROUGE, 24], IMAGES.clap(x)); }),
    cotes(-1, (x) => { autocollant(x, [240, 250, 0.1, 190, 200, '#2a2350', 24], IMAGES.michael(x)); autocollant(x, [530, 300, -0.1, 200, 190, '#3a5bd9', 24], IMAGES.toile(x)); autocollant(x, [370, 620, 0.06, 400, 170, '#17171c', 26], IMAGES.mot(x, 'git commit', 60, '#5CFF9D')); autocollant(x, [240, 900, -0.1, 200, 180, '#fff1d0', 24], IMAGES.paille(x)); autocollant(x, [530, 900, 0.08, 190, 190, '#7B5CFF', 95], IMAGES.manette(x)); }));
  b.position.y = 0.82; b.rotation.y = 0.12;
  const pied = groupe(bloc(0.3, 0.8, 0.3, '#5b616c', [0, 0.42, 0], [], 0.03), bloc(0.95, 0.07, 0.75, '#474c55', [0, 0.035, 0], [], 0.03)); pied.rotation.y = 0.12;

  /* L'enveloppe : rabat en relief, cachet de cire et liseré par avion ; timbre et adresse au dos. */
  const l = 0.98, H = 0.64; const papier = '#fffaf0'; const liseré = (x, L, h) => { x.fillStyle = papier; x.fillRect(0, 0, L, h); x.save(); x.beginPath(); x.rect(0, 0, L, h); x.rect(26, 26, L - 52, h - 52); x.clip('evenodd'); for (let i = -h; i < L + h; i += 96) { forme(x, ROUGE, [i, 0], [i + 34, 0], [i + 34 - h, h], [i - h, h]); forme(x, bleu, [i + 48, 0], [i + 82, 0], [i + 82 - h, h], [i + 48 - h, h]); } x.restore(); };
  const devant = toile(980, 640, (x, L, h) => { liseré(x, L, h); x.strokeStyle = '#d8cfbd'; x.lineWidth = 5; x.beginPath(); x.moveTo(26, h - 26); x.lineTo(L * 0.4, h * 0.5); x.moveTo(L - 26, h - 26); x.lineTo(L * 0.6, h * 0.5); x.stroke(); });
  const dos = toile(980, 640, (x, L, h) => { liseré(x, L, h); autocollant(x, [830, 160, 0.05, 150, 170, '#3a5bd9', 4], IMAGES.toile(x)); x.fillStyle = '#17171c'; x.font = '800 condensed 87px "Open Sans", sans-serif'; x.textAlign = 'left'; x.fillText('Timéo', 330, 380); x.font = '600 condensed 48px "Open Sans", sans-serif'; x.fillText('Strasbourg', 330, 450); });
  const tri = new THREE.Shape(); tri.moveTo(-l / 2 + 0.02, 0); tri.lineTo(l / 2 - 0.02, 0); tri.lineTo(0.05, -H * 0.57); tri.quadraticCurveTo(0, -H * 0.62, -0.05, -H * 0.57); tri.closePath();
  const rabat = groupe(pose(new THREE.ExtrudeGeometry(tri, { depth: 0.006, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2 }), '#f3e9d6')); rabat.position.set(0, H / 2 - 0.01, 0.02); rabat.rotation.x = -0.05;
  const cachet = groupe(cyl(0.088, 0.096, 0.03, '#B3122B', [0, 0, 0], [Math.PI / 2, 0, 0], 24), tore(0.066, 0.009, '#d6243f', [0, 0, 0.016]), boule(0.02, '#d6243f', [0, 0.016, 0.016]), boule(0.027, '#d6243f', [0, -0.018, 0.014]), ...[-1, 1].flatMap((c) => [0.03, 0.005, -0.022].map((y, i) => tube([[0, y * 0.5, 0.017], [c * 0.034, y + 0.012 * (1 - i), 0.02], [c * 0.048, y + 0.026 * (1 - i), 0.017]], 0.005, '#d6243f')))); cachet.position.set(0, -0.045, 0.045);
  const lettre = groupe(bloc(l, H, 0.024, papier, [0, 0, 0], [], 0.01), plan(l - 0.012, H - 0.012, devant, [0, 0, 0.0135]), plan(l - 0.012, H - 0.012, dos, [0, 0, -0.0135], [0, Math.PI, 0]), rabat, cachet);
  const g = groupe(b, pied, lettre); const fente = new THREE.Vector3(0.06, 2.23, 0.55); const depart = new THREE.Vector3(1.28, 2.55, 0.75);
  const envois = Array.from({ length: 7 }, (_, i) => { const p = groupe(bloc(0.3, 0.2, 0.012, papier, [0, 0, 0], [], 0.004), plan(0.29, 0.19, devant, [0, 0, 0.008])); p.visible = false; g.add(p); return p; }); g.userData.duree = 3.6;
  g.userData.agir = (t, u) => { // la lettre prend son élan, plonge dans la fente ; la boîte avale, puis la porte s'ouvre et le courrier s'envole
    const e = doux(part(u, 0.08, 0.3)); const recul = arc(part(u, 0, 0.12)); const retour = part(u, 0.88, 1); lettre.visible = u < 0.3 || u > 0.88;
    lettre.position.lerpVectors(depart, fente, u > 0.88 ? 0 : e); lettre.position.x += recul * 0.25; lettre.position.y += (u > 0.88 ? 0 : arc(e) * 0.75) + Math.sin(t * 1.6) * 0.06 * (1 - e * (u < 0.88)); const w = u > 0.88 ? 0 : e;
    lettre.rotation.set(-0.08 - w * 1.4, -0.35 + Math.sin(t * 0.8) * 0.25 * (1 - w) + doux(part(u, 0.08, 0.24)) * Math.PI * 2 * (u < 0.88), 0.14 * (1 - w) + recul * 0.3); lettre.scale.setScalar(u > 0.88 ? Math.max(0.01, elan(retour)) : 1 - part(w, 0.75, 1) * 0.6);
    const avale = part(u, 0.29, 0.46); ecraser(b, -0.16 * arc(part(avale, 0, 0.4)) + 0.12 * arc(part(avale, 0.35, 0.75)) - 0.05 * arc(part(avale, 0.7, 1)) + onde(part(u, 0.46, 0.6), 2, 3) * 0.05 - 0.05 * arc(part(u, 0.82, 0.88)));
    porte.rotation.y = -1.95 * (1 - doux(part(u, 0.02, 0.2)) + elan(part(u, 0.46, 0.6))) - Math.sin(t * 1.3) * 0.03;
    envois.forEach((p, i) => { const v = part(u, 0.49 + i * 0.018, 0.78 + i * 0.018); p.visible = v > 0 && v < 1; if (!p.visible) return; const q = sortie(v); p.position.set(0.1 + q * (0.5 + alea(i) * 1.5), 1.35 + q * (0.5 + alea(i + 10) * 1.5) - v * v * 0.7, 0.75 + q * (0.5 + alea(i + 20) * 0.9)); p.rotation.set(v * 5 * (i % 2 ? 1 : -1), v * 6 + i, Math.sin(v * 9 + i) * 0.5); p.scale.setScalar(Math.min(1, v * 6) * (1 - entree(v))); });
  };
  return g;
}

/* ---------- Contact : un coin de sa chambre, avec le bureau de joueur, les affiches et les baskets ---------- */
function chambre() {
  const g = groupe(); const boiteL = boite(); boiteL.scale.setScalar(0.7); boiteL.position.set(-2.0, 0, 0.75);
  const noir = mat('#17171c', { roughness: 0.5 }); const lampes = []; const lum = (c, i = 1) => { const m = new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: i, roughness: 0.4 }); lampes.push([m, i]); return m; }; const ecran = (l, H, t, pos, rot) => { const o = pose(new THREE.PlaneGeometry(l, H), new THREE.MeshBasicMaterial({ map: t }), pos, rot); o.castShadow = false; return o; };
  const mur = mat('#3B3568', { roughness: 0.95 }); const fixe = groupe(bloc(6.1, 3.5, 0.12, mur, [0.3, 1.75, -1.25], [], 0.02), bloc(0.12, 3.5, 1.5, mur, [-2.69, 1.75, -0.5], [], 0.02), bloc(5.9, 0.12, 0.05, '#ffffff', [0.33, 0.08, -1.17], [], 0.01), bloc(6.1, 0.05, 3.1, mat('#C98F5B', { roughness: 0.8 }), [0.3, -0.02, 0.24], [], 0.02), ...[-0.9, -0.3, 0.3, 0.9, 1.5].map((z) => bloc(6.0, 0.004, 0.012, '#8f5f38', [0.3, 0.006, z], [], 0.001)), cyl(1.05, 1.05, 0.02, '#E3122B', [0.55, 0.012, 0.75], [], 64), cyl(0.9, 0.9, 0.024, '#17171c', [0.55, 0.013, 0.75], [], 64));
  /* le bureau */
  fixe.add(bloc(2.5, 0.07, 0.78, noir, [0.45, 0.92, -0.76], [], 0.025), bloc(2.5, 0.025, 0.02, lum('#FF2E88', 0.9), [0.45, 0.9, -0.365], [], 0.008), ...[-0.68, 1.58].flatMap((x) => [bloc(0.09, 0.9, 0.09, ROUGE, [x, 0.46, -0.76], [], 0.02), bloc(0.1, 0.06, 0.7, noir, [x, 0.03, -0.76], [], 0.02)]), bloc(2.0, 0.03, 0.02, lum('#6A5CFF'), [0.45, 1.02, -1.17], [], 0.01));
  const jeu = toile(1200, 520, (x, l, H) => { // un jeu de toits, en gros pixels
    const c = x.createLinearGradient(0, 0, 0, H); c.addColorStop(0, '#24106b'); c.addColorStop(0.6, '#d6337a'); c.addColorStop(1, '#ff9a4d'); x.fillStyle = c; x.fillRect(0, 0, l, H); disque(x, '#ffe9a8', 900, 170, 70);
    for (let i = 0; i < 20; i++) { const h = 120 + alea(i) * 210; x.fillStyle = i % 2 ? '#1a0f42' : '#26175c'; x.fillRect(i * 62, H - h, 58, h); x.fillStyle = '#ffd34d'; for (let j = 0; j < 9; j++) if (alea(i * 9 + j) > 0.45) x.fillRect(i * 62 + 10 + (j % 3) * 14, H - h + 16 + Math.floor(j / 3) * 26, 8, 12); }
    x.strokeStyle = '#fff'; x.lineWidth = 5; x.beginPath(); x.moveTo(820, 0); x.lineTo(560, 230); x.stroke(); x.fillStyle = ROUGE; x.fillRect(535, 225, 30, 30); x.fillStyle = '#17171c'; x.fillRect(525, 255, 40, 44); x.fillRect(500, 292, 34, 14); x.fillRect(545, 296, 14, 34); x.fillStyle = '#fff'; x.fillRect(541, 234, 8, 9); x.fillRect(553, 234, 8, 9);
    for (let i = 0; i < 3; i++) { x.fillStyle = ROUGE; ['.#.#.', '#####', '#####', '.###.', '..#..'].forEach((r, j) => [...r].forEach((v, k) => v === '#' && x.fillRect(40 + i * 70 + k * 10, 36 + j * 10, 10, 10))); } ecrit(x, 'NIVEAU 7', 44, 1040, 60, '#fff');
  });
  const code = toile(360, 560, (x, l, H) => { x.fillStyle = '#12121a'; x.fillRect(0, 0, l, H); for (let i = 0; i < 24; i++) { x.fillStyle = ['#FF3B52', '#5CFF9D', '#FFC21A', '#8FAEFF', '#ffffff'][i % 5]; x.fillRect(24 + (i % 4) * 22, 22 + i * 22, 50 + alea(i + 3) * 170, 10); } });
  fixe.add(bloc(1.24, 0.58, 0.05, noir, [0.3, 1.42, -0.95], [], 0.02), ecran(1.18, 0.51, jeu, [0.3, 1.425, -0.923]), bloc(0.08, 0.22, 0.06, noir, [0.3, 1.06, -0.98]), bloc(0.42, 0.02, 0.24, noir, [0.3, 0.965, -0.93], [], 0.01), bloc(0.42, 0.66, 0.05, noir, [-0.6, 1.42, -0.86], [0, 0.4, 0], 0.02), ecran(0.37, 0.6, code, [-0.589, 1.42, -0.834], [0, 0.4, 0]), bloc(0.24, 0.02, 0.2, noir, [-0.6, 0.965, -0.86], [], 0.01), bloc(0.05, 0.2, 0.05, noir, [-0.6, 1.05, -0.89]));
  fixe.add(bloc(1.05, 0.008, 0.36, '#23233a', [0.33, 0.96, -0.58], [], 0.004), bloc(0.58, 0.03, 0.19, noir, [0.2, 0.978, -0.56], [], 0.01), ...Array.from({ length: 40 }, (_, i) => bloc(0.043, 0.02, 0.034, lum(['#FF2E88', '#7B5CFF', '#2F9BFF', '#21D4A8', '#FFC21A'][Math.floor((i % 10) / 2)], 0.55), [-0.05 + (i % 10) * 0.0555, 0.998, -0.625 + Math.floor(i / 10) * 0.043], [], 0.008)), lisseB(0.045, noir, [0.68, 0.985, -0.56], [0.8, 0.6, 1.25]), bloc(0.012, 0.012, 0.04, lum('#FF2E88'), [0.68, 1.01, -0.58], [], 0.004));
  /* la tour et le casque */
  fixe.add(bloc(0.34, 0.72, 0.62, noir, [1.42, 1.32, -0.82], [], 0.03), bloc(0.29, 0.66, 0.01, mat('#0b0b12', { roughness: 0.15 }), [1.42, 1.32, -0.508], [], 0.005), ...['#FF2E88', '#7B5CFF', '#2F9BFF'].flatMap((c, i) => [tore(0.082, 0.012, lum(c, 1.1), [1.42, 1.1 + i * 0.215, -0.5]), ...[0, 1, 2, 3, 4].map((k) => bloc(0.065, 0.02, 0.006, lum(c, 0.45), [1.42 + Math.cos(k * 1.257) * 0.036, 1.1 + i * 0.215 + Math.sin(k * 1.257) * 0.036, -0.5], [0, 0, k * 1.257 + 0.4], 0.003)), boule(0.014, noir, [1.42, 1.1 + i * 0.215, -0.495])]));
  fixe.add(cyl(0.012, 0.012, 0.3, noir, [1.08, 1.1, -0.86]), cyl(0.07, 0.08, 0.02, noir, [1.08, 0.965, -0.86]), tore(0.11, 0.016, ROUGE, [1.08, 1.23, -0.86], [], Math.PI), ...[-1, 1].map((c) => cyl(0.05, 0.05, 0.05, noir, [1.08 + c * 0.11, 1.2, -0.86], [0, 0, Math.PI / 2])));
  /* les affiches */
  const affiche = (px, py, l, fond, dessin, titre, encre = '#fff', rot = 0) => { const H = l * 1.36; fixe.add(bloc(l + 0.04, H + 0.04, 0.02, '#f6f1e6', [px, py, -1.18], [0, 0, rot], 0.004), plan(l, H, toile(400, 544, (x) => { x.fillStyle = fond; x.fillRect(0, 0, 400, 544); x.save(); x.beginPath(); x.rect(0, 0, 400, 430); x.clip(); x.translate(200, 225); x.scale(2.05, 2.05); dessin(x)(); x.restore(); ecrit(x, titre, titre.length > 9 ? 40 : 58, 200, 486, encre); }), [px, py, -1.168], [0, 0, rot])); };
  const H1 = 2.86; affiche(-2.2, H1, 0.68, '#3a5bd9', IMAGES.toile, 'SPIDER', '#fff', 0.02); affiche(-1.4, H1 + 0.02, 0.68, '#f0a24a', IMAGES.dune, 'DUNE', '#3a1606', -0.02); affiche(-0.6, H1 - 0.02, 0.68, '#2a2350', IMAGES.michael, 'MICHAEL', '#ffd34d', 0.015);
  affiche(0.2, H1 + 0.02, 0.68, '#8fd3ea', IMAGES.paille, 'PIRATES', '#17171c', -0.015); affiche(1.0, H1, 0.68, '#ffffff', IMAGES.basket, 'BASKETS', ROUGE, 0.02); affiche(1.8, H1 + 0.01, 0.68, '#e9574b', IMAGES.cathedrale, 'STRASBOURG', '#fff', -0.02);
  affiche(-1.5, 1.86, 0.56, '#fff1d0', IMAGES.boule, 'KAMÉ', ROUGE, 0.03); affiche(-2.2, 1.84, 0.56, '#111113', (x) => IMAGES.mot(x, '</>', 78, '#FF3B52'), 'DEV', '#fff', -0.02);
  /* le panier de basket, son filet et le ballon */
  const PX = 2.74; const PY = 2.52; const orange = mat('#E2571E', { roughness: 0.45 }); const corde = mat('#ffffff', { roughness: 0.9 });
  fixe.add(bloc(0.9, 0.7, 0.035, '#ffffff', [PX, PY + 0.24, -1.13], [], 0.02), plan(0.86, 0.66, toile(516, 396, (x, l, H) => { x.fillStyle = '#ffffff'; x.fillRect(0, 0, l, H); x.strokeStyle = ROUGE; x.lineWidth = 16; x.strokeRect(12, 12, l - 24, H - 24); x.strokeRect(l / 2 - 96, H - 196, 192, 136); }), [PX, PY + 0.24, -1.11]),
    tore(0.23, 0.015, orange, [PX, PY, -0.83], [Math.PI / 2, 0, 0]), bloc(0.16, 0.07, 0.08, orange, [PX, PY - 0.01, -1.08], [], 0.01));
  const filet = groupe(); for (let i = 0; i < 12; i++) for (const s of [-1, 1]) { const pt = (k) => { const a = ((i + s * k * 0.5) / 12) * Math.PI * 2; const ray = 0.225 - 0.085 * Math.sin((k / 4) * 1.5); return [Math.cos(a) * ray, -k * 0.085, Math.sin(a) * ray]; }; filet.add(pose(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([0, 1, 2, 3, 4].map((k) => new THREE.Vector3(...pt(k)))), 10, 0.0055, 5), corde)); }
  souder(filet); filet.position.set(PX, PY, -0.83);
  const cuirB = new THREE.MeshStandardMaterial({ roughness: 0.75, map: toile(1024, 512, (x, l, H) => { x.fillStyle = '#E8762B'; x.fillRect(0, 0, l, H); x.fillStyle = 'rgba(90,30,0,.16)'; for (let i = 0; i < 2600; i++) x.fillRect(alea(i) * l, alea(i + 9000) * H, 3, 3); x.strokeStyle = '#1b1414'; x.lineWidth = 9; x.beginPath(); x.moveTo(0, H / 2); x.lineTo(l, H / 2); for (const a of [0, 256, 512, 768, 1024]) { x.moveTo(a, 0); x.lineTo(a, H); } x.stroke(); for (const a of [128, 640]) { x.beginPath(); x.ellipse(a, H / 2, 74, 178, 0, 0, 7); x.stroke(); } }) });
  const ballon = pose(new THREE.SphereGeometry(0.15, 36, 24), cuirB); const SOL = [-0.72, 0.15, 1.05];
  const lancer = (u) => { // tir, panier, rebonds, puis il revient à sa place
    const v = part(u, 0.04, 0.3); const w = part(u, 0.3, 0.42); const x = part(u, 0.42, 0.94); const y0 = PY + 0.1;
    if (u < 0.3) { ballon.position.set(SOL[0] + (PX - SOL[0]) * v, SOL[1] + (y0 - SOL[1]) * v + arc(v) * 0.75, SOL[2] + (-0.83 - SOL[2]) * v); } else if (u < 0.42) ballon.position.set(PX, y0 + (0.65 - y0) * entree(w) ** 0.7, -0.83 + w * 0.35);
    else { const n = x * 4; ballon.position.set(PX + (SOL[0] - PX) * sortie(x), 0.15 + 0.5 * (1 - doux(part(x, 0.15, 0.55))) + arc(n % 1) * 0.95 * 0.42 ** Math.floor(n) * (x < 1), -0.48 + (SOL[2] + 0.48) * sortie(x)); }
    ballon.rotation.x = -u * Math.PI * 6; filet.scale.set(1 + 0.12 * arc(part(u, 0.3, 0.36)), 1 + 0.35 * onde(part(u, 0.31, 0.5), 2, 3), 1 + 0.12 * arc(part(u, 0.3, 0.36)));
  }; lancer(0);
  /* les meubles */
  fixe.add(meuble('bedDouble', 0.62, [2.5, 0, -0.2], 0, { carpet: '#E3122B', carpetWhite: '#ffffff', wood: '#2a2350', metal: '#17171c' }), meuble('bear', 0.42, [2.95, 0.42, -0.72], -0.5, { fur: '#8a5a34' }),
    meuble('pottedPlant', 1.0, [-0.98, 0, -0.85], 0.4, { plant: '#21A35A', wood: '#E8C08A' }), meuble('lampRoundFloor', 1.75, [1.72, 0, -0.95], 2.4, { lamp: lum('#FFD98A', 0.9), metal: '#17171c' }), meuble('books', 0.13, [-0.32, 0.955, -0.55], 0.3), meuble('plantSmall1', 0.2, [0.86, 0.955, -0.98], 0, { plant: '#21A35A', wood: '#E3122B' }));
  /* l'étagère à baskets */
  const bois = mat('#E8C08A', { roughness: 0.8 }); for (const y of [1.28, 1.78]) fixe.add(bloc(1.05, 0.045, 0.34, bois, [2.6, y, -1.02], [], 0.01), bloc(0.98, 0.012, 0.012, lum('#FFC21A', 0.7), [2.6, y - 0.028, -0.86], [], 0.004));
  [[2.32, 1.4, ROUGE], [2.84, 1.4, '#2F6BFF'], [2.32, 1.9, '#21A35A'], [2.84, 1.9, '#7B5CFF']].forEach(([x, y, c]) => { const p = basket(c); p.position.set(x - 0.05, y, -0.98); p.rotation.y = 1.15; p.scale.setScalar(1.15); fixe.add(p); });
  g.add(souder(fixe), boiteL, filet, ballon); g.userData.duree = boiteL.userData.duree; g.userData.agir = (t, u) => { boiteL.userData.agir(t, u); lancer(u); lampes.forEach(([m, i], n) => { m.emissiveIntensity = i * (0.75 + 0.25 * Math.sin(t * 2.4 - n * 0.35)); }); }; g.userData.pivot = boiteL; return g;
}

export const OBJETS = { dossier, chemise, etal, calculatrice, carte, chrono, bobine, scooter, cartable, boite: chambre };
