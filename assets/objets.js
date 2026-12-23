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
export const pose = (geo, m, [x = 0, y = 0, z = 0] = [], [rx = 0, ry = 0, rz = 0] = []) => {
  const o = new THREE.Mesh(geo, typeof m === 'string' ? mat(m) : m);
  o.position.set(x, y, z); o.rotation.set(rx, ry, rz);
  o.castShadow = o.receiveShadow = true;
  return o;
};
export const bloc = (l, H, p, m, pos, rot, r = 0.06) => pose(new RoundedBoxGeometry(l, H, p, 4, Math.min(r, l / 2.01, H / 2.01, p / 2.01)), m, pos, rot);
export const cyl = (r1, r2, H, m, pos, rot, n = 40) => pose(new THREE.CylinderGeometry(r1, r2, H, n), m, pos, rot);
const boule = (r, m, pos) => pose(new THREE.SphereGeometry(r, 28, 20), m, pos);

export const tore = (R, r, m, pos, rot, arc = Math.PI * 2) => pose(new THREE.TorusGeometry(R, r, 16, 56, arc), m, pos, rot);
const tube = (pts, r, m) => pose(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), 90, r, 12), m);
export const groupe = (...e) => { const g = new THREE.Group(); if (e.length) g.add(...e); return g; };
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
/* Les modèles téléchargés (voir modeles/LICENCES.md). La chaise et l'ordinateur sont chargés avant de créer le monde ; le personnage et la chambre, plus lourds, arrivent ensuite. */
const MODELES = {}; /* Les modèles sont compressés d'avance (gzip), car l'hébergeur ne compresse pas les .glb. Certains serveurs les décompressent d'eux-mêmes : on regarde les deux premiers octets. */
const VERSIONS = { chambre: 2 }; // les navigateurs gardent un modèle 7 jours : augmenter le numéro quand on en change un
const gltf = async (n) => {
  const q = await fetch(`/assets/modeles/${n}.glb.gz?v=${VERSIONS[n] || 1}`); if (!q.ok) throw new Error(`${n} : ${q.status}`); let b = await q.arrayBuffer(); const [x, y] = new Uint8Array(b, 0, 2);
  if (x === 0x1f && y === 0x8b) b = await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(b, '');
};
 export const modele = async (n) => (await gltf(n)).scene;
export const charger = async () => { [MODELES.chaise, MODELES.macbook] = await Promise.all([modele('chaise'), modele('macbook')]); };
const alea = (n) => { const v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v); };
/* Le mouvement : prise d'élan, dépassement, décalage entre les pièces, amorti. */
const part = (u, d, f) => Math.min(1, Math.max(0, (u - d) / (f - d))); // où en est u entre d et f
const doux = (x) => x * x * (3 - 2 * x); const sortie = (x) => 1 - (1 - x) ** 3; const entree = (x) => x ** 3;
const elan = (x) => 1 + 2.9 * (x - 1) ** 3 + 1.9 * (x - 1) ** 2; // dépasse la cible, puis revient
const onde = (x, tours = 2, amorti = 4) => (x <= 0 || x >= 1 ? 0 : Math.sin(x * Math.PI * 2 * tours) * Math.exp(-amorti * x) * (1 - x)); // secousse qui s'éteint
const arc = (x) => 4 * x * (1 - x); // un saut
const ecraser = (o, v) => o.scale.set(1 - v * 0.5, 1 + v, 1 - v * 0.5); // v < 0 : tassé ; v > 0 : étiré
export const toile = (l, H, dessin) => {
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
export const plan = (l, H, t, pos, rot) => pose(new THREE.PlaneGeometry(l, H), new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 }), pos, rot);
/* Une sphère ou une forme étirée. */
const lisseG = (geo, m, pos, rot, ech) => { const o = pose(geo, m, pos, rot); if (ech) o.scale.set(...ech); return o; };
const lisseB = (r, m, pos, ech, rot) => lisseG(new THREE.SphereGeometry(r, 28, 20), m, pos, rot, ech);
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

