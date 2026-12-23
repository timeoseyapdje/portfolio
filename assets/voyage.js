// Les décors du film de la page À propos : la chambre de Douala, la cabine au-dessus de Japoma, l'iPhone et la cathédrale.
// Les deux écrans (ordinateur, iPhone) affichent une vraie vue 3D du décor suivant : la caméra y entre sans que la coupe se voie.
import * as THREE from 'three';
import { bloc, cyl, groupe, mat, modele, nuit, pose, toile, tore } from '#objets';

const V = (...p) => new THREE.Vector3(...p);
const deuxTons = (m, jour, soir) => { const a = new THREE.Color(jour), b = new THREE.Color(soir); return () => m.color.lerpColors(a, b, nuit.value); };
const image = (l, H, dessin, o = {}) => new THREE.MeshBasicMaterial({ map: toile(l, H, dessin), transparent: true, toneMapped: false, ...o });
const texte = (x, t, taille, cx, cy, couleur, gras = 700, serre = '') => { x.fillStyle = couleur; x.textBaseline = 'alphabetic'; x.font = `${gras} ${serre} ${taille}px "Open Sans", sans-serif`; x.fillText(t, cx, cy); };
const carte = (x, a, b, l, h, r, couleur) => { x.fillStyle = couleur; x.beginPath(); x.roundRect(a, b, l, h, r); x.fill(); };

/* ---------- Les pages affichées, dessinées par-dessus la vue ---------- */
export const siteVols = () => image(1536, 1026, (x, l, H) => {
  x.clearRect(0, 0, l, H); x.textAlign = 'left'; const g = x.createLinearGradient(0, 0, 0, 260); g.addColorStop(0, 'rgba(10,22,40,.6)'); g.addColorStop(1, 'rgba(10,22,40,0)'); x.fillStyle = g; x.fillRect(0, 0, l, 260);
  texte(x, 'Hublot', 62, 56, 92, '#fff', 800, 'condensed'); x.textAlign = 'right'; texte(x, 'Vols      Mes voyages      Aide', 34, l - 56, 88, '#fff');
  x.textAlign = 'left'; carte(x, 48, 776, l - 96, 206, 34, '#ffffff'); texte(x, 'Douala → Strasbourg', 86, 92, 876, '#111113', 800, 'condensed'); texte(x, 'Aller simple, 1 voyageur, place côté hublot', 36, 94, 938, '#4b4b55', 600);
  carte(x, l - 470, 826, 376, 106, 24, '#E3122B'); x.textAlign = 'center'; texte(x, 'Choisir ce vol', 42, l - 282, 894, '#fff', 800);
}, { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -40 });
export const siteVille = () => image(860, 1876, (x, l, H) => {
  x.clearRect(0, 0, l, H); const g = x.createLinearGradient(0, 0, 0, 420); g.addColorStop(0, 'rgba(40,16,14,.55)'); g.addColorStop(1, 'rgba(40,16,14,0)'); x.fillStyle = g; x.fillRect(0, 0, l, 420);
  carte(x, l / 2 - 122, 34, 244, 68, 34, '#000'); x.textAlign = 'left'; texte(x, '9:41', 42, 76, 86, '#fff', 700); x.textAlign = 'right'; carte(x, l - 150, 54, 70, 34, 10, '#fff');
  x.textAlign = 'left'; texte(x, 'Visiter Strasbourg', 68, 56, 214, '#fff', 800, 'condensed');
  carte(x, 32, H - 560, l - 64, 520, 60, '#ffffff'); texte(x, 'Cathédrale', 92, 84, H - 440, '#111113', 800, 'condensed'); texte(x, 'Notre-Dame', 92, 84, H - 350, '#111113', 800, 'condensed'); texte(x, '142 mètres, en grès rose des Vosges', 38, 86, H - 280, '#4b4b55', 600);
  carte(x, 84, H - 226, l - 168, 124, 36, '#6E2238'); x.textAlign = 'center'; texte(x, 'Y aller', 50, l / 2, H - 146, '#fff', 800);
}, { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -40 });