/* ---------- Le personnage, assis dans la chaise ---------- */
/* Le squelette de modeles/personnage.glb a un os pour la chaise et un pour l'ordinateur : ceux du site s'y accrochent, donc ils suivent les gestes.
   Un accessoire absent d'un geste (toile, éclairs, ordinateur) a une échelle presque nulle. */
/* Dans l'avion, il tient son iPhone à deux mains : centre du téléphone, direction de l'écran et haut, dans le repère de la chaise. */
export const TENU = { centre: new THREE.Vector3(0, 0.99, 0.42), face: new THREE.Vector3(0, 0.72, -0.69).normalize(), haut: new THREE.Vector3(0, 0.69, 0.72).normalize(), taille: 0.21 };
function mains(os) {
  const bras = [['L', 1], ['R', -1]].map(([c, s]) => ({ s, os: ['upper', 'fore', 'hand'].map((n) => os(n + c)), doigts: ['index', 'middle', 'ring', 'pinky'].flatMap((n) => [[os(`${n}1${c}`), [0.5, 0.8, -0.12]], [os(`${n}2${c}`), [0.15, 1, 0.04]]]).concat([[os(`thumb1${c}`), [0.95, 0.05, 0.5]], [os(`thumb2${c}`), [0.85, 0.5, 0.12]]]) })); const avant = new Map();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), d = new THREE.Vector3(), e = new THREE.Vector3(), q = new THREE.Quaternion(), p = new THREE.Quaternion(), M = new THREE.Matrix4(), G = new THREE.Quaternion(), E = new THREE.Euler();
  const poser = (o, monde) => { o.parent.getWorldQuaternion(p); o.quaternion.copy(p.invert().multiply(monde)); o.updateWorldMatrix(false, true); };
  const viser = (o, bout, but) => { o.getWorldPosition(d); bout.getWorldPosition(e).sub(d).normalize(); d.subVectors(but, d).normalize(); o.getWorldQuaternion(q); poser(o, p.setFromUnitVectors(e, d).multiply(q).clone()); };
  const pointer = (o, dir) => { o.getWorldQuaternion(q); e.set(0, 1, 0).applyQuaternion(q); poser(o, p.setFromUnitVectors(e, dir).multiply(q).clone()); };
  const garder = (o) => { if (!avant.has(o)) avant.set(o, o.quaternion.clone()); };
  /* Deux os par bras : le coude se place tout seul, la main s'aligne sur le dos du téléphone, les doigts derrière et le pouce au bord. Tout est donné dans le repère de la chaise. */
  const saisir = (g, { s, os: [epaule, coude, main], doigts }, { centre, face, haut }, cote, pli, vers = 1) => {
    g.getWorldQuaternion(G); const sens = (v) => v.applyQuaternion(G); const lat = new THREE.Vector3().crossVectors(haut, face).multiplyScalar(-s * vers); // vers : de quel côté la main penche
    const poignet = g.localToWorld(centre.clone().addScaledVector(haut, -0.125).addScaledVector(face, -0.05).addScaledVector(lat, cote));
    epaule.getWorldPosition(a); coude.getWorldPosition(b); main.getWorldPosition(c); const l1 = a.distanceTo(b), l2 = b.distanceTo(c); const v = poignet.clone().sub(a); const l = Math.min(v.length(), l1 + l2 - 0.002); v.normalize();
    const x = (l1 * l1 - l2 * l2 + l * l) / (2 * l); const P = sens(new THREE.Vector3(s * pli[0], pli[1], pli[2])); P.addScaledVector(v, -P.dot(v)).normalize(); const but = a.clone().addScaledVector(v, x).addScaledVector(P, Math.sqrt(Math.max(0, l1 * l1 - x * x)));
    viser(epaule, coude, but); viser(coude, main, poignet);
    const Y = sens(haut.clone().multiplyScalar(0.86).addScaledVector(lat, -0.5)).normalize(); const X = sens(face.clone().multiplyScalar(-s)); X.addScaledVector(Y, -X.dot(Y)).normalize(); poser(main, new THREE.Quaternion().setFromRotationMatrix(M.makeBasis(X, Y, new THREE.Vector3().crossVectors(X, Y))));
    for (const [o, [h, i, f]] of doigts) pointer(o, sens(haut.clone().multiplyScalar(h).addScaledVector(face, f).addScaledVector(lat, -i)).normalize());
  };
  const touches = (x) => [...x.os, ...x.doigts.map((y) => y[0])];
  return {
    lacher() { for (const [o, k] of avant) o.quaternion.copy(k); avant.clear(); },
    tenir(g) { g.updateWorldMatrix(true, true); for (const x of bras) { touches(x).forEach(garder); saisir(g, x, TENU, 0.092, [0.55, -1, -0.35]); } },
    /* Au téléphone : l'iPhone contre l'oreille droite. force, de 0 à 1 : la main monte. Il hoche la tête et l'autre main accompagne ce qu'il dit. */
    appeler(g, tel, t, force) {
      const tete = os('head'), libre = bras[0], main = bras[1].os[2]; [tete, libre.os[1], libre.os[2], ...touches(bras[1])].forEach(garder);
      const parle = 0.5 + 0.5 * Math.sin(t * 0.9); tete.quaternion.multiply(q.setFromEuler(E.set(0.05 + Math.sin(t * 2.6) * 0.045 * parle, Math.sin(t * 0.7) * 0.07, -0.07 * force)));
      libre.os[1].quaternion.multiply(q.setFromEuler(E.set((Math.sin(t * 1.9) * 0.12 - 0.12) * parle * force, 0, 0))); g.updateWorldMatrix(true, true);
      G.copy(g.getWorldQuaternion(G)).invert(); tete.getWorldQuaternion(p).premultiply(G); const axe = (x, y, z) => new THREE.Vector3(x, y, z).applyQuaternion(p); const o = g.worldToLocal(tete.getWorldPosition(new THREE.Vector3()));
      const face = axe(1, 0, 0.22).normalize(); const haut = axe(0, 0.86, -0.5); haut.addScaledVector(face, -haut.dot(face)).normalize(); const prise = { centre: o.add(axe(-0.125, 0.075, 0.075)), face, haut };
      const lies = touches(bras[1]); const etait = lies.map((x) => x.quaternion.clone()); saisir(g, bras[1], prise, 0.03, [0.5, -1, 0.15], -1);
      M.makeBasis(new THREE.Vector3().crossVectors(haut, face), haut, face).setPosition(prise.centre).premultiply(g.matrixWorld); const tenue = main.matrixWorld.clone().invert().multiply(M);
      if (force < 1) { lies.forEach((x, i) => x.quaternion.copy(etait[i].slerp(x.quaternion, force))); g.updateWorldMatrix(true, true); }
      M.multiplyMatrices(main.matrixWorld, tenue).premultiply(g.matrixWorld.clone().invert()).decompose(tel.position, tel.quaternion, e); tel.scale.setScalar(TENU.taille);
    },
  };
}
export const iphone = async () => { const m = await modele('iphone'); m.traverse((o) => { if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; if (o.material.name === '17ProMax_color') o.material.color.set('#6E2238'); if (o.material.name === '17ProMax_color2') o.material.color.set('#7A2A42'); }); return m; };
/* Ses façons d'aller d'un projet à l'autre, tirées au sort à chaque départ. de, elan, boucle : dans l'animation, où elle démarre, où elle attend le départ, et ce qui tourne tant qu'il avance. */
export const ALLURES = [
  { nom: 'bio', clip: 'Bio_propulsion', de: 1.2, elan: 1.5, boucle: [1.55, 1.75, 1.95], cri: ['BZZZZT !', '#7B5CFF'] }, // il décharge ses mains vers l'arrière
  { nom: 'toile', clip: 'Assis_tire_toile', de: 0.95, elan: 1.4, boucle: [1.4, 2.2, 2.85], cri: ['FWIP !', '#E0312B'] }, // il accroche sa toile devant et se tracte
  { nom: 'eternue', clip: 'Recule', de: 1.25, elan: 1.7, boucle: [1.72, 2.3, 2.5], cri: ['ATCHOUM !', '#1F9D6B'] }, // il part à reculons
];
const GESTES = ['Assis_tire_toile', 'Eternue', 'Salue']; // entre deux séances de code
async function asseoir(g, siege, ordi) {
  const { scene: corps, animations } = await gltf('personnage'); corps.scale.setScalar(1.108); // la chaise garde sa taille
  const os = (n) => corps.getObjectByName(n); const accessoires = [];
  corps.traverse((o) => {
    if (!o.isMesh) return; const eclair = /^Eclair/.test(o.material.name); o.frustumCulled = false; o.raycast = () => {}; o.castShadow = !eclair && !o.material.transparent; o.receiveShadow = !eclair;
    const b = o.skeleton.bones[o.geometry.attributes.skinIndex.getX(0)]; if (b.scale.x < 0.01) accessoires.push([o, b]);
  });
  siege.scale.multiplyScalar(4.75); ordi.scale.setScalar(3.5); ordi.position.set(0, 0.0315, -0.12); // le clavier sous les doigts
  os('seat').add(siege); os('laptop').add(ordi); accessoires.push([siege, os('seat')], [ordi, os('laptop')]);
  const zone = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.8, 0.9)); zone.position.y = 0.9; zone.visible = false; g.add(corps, zone); // la zone à toucher : viser le corps animé coûterait trop cher

  const prise = mains(os); const mixeur = new THREE.AnimationMixer(corps); const clips = Object.fromEntries(animations.map((a) => [a.name, a]));
  /* Le site déplace lui-même la chaise. L'éternuement ne garde que la moitié de son recul, pour ne pas toucher l'objet derrière. */
  const avance = (p) => p.name === 'racine.position'; clips.Bio_propulsion.tracks = clips.Bio_propulsion.tracks.filter((p) => !avance(p));
  const recul = clips.Eternue.tracks.find(avance); if (recul) recul.values = recul.values.map((v, i, a) => a[i % 3] + (v - a[i % 3]) * 0.5);
  clips.Freine = clips.Bio_propulsion.clone(); clips.Appel = animations.find((a) => a.name === 'Salue').clone(); clips.Recule = animations.find((a) => a.name === 'Eternue').clone(); clips.Recule.tracks = clips.Recule.tracks.filter((p) => !avance(p));
  let nom = null; let action = null; let attente = 0; let suivant = 0; let enTrajet = false; let tel = null; let force = 0;
  const jouer = (n, { debut = 0, fondu = 0.35, boucle = false } = {}) => {
    const a = mixeur.clipAction(clips[n]).reset(); a.time = debut; a.setLoop(boucle ? THREE.LoopRepeat : THREE.LoopOnce); a.clampWhenFinished = true; a.play(); if (action && action !== a) a.crossFadeFrom(action, fondu, false);
    action = a; nom = n; attente = 0;
  };
  const coder = () => jouer('Pianote_clavier', { boucle: true });
  return ({ dt, roule, allure, attend, pendu, calme, salut, filme, vol, appel, t }) => {
    if (appel && !tel) { tel = groupe(); tel.visible = false; g.add(tel); iphone().then((m) => tel.add(m)).catch((e) => console.warn('iPhone indisponible', e)); }
    const auTel = appel && !roule && !vol && !filme;
    prise.lacher();
    if (calme) { const n = pendu ? 'Suspendu_pianote' : appel ? 'Appel' : 'Pianote_clavier'; if (n !== nom) { mixeur.stopAllAction(); action = null; jouer(n, { debut: appel ? 1.5 : 1 }); } dt = 0; } // une pose fixe
    else if (pendu) { if (nom !== 'Suspendu_pianote') jouer('Suspendu_pianote', { fondu: 0.01, boucle: true }); }
    else if (vol) { if (nom !== 'Pianote_clavier') coder(); action.time = 1; dt = 0; mixeur.stopAllAction(); action.play(); action.time = 1; } // immobile, les yeux sur son téléphone
    else if (filme) { if (nom !== 'Pianote_clavier') coder(); attente = 0; } // la caméra vient vers son écran : il tape
    else if (roule) { // il prend son élan, puis tient le geste tant que la chaise avance
      const { clip, de, elan: pret, boucle } = ALLURES[allure];
      if (nom !== clip || !enTrajet) { enTrajet = true; jouer(clip, { debut: de, fondu: nom === 'Suspendu_pianote' ? 0.01 : 0.15 }); }
      if (attend) action.time = Math.min(action.time, pret); else if (action.time < boucle[0]) action.time = boucle[0]; else if (action.time > boucle[2]) action.time = boucle[1];
    } else if (nom === 'Bio_propulsion') jouer('Freine', { debut: 3.1, fondu: 0.2 });
    else if (enTrajet && ['Assis_tire_toile', 'Recule'].includes(nom) && action.isRunning()) { if (nom === 'Assis_tire_toile') action.time = Math.max(action.time, 3.2); } // il finit son geste en freinant
    else if (auTel && !(nom === 'Freine' && action.isRunning())) { if (nom !== 'Appel') { jouer('Appel', { debut: 1.5, fondu: nom === 'Suspendu_pianote' ? 0.01 : 0.35 }); action.paused = true; } enTrajet = false; } // sur la page Contact, il est au téléphone
    else if (enTrajet) { enTrajet = false; if (salut) jouer('Salue'); else coder(); }
    else if (!action || (nom === 'Freine' && !action.isRunning())) { if (salut) jouer('Salue'); else coder(); }
    else if (nom === 'Suspendu_pianote' || !action.isRunning()) coder();
    else if (nom === 'Pianote_clavier' && (attente += dt) > 7) jouer(GESTES[suivant++ % GESTES.length]);
    mixeur.update(dt); for (const [o, b] of accessoires) o.visible = b.scale.x > 0.01; if (vol) { ordi.visible = false; prise.tenir(g); }
    force = calme ? +!!auTel : Math.max(0, Math.min(1, force + (auTel && nom === 'Appel' ? dt : -dt * 2.5) / 0.7)); if (tel) { tel.visible = force > 0.25; if (force) prise.appeler(g, tel, calme ? 0 : t, doux(force)); } if (nom === 'Appel') ordi.visible = false;
  };
}

/* ---------- La chaise de joueur : la bioélectricité de Timéo la pousse d'un projet à l'autre, l'ordinateur posé dessus ---------- */
export function vehicule() {
  /* Un MacBook Pro tactile noir sidéral : deux morceaux, la base et le capot couvert de stickers. */
  const mac = MODELES.macbook.clone(true); mac.traverse((m) => { if (m.isMesh) m.castShadow = m.receiveShadow = true; }); const capot = groupe(mac.getObjectByName('capot')); capot.position.set(0, 0.0135, 0.202); const ordi = groupe(mac.getObjectByName('base'), capot); ordi.position.set(0, 0.46, 0.02);
  const siege = MODELES.chaise.clone(true); siege.scale.setScalar(0.85); siege.traverse((m) => { if (m.isMesh) m.castShadow = m.receiveShadow = true; }); const chaise = groupe(siege);
  const ARCS = 9, BOUTS = 6; const arcs = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.009, 0.009, 1, 5), new THREE.MeshBasicMaterial(), ARCS * BOUTS); arcs.frustumCulled = false; arcs.visible = false; for (let i = 0; i < ARCS * BOUTS; i++) arcs.setColorAt(i, new THREE.Color(Math.floor(i / BOUTS) % 2 ? '#ffffff' : '#2F4BFF'));
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), H0 = new THREE.Vector3(0, 1, 0), a0 = new THREE.Vector3(), b0 = new THREE.Vector3(), d0 = new THREE.Vector3(), p0 = new THREE.Vector3(), q0 = new THREE.Vector3(), e0 = new THREE.Vector3(1, 1, 1);
  /* Le film de la page À propos entre dans cet écran : la vue du décor suivant, et la page web par-dessus. */
  const ecran = (z) => { const e = new THREE.Mesh(new THREE.PlaneGeometry(0.578, 0.386)); e.position.set(0, 0.21, z); e.rotation.y = Math.PI; e.visible = false; capot.add(e); return e; }; const vueEcran = ecran(-0.006); const pageEcran = ecran(-0.0075); pageEcran.renderOrder = 1;
  const g = groupe(chaise, ordi, arcs); g.userData.brancher = (vue, page) => { vueEcran.material = vue; pageEcran.material = page; }; g.userData.afficher = (v, page) => { vueEcran.visible = pageEcran.visible = v; pageEcran.material.opacity = page; };
  let acteur = null; // tant que le personnage charge, la chaise fait la visite seule
  asseoir(g, siege, ordi).then((a) => { acteur = a; g.userData.assis = true; ordi.rotation.x = 0; capot.rotation.x = 0.3; }).catch((e) => console.warn('Personnage indisponible', e));
  /* jus, de 0 à 1 : l'électricité autour de la chaise. code : l'écran s'ouvre à l'arrêt. */
  g.userData.animer = (jeu) => {
    const { t, code, jus } = jeu;
    if (acteur) { acteur(jeu); if (jeu.vol) siege.visible = false; } else { siege.visible = ordi.visible = !jeu.vol; chaise.rotation.x = ordi.rotation.x = -jus * 0.1; capot.rotation.x = 0.3 - (1 - code) * 1.87; chaise.position.y = Math.sin(t * 40) * 0.006 * jus; }
    arcs.visible = jus > 0.15; if (!arcs.visible) return;
    for (let i = 0; i < ARCS; i++) {
      const tour = Math.random() * Math.PI * 2; const ou = (v, a, y) => v.set(Math.cos(a) * 0.42, y, Math.sin(a) * 0.4 - 0.06); // un éclair court autour du siège, du pied au dossier
      ou(a0, tour, 0.1 + Math.random() * 0.9); ou(b0, tour + (Math.random() - 0.5) * 1.6, 0.1 + Math.random() * 0.9); p0.copy(a0);
      for (let k = 1; k <= BOUTS; k++) { q0.lerpVectors(a0, b0, k / BOUTS); if (k < BOUTS) q0.add(d0.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.16)); d0.subVectors(q0, p0); const l = d0.length() || 0.001; Q.setFromUnitVectors(H0, d0.divideScalar(l)); arcs.setMatrixAt(i * BOUTS + k - 1, M.compose(d0.addVectors(p0, q0).multiplyScalar(0.5), Q, e0.set(1, l, 1))); p0.copy(q0); }
    }
    arcs.instanceMatrix.needsUpdate = true;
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