/* Un rectangle aux coins ronds, avec sa texture étirée d'un bord à l'autre. */
const arrondi = (l, h, r) => { const s = new THREE.Shape(); const a = -l / 2, b = -h / 2; s.moveTo(a + r, b); s.lineTo(a + l - r, b); s.absarc(a + l - r, b + r, r, -Math.PI / 2, 0); s.lineTo(a + l, b + h - r); s.absarc(a + l - r, b + h - r, r, 0, Math.PI / 2); s.lineTo(a + r, b + h); s.absarc(a + r, b + h - r, r, Math.PI / 2, Math.PI); s.lineTo(a, b + r); s.absarc(a + r, b + r, r, Math.PI, Math.PI * 1.5); return s; };
const vitreRonde = (l, h, r) => { const g = new THREE.ShapeGeometry(arrondi(l, h, r), 10); const p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / l + 0.5, p.getY(i) / h + 0.5); return g; };
const ombrer = (m) => m.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });

/* ---------- Sa chambre à Douala : le soleil par la fenêtre, les rideaux jaunes et le ventilateur ---------- */
function douala(teintes) {
  const g = groupe(); const piece = groupe(); piece.position.set(0.2, 0.02, -0.75); g.add(piece);
  const tissu = new THREE.MeshStandardMaterial({ color: '#F2B705', roughness: 0.9, side: THREE.DoubleSide });
  modele('douala').then((m) => {
    ombrer(m); piece.add(m);
    m.traverse((o) => { if (!o.isMesh) return; const n = o.material.name; const c = { Material: '#4E9C8B', 'Material.001': '#A8734A', 'Material.002': '#CFC4AE', 'Material.008': '#C9C5BC', 'Material.007': '#C2BCB0', 'Material.006': '#6E3A20', 'Material.009': '#8A5230', 'Material.010': '#6E3A20' }[n]; if (c) o.material.color.set(c); if (n === 'Material.001') teintes.push(deuxTons(o.material, c, '#5E4230')); });
  }).catch((e) => console.warn('Chambre de Douala indisponible', e));
  /* le ciel et les palmiers derrière la fenêtre */
  const ciel = new THREE.MeshBasicMaterial({ toneMapped: false, map: toile(512, 512, (x, l) => { const d = x.createLinearGradient(0, 0, 0, l); d.addColorStop(0, '#5DB8F0'); d.addColorStop(1, '#D8F1FB'); x.fillStyle = d; x.fillRect(0, 0, l, l); x.fillStyle = '#B9683F'; x.fillRect(0, 430, l, 90); x.fillStyle = '#9aa3a8'; x.beginPath(); x.moveTo(0, 440); x.lineTo(150, 370); x.lineTo(300, 440); x.fill(); for (const [X, Y] of [[150, 200], [390, 130]]) { x.strokeStyle = '#6b4a2f'; x.lineWidth = 16; x.beginPath(); x.moveTo(X, l); x.quadraticCurveTo(X + 26, 330, X, Y); x.stroke(); x.strokeStyle = '#1F7A3E'; x.lineWidth = 13; for (let k = 0; k < 9; k++) { const a = Math.PI + k * 0.39; x.beginPath(); x.moveTo(X, Y); x.quadraticCurveTo(X + Math.cos(a) * 80, Y + Math.sin(a) * 80 - 20, X + Math.cos(a) * 128, Y + Math.sin(a) * 78 + 34); x.stroke(); } } }) });
  teintes.push(deuxTons(ciel, '#ffffff', '#3a4a86')); const dehors = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.9), ciel); dehors.position.set(-0.33, 1.8, -2.56); piece.add(dehors);
  /* les rideaux jaunes, devant la fenêtre, entrouverts au milieu */
  for (const c of [-1, 1]) { const r = new THREE.PlaneGeometry(0.64, 1.86, 60, 1); const p = r.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 58) * 0.032 * (p.getY(i) > 0 ? 0.7 : 1.15)); r.computeVertexNormals(); piece.add(pose(r, tissu, [-0.33 + c * 0.51, 1.78, -2.13])); }
  piece.add(cyl(0.02, 0.02, 2.0, '#6b4a2f', [-0.33, 2.73, -2.13], [0, 0, Math.PI / 2], 10)); for (const c of [-1, 1]) piece.add(pose(new THREE.SphereGeometry(0.04, 16, 12), '#6b4a2f', [-0.33 + c * 1.0, 2.73, -2.13]));
  piece.add(pose(new THREE.SphereGeometry(0.13, 28, 20), mat('#D9692B', { roughness: 0.8 }), [-1.55, 0.13, 1.75]));
  /* le ventilateur sur pied */
  const pales = groupe(); for (let i = 0; i < 3; i++) { const a = (i * Math.PI * 2) / 3; const p = bloc(0.13, 0.25, 0.012, '#2F6FB5', [Math.sin(a) * 0.14, Math.cos(a) * 0.14, 0], [0.35, 0, -a], 0.006); pales.add(p); }
  const tete = groupe(pales, cyl(0.06, 0.07, 0.2, '#f1f1f1', [0, 0, -0.13], [Math.PI / 2, 0, 0], 20), tore(0.31, 0.013, '#d9dde2', [0, 0, 0.03]), tore(0.17, 0.007, '#d9dde2', [0, 0, 0.06])); for (let i = 0; i < 12; i++) tete.add(cyl(0.005, 0.005, 0.62, '#d9dde2', [0, 0, 0.055], [0, 0, (i * Math.PI) / 12], 5)); tete.position.y = 1.28;
  const ventilo = groupe(tete, cyl(0.022, 0.022, 1.2, '#f1f1f1', [0, 0.62, -0.1], [], 12), cyl(0.24, 0.27, 0.05, '#f1f1f1', [0, 0.03, -0.1], [], 32)); ventilo.position.set(-0.55, 0, -1.75); piece.add(ventilo);
  g.userData.vivre = (t) => { pales.rotation.z = -t * 14; tete.rotation.y = Math.sin(t * 0.7) * 0.7; }; return g;
}