/* ---------- Contact : sa chambre de codeur, avec un tir au panier ---------- */
export const nuit = { value: 0 }; // 0 : jour, 1 : nuit (réglé par monde.js)
/* Le décor vient de modeles/chambre.glb. Il arrive après le reste du monde, pour ne pas retarder la visite ; la chaise qui roule est celle du bureau. */
function chambre() {
  const piece = groupe(); piece.scale.setScalar(1.3); piece.rotation.y = 0.94; piece.position.set(0, 0.17, 0); const pivot = groupe(piece); pivot.position.z = -0.75; const g = groupe(pivot);
  /* Deux lueurs, rouge sous le panier et violette au bureau : ajoutées dans les matières, elles ne coûtent rien aux autres objets. */
  const LUEURS = [[1.15, 0.75, -0.95], [1.1, 0.8, 0.75]].map((p) => new THREE.Vector3(...p)); const lueurs = { value: LUEURS.map((p) => p.clone()) };
  const eclairer = (m) => {
    if (/^Material\.01[46]$/.test(m.name)) m.color.set('#cfcfd4'); // les murs, gris clair
    const ruban = m.name === 'Material.007'; if (ruban) { m.map = null; m.color.set('#000000'); }
    const luit = ruban || (m.emissive.getHex() && (m.emissiveMap || !m.map)); // les écrans et les voyants ne s'éteignent pas la nuit
    m.customProgramCacheKey = () => `chambre${ruban}${!!luit}`; m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { lueurs, nuit });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLieu;').replace('#include <project_vertex>', '#include <project_vertex>\nvLieu = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLieu; uniform vec3 lueurs[2]; uniform float nuit;').replace('#include <opaque_fragment>', `
        vec3 e0 = vLieu - lueurs[0]; vec3 e1 = vLieu - lueurs[1]; float p0 = dot(e0, e0); float p1 = dot(e1, e1); const vec3 ROUGE = vec3(1.0, 0.03, 0.06); const vec3 VIOLET = vec3(0.4, 0.09, 1.0);
        ${ruban ? 'outgoingLight = mix(ROUGE, VIOLET, smoothstep(-0.5, 0.5, p0 - p1)) * 1.3;' : `float n0 = 1.0 / (1.0 + 3.5 * p0 + 2.5 * p0 * p0); float n1 = 1.0 / (1.0 + 3.0 * p1 + 2.0 * p1 * p1);
        outgoingLight *= ${luit ? '1.0' : '(1.0 - 0.6 * nuit) * (1.0 - 0.6 * max(n0, n1))'}; outgoingLight += diffuseColor.rgb * (ROUGE * n0 + VIOLET * n1) * mix(1.0, 2.6, nuit);`}
        #include <opaque_fragment>`);
    };
  };
  const cuir = new THREE.MeshStandardMaterial({ roughness: 0.75, map: toile(1024, 512, (x, l, H) => { x.fillStyle = '#E8762B'; x.fillRect(0, 0, l, H); x.strokeStyle = '#1b1414'; x.lineWidth = 9; x.beginPath(); x.moveTo(0, H / 2); x.lineTo(l, H / 2); for (const a of [0, 256, 512, 768, 1024]) { x.moveTo(a, 0); x.lineTo(a, H); } x.stroke(); }) });
  const ballon = pose(new THREE.SphereGeometry(0.1, 36, 24), cuir); const SOL = [0.1, 0.12, 0.3]; const PANIER = [1.466, 0.955, -0.964]; let filet;
  const entre = (a, b, k) => a + (b - a) * k;
  const tirer = (u) => { // tir, panier, rebonds, puis le ballon revient à sa place
    const v = part(u, 0.04, 0.3); const w = part(u, 0.3, 0.42); const x = part(u, 0.42, 0.94); const [px, py, pz] = PANIER; const haut = py + 0.12; const bas = 0.12;
    if (u < 0.3) ballon.position.set(entre(SOL[0], px, v), entre(SOL[1], haut, v) + arc(v) * 0.75, entre(SOL[2], pz, v));
    else if (u < 0.42) ballon.position.set(px - w * 0.12, entre(haut, 0.72, entree(w) ** 0.7), pz);
    else { const n = x * 4; ballon.position.set(entre(px - 0.12, SOL[0], sortie(x)), entre(0.72, bas, doux(part(x, 0, 0.25))) + arc(n % 1) * 0.35 * 0.42 ** Math.floor(n) * (x < 1), entre(pz, SOL[2], sortie(x))); }
    ballon.rotation.x = -u * Math.PI * 6; if (filet) filet.scale.y = 1 + 0.35 * onde(part(u, 0.31, 0.5), 2, 3);
  };
  tirer(0);
  g.userData.charger = () => modele('chambre').then((m) => { // seulement quand on s'en approche : c'est le plus lourd
    const vues = new Set();
    m.traverse((o) => { if (!o.isMesh) return; o.receiveShadow = true; o.castShadow = !/^(Poster|Punaise|Socle)/.test(o.name); if (o.material.map) o.material.map.anisotropy = 8; if (!vues.has(o.material)) { vues.add(o.material); eclairer(o.material); } });
    const f = m.getObjectByName('net_BBallNetMaterial_0'); // le filet s'étire depuis l'arceau
    if (f) { filet = groupe(); filet.position.set(...PANIER); m.add(filet); m.updateMatrixWorld(true); filet.attach(f); }
    piece.add(m, ballon);
  }).catch((e) => console.warn('Chambre indisponible', e));
  g.userData.duree = 2.6; g.userData.agir = (t, u) => { tirer(u); LUEURS.forEach((p, i) => piece.localToWorld(lueurs.value[i].copy(p))); }; g.userData.pivot = pivot; return g;
}

export const OBJETS = { dossier, chemise, etal, calculatrice, carte, chrono, bobine, scooter, cartable, chambre };