/* ---------- La cabine, coupée comme une maquette, et Douala derrière les hublots ---------- */
export const STADE = V(44, -5, -3); export const HUBLOT = V(0.8, 1.2, 0.72); // celui où la caméra passe
const FENETRES = [-1.38, -0.68, 0.02, 0.72, 1.42]; const LF = 0.42, HF = 0.62;
function avion(teintes) {
  const g = groupe(); const dehors = []; // ce qui n'apparaît que par les hublots
  const paroi = new THREE.MeshStandardMaterial({ color: '#C9CED6', roughness: 0.7 }); const cadre = new THREE.MeshStandardMaterial({ color: '#B4BCC8', roughness: 0.5 });
  const mur = arrondi(3.7, 2.2, 0.12); FENETRES.forEach((z) => { const t = arrondi(LF, HF, LF * 0.42).getPoints(12).map((p) => new THREE.Vector2(p.x + z, p.y + HUBLOT.y - 1.1)); mur.holes.push(new THREE.Path(t)); });
  const dos = new THREE.ExtrudeGeometry(mur, { depth: 0.07, bevelEnabled: false, curveSegments: 14 }); g.add(pose(dos, paroi, [0.8, 1.1, 0], [0, -Math.PI / 2, 0]));
  const anneau = arrondi(LF + 0.1, HF + 0.1, LF * 0.42 + 0.05); anneau.holes.push(new THREE.Path(arrondi(LF - 0.012, HF - 0.012, LF * 0.42).getPoints(12))); const bord = new THREE.ExtrudeGeometry(anneau, { depth: 0.022, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2, curveSegments: 14 });
  const pochoir = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, stencilWrite: true, stencilRef: 1, stencilZPass: THREE.ReplaceStencilOp, side: THREE.DoubleSide });
  FENETRES.forEach((z, i) => {
    g.add(pose(bord, cadre, [0.735, HUBLOT.y, z], [0, -Math.PI / 2, 0])); const v = new THREE.Mesh(vitreRonde(LF, HF, LF * 0.42), pochoir); v.position.set(0.79, HUBLOT.y, z); v.rotation.y = -Math.PI / 2; v.renderOrder = -3; g.add(v);
    if (i === 0 || i === 4) { const s = bloc(0.012, HF * 0.5, LF * 0.97, '#E9ECF0', [0.77, HUBLOT.y + HF * 0.26, z], [], 0.005); g.add(s); } // store à moitié baissé
  });
  g.add(bloc(1.75, 0.07, 3.7, '#3C4657', [-0.04, -0.035, 0], [], 0.03), bloc(0.07, 0.14, 3.7, cadre, [0.7, 0.07, 0], [], 0.02));
  g.add(bloc(0.62, 0.36, 3.7, paroi, [0.48, 2.06, 0], [0, 0, 0.12], 0.12)); for (const z of [-0.93, 0.93]) g.add(bloc(0.02, 0.05, 0.22, '#9AA6B5', [0.165, 1.98, z], [0, 0, 0.12], 0.01)); // les coffres
  const veilleuse = new THREE.MeshBasicMaterial({ color: '#9fd0ff' }); teintes.push(deuxTons(veilleuse, '#ffffff', '#7fa8ff')); g.add(pose(new THREE.BoxGeometry(0.02, 0.02, 3.5), veilleuse, [0.6, 1.84, 0]));
  /* dehors : la ville, la brume et les nuages */
  const brume = new THREE.Color(); const tirBrume = { value: brume }; const JOUR = new THREE.Color('#D3E9F6'), SOIR = new THREE.Color('#1B2748'); teintes.push(() => brume.lerpColors(JOUR, SOIR, nuit.value));
  const parHublot = (m) => { Object.assign(m, { stencilWrite: true, stencilRef: 1, stencilFunc: THREE.EqualStencilFunc }); dehors.push(m); return m; };
  const fond = parHublot(new THREE.MeshBasicMaterial({ side: THREE.BackSide, depthWrite: false, toneMapped: false })); fond.color = brume; const ciel = new THREE.Mesh(new THREE.SphereGeometry(130, 24, 16), fond); ciel.renderOrder = -2; g.add(ciel);
  const ville = groupe(); ville.rotation.set(0, 0.35, 0.9, 'ZYX'); ville.position.copy(STADE).sub(V(9.2, 1, -6).applyEuler(ville.rotation)); g.add(ville); // penchée vers l'avion, comme dans un virage
  const nuage = toile(256, 256, (x, l) => { x.clearRect(0, 0, l, l); for (let i = 0; i < 26; i++) { const a = i * 2.4, r = 52 * Math.sqrt(i / 26); const X = l / 2 + Math.cos(a) * r * 1.35, Y = l / 2 + Math.sin(a) * r * 0.7; const d = x.createRadialGradient(X, Y, 0, X, Y, 46); d.addColorStop(0, 'rgba(255,255,255,.11)'); d.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = d; x.fillRect(0, 0, l, l); } });
  const coton = parHublot(new THREE.SpriteMaterial({ map: nuage, transparent: true, depthWrite: false })); teintes.push(deuxTons(coton, '#ffffff', '#59658f'));
  [[9, -4.5, 5, 7], [13, 1.4, -7, 8], [16, -7, -3, 9], [22, -3, 9, 13], [26, 3, -15, 14], [30, -13, 3, 12], [34, 1, 2, 12], [40, -9, -25, 16], [38, -6, 16, 16]].forEach(([x, y, z, t]) => { const s = new THREE.Sprite(coton); s.position.set(x, y, z); s.scale.set(t, t * 0.62, 1); s.renderOrder = 2; g.add(s); });
  const siegeAvion = groupe(); g.add(siegeAvion);
  modele('avion').then((m) => {
    const s = m.getObjectByName('Siege'), j = m.getObjectByName('Japoma'); ombrer(s); siegeAvion.add(s); const voisin = s.clone(); voisin.position.z -= 1.08; siegeAvion.add(voisin);
    j.traverse((o) => { if (!o.isMesh) return; const M = parHublot(o.material); M.roughness = 1; M.metalness = 0; M.onBeforeCompile = (q) => { q.uniforms.brume = tirBrume; q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vSol;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSol = uvSol(position);').replace('void main() {', 'uniform mat4 versVille; vec2 uvSol(vec3 p) { return (versVille * vec4(p, 1.0)).xz; }\nvoid main() {'); q.uniforms.versVille = { value: o.userData.versVille }; q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vSol; uniform vec3 brume;').replace('#include <opaque_fragment>', 'float loin = smoothstep(0.45, 0.98, length(vSol / vec2(33.0, 42.0))); outgoingLight = mix(outgoingLight, brume, 0.12 + 0.88 * loin);\n#include <opaque_fragment>'); }; });
    j.updateMatrixWorld(true); j.traverse((o) => { if (o.isMesh) o.userData.versVille = o.matrixWorld.clone(); }); ville.add(j); g.userData.neuf?.();
  }).catch((e) => console.warn('Cabine indisponible', e));
  /* une fois la caméra passée par le hublot, il n'y a plus de cabine autour */
  g.userData.dehors = (v) => dehors.forEach((m) => { m.stencilFunc = v ? THREE.AlwaysStencilFunc : THREE.EqualStencilFunc; });
  return g;
}

/* ---------- L'iPhone ---------- */
export const ECRAN_TEL = { l: 0.428, h: 0.934, z: 0.0078 }; export const TAILLE_TEL = 3;
function telephone(vue) {
  const g = groupe(); g.scale.setScalar(TAILLE_TEL); const page = siteVille(); const { l, h, z } = ECRAN_TEL; const geo = vitreRonde(l, h, 0.062);
  const photo = new THREE.Mesh(geo, vue); photo.position.z = z; const site = new THREE.Mesh(geo, page); site.position.z = z + 0.0004; site.renderOrder = 1; g.add(photo, site);
  modele('iphone').then((m) => { ombrer(m); g.add(m); m.traverse((o) => { if (o.isMesh && o.material.name === '17ProMax_color') o.material.color.set('#6E2238'); if (o.isMesh && o.material.name === '17ProMax_color2') o.material.color.set('#7A2A42'); }); }).catch((e) => console.warn('iPhone indisponible', e));
  g.userData.page = page; return g;
}

/* ---------- La cathédrale ---------- */
function cathedrale() {
  const g = groupe(); const parvis = pose(new THREE.CylinderGeometry(9.5, 9.5, 0.06, 72), mat('#B08C7C', { roughness: 0.95 }), [0, 0.0, -5]); g.add(parvis);
  modele('cathedrale').then((m) => { ombrer(m); m.position.y = 0.03; g.add(m); g.userData.neuf?.(); }).catch((e) => console.warn('Cathédrale indisponible', e)); return g;
}

/* ---------- Tout le voyage ---------- */
export function creerVoyage(scene, places) {
  const teintes = []; const cible = (l, h) => { const c = new THREE.WebGLRenderTarget(l, h, { type: THREE.HalfFloatType, samples: 4, stencilBuffer: true }); return c; };
  const vues = { vol: cible(2048, 1368), ville: cible(1024, 2234) }; const affiche = (c) => new THREE.MeshBasicMaterial({ map: c.texture, toneMapped: false });
  const D = { douala: douala(teintes), avion: avion(teintes), telephone: telephone(affiche(vues.ville)), cathedrale: cathedrale() };
  for (const n in D) { D[n].applyMatrix4(places[n]); D[n].visible = false; scene.add(D[n]); }
  const o = { decors: D, vues, vol: affiche(vues.vol), pageVol: siteVols(), pageVille: D.telephone.userData.page, sale: true, vivre(t) { teintes.forEach((f) => f()); for (const n in D) if (D[n].visible) D[n].userData.vivre?.(t); } };
  D.avion.userData.neuf = D.cathedrale.userData.neuf = () => { o.sale = true; }; return o;
}
