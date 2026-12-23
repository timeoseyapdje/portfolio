// Le monde : une boucle d'arrêts autour d'un cercle. La caméra est à l'intérieur et regarde vers l'extérieur ;
// la chaise roule sur le chemin, entre elle et les objets.
import * as THREE from 'three';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';
import { ALLURES, TENU, OBJETS, bulle, nuit, vehicule } from '#objets';
import { COUPES, creerVol } from '#vol';
import { creerVoyage } from '#voyage';

const TAU = Math.PI * 2;
export function creerMonde(canvas, arrets, { calme, surClic }) {
  const N = arrets.length; const PAS = TAU / N; const R = Math.max(12, (N * 8.4) / TAU); const RC = R - 2.35;
  const rendu = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, stencil: true, powerPreference: 'high-performance' });
  rendu.shadowMap.enabled = true; rendu.shadowMap.type = THREE.PCFSoftShadowMap; rendu.toneMapping = THREE.NoToneMapping;
  const scene = new THREE.Scene(); const cam = new THREE.PerspectiveCamera(32, 1, 0.1, 300);
  const pm = new THREE.PMREMGenerator(rendu); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.85; pm.dispose();
  const soleil = new THREE.DirectionalLight('#fff', 2.5); soleil.castShadow = true; soleil.shadow.mapSize.setScalar(innerWidth < 820 ? 1024 : 2048); soleil.shadow.bias = -0.0004; soleil.shadow.normalBias = 0.03; soleil.shadow.radius = 5;
  scene.add(soleil, soleil.target);

  const sol = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.ShadowMaterial({ opacity: 0.2, depthWrite: false })); sol.renderOrder = -1; // à plat les uns sur les autres : socles, chemin puis ombres, dans un ordre fixe, sinon ils scintillent de loin
  sol.rotation.x = -Math.PI / 2; sol.receiveShadow = true; scene.add(sol);
  const chemin = new THREE.Mesh(new THREE.RingGeometry(RC - 0.55, RC + 0.55, 160), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.09, depthWrite: false })); chemin.rotation.x = -Math.PI / 2; chemin.position.y = 0.004; chemin.renderOrder = -2; scene.add(chemin);

  /* Jour ou nuit, selon le système : le soleil faiblit, l'ombre s'épaissit et les néons de la chambre prennent le relais. */
  const sombre = matchMedia('(prefers-color-scheme: dark)'); nuit.value = sombre.matches ? 1 : 0; const JOUR = new THREE.Color('#ffffff'); const LUNE = new THREE.Color('#c3ccff');
  const eclairage = () => { const n = nuit.value; soleil.intensity = 2.5 - 1.3 * n; soleil.color.lerpColors(JOUR, LUNE, n); scene.environmentIntensity = 0.85 - 0.35 * n; sol.material.opacity = 0.2 + 0.3 * n; chemin.material.color.setScalar(n); };

  const couleurs = arrets.map((a) => new THREE.Color(a.couleur));
  const objets = arrets.map((a, i) => {
    const o = a.objet === 'dossier' ? OBJETS.dossier(arrets.slice(1, -1).map((x) => x.couleur)) : (OBJETS[a.objet] || OBJETS.chemise)(a.couleur);
    const t = i * PAS; const g = new THREE.Group(); g.add(o); g.position.set(R * Math.cos(t), 0, R * Math.sin(t)); g.rotation.y = Math.atan2(-Math.cos(t), -Math.sin(t)); g.userData = { i, o, u: 1, saut: 0, taille: 1, p: 0, vp: 0 };
    const disque = new THREE.Mesh(new THREE.CircleGeometry(2.3, 64), new THREE.MeshBasicMaterial({ color: a.couleur, transparent: true, opacity: 0, depthWrite: false })); disque.renderOrder = -3; disque.rotation.x = -Math.PI / 2; disque.position.y = 0.002; g.add(disque); g.userData.disque = disque;
    scene.add(g); return g;
  });
  const chaise = vehicule(); scene.add(chaise);

  /* Le fil qui retient la chaise sur la page introuvable. */
  const matFil = new THREE.MeshBasicMaterial(); const geoFil = new THREE.CylinderGeometry(0.022, 0.022, 1, 6); geoFil.translate(0, 0.5, 0); const fil = new THREE.Mesh(geoFil, matFil); fil.visible = false; fil.frustumCulled = false; scene.add(fil);
  const HAUT = new THREE.Vector3(0, 1, 0); const A = new THREE.Vector3(); const B = new THREE.Vector3(); const D = new THREE.Vector3();
  const tendre = () => { D.subVectors(B, A); const l = D.length(); fil.visible = l > 0.05; if (!fil.visible) return; fil.position.copy(A); fil.scale.set(1, l, 1); fil.quaternion.setFromUnitVectors(HAUT, D.divideScalar(l)); };
  const regard = new THREE.Vector2();
  const CRIS = ALLURES.map((a) => bulle(...a.cri)); const crier = (i) => { cri.material.map = CRIS[i]; bulleT = 0; }; let allure = 0;
  const cri = new THREE.Sprite(new THREE.SpriteMaterial({ map: CRIS[0], transparent: true, depthTest: false })); cri.visible = false; cri.renderOrder = 5; scene.add(cri);
  let enRoute = false; let tau = 0; let bulleT = 9; let tour = 0; let cap = 0; const jeu = { t: 0, dt: 0, code: 0, jus: 0, calme }; let repos = 0; let depuis = 0; let joue = -1; let choc = 0; let vChoc = 0;

  /* État visé et état affiché, rapprochés à chaque image. */
  const vise = { th: 0, dist: 8.6, haut: 2.0, regard: 1.3, dx: 0, dy: 0, plan: 0, orbite: 0, ecart: 0.17, recul: 1 }; const vu = { ...vise };
  let vue = 'promenade'; let arret = 0; let prog = 0; let L = 1, H = 1; let temps = 0; let thPerso = 0; let drag = 0; let tourLibre = 0; let survol = -1;
  const souris = new THREE.Vector2(); const fond = new THREE.Color(arrets[0].couleur); const cible = new THREE.Color(); const tmpC = new THREE.Color(); const tmp = new THREE.Vector3(); const tmp2 = new THREE.Vector3(); const blanc = new THREE.Color('#ffffff');

  /* Cadrage : la scène se loge dans la zone laissée libre par les textes (en pixels), donc elle ne les couvre jamais.
     Une boîte [gauche, droite, bas, haut], en unités autour du point visé, doit tenir dans cette zone. */
  const PENTE = 2 * Math.tan((32 * Math.PI) / 360); const SCENE = [-2.15, 2.75, -2.12, 1.75]; const SEUL = [-0.8, 0.8, -1.3, 1.05]; const CHAMBRE = [-3.4, 3.2, -1.95, 2.6]; const PENDU = [-0.75, 0.75, -0.8, 1.1];
  let zones = [];
  const loger = (c, z, [g, d, b, h]) => {
    const e = Math.min((z.x1 - z.x0) / (d - g), (z.y1 - z.y0) / (h - b)); c.dist = Math.min(40, H / (PENTE * e));
    c.dx = ((z.x0 + z.x1) / 2 - ((g + d) / 2) * e) / L - 0.5; c.dy = ((z.y0 + z.y1) / 2 + ((b + h) / 2) * e) / H - 0.5;
  };
  const cadreDe = (i) => (arrets[i]?.objet === 'chambre' ? CHAMBRE : SCENE);
  const reglages = () => {
    const c = { th: arret * PAS, dist: 9.4, haut: 2.1, regard: 1.35, dx: 0, dy: 0, plan: 0, orbite: 0, ecart: 0.142, recul: 1 }; const z = zones[0] || { x0: 0, x1: L, y0: 0, y1: H };
    if (vue === 'promenade') {
      const i = Math.floor(prog); const e = THREE.MathUtils.smoothstep(prog - i, 0.18, 0.82); // on s'arrête devant chaque objet
      const a = z && zones[i] ? zones[i] : z; const b = zones[i + 1] || a; const m = {}; for (const k in a) m[k] = a[k] + (b[k] - a[k]) * e;
      const bo = cadreDe(i + 1); loger(c, m, cadreDe(i).map((v, n) => v + (bo[n] - v) * e)); c.th = (i + e) * PAS; if (bo === CHAMBRE) c.ecart += 0.05 * e; if (cadreDe(i) === CHAMBRE) c.ecart = 0.192; c.dist += Math.sin(e * Math.PI) * 1.4;
    } else if (vue === 'plan') {
      const e = Math.min((z.x1 - z.x0) / (2 * (R + 3)), (z.y1 - z.y0) / (1.55 * (R + 3.4))); c.recul = H / (PENTE * e) / (R * 4.616); c.plan = 1; c.dx = (z.x0 + z.x1) / 2 / L - 0.5; c.dy = (z.y0 + z.y1) / 2 / H - 0.5;
    } else if (vue === 'apropos' || vue === 'perdu') { loger(c, z, vue === 'perdu' ? PENDU : SEUL); c.dist += R - RC; c.ecart = 0; c.regard = vue === 'perdu' ? 1.55 : 1; c.haut = 1.5; }
    else { loger(c, z, cadreDe(arret)); if (vue === 'contact') c.ecart = 0.192; if (vue === 'projet') { c.orbite = calme ? 0 : prog * TAU * 0.92; c.haut = 1.9 + Math.sin(prog * Math.PI) * 1.2; } }
    // le chemin le plus court sur la boucle
    c.th += TAU * Math.round((vise.th - c.th) / TAU); Object.assign(vise, c);
  };

  /* Page À propos : la caméra suit le film (voir vol.js), fondue avec la caméra habituelle quand on arrive ou qu'on repart. */
  const chambre = Math.max(0, arrets.findIndex((a) => a.objet === 'chambre')); const lieu = (i, o) => o.set(R * Math.cos(i * PAS), 0, R * Math.sin(i * PAS));
  const vol = creerVol({ R, RC, PAS, chambre }); let film = 0; let masqueMis = ''; let v = null; let plan = null; const posA = new THREE.Vector3(); const quatA = new THREE.Quaternion();
  const TEINTES = ['#FFC94D', '#FFC94D', '#A9D8F5', '#A9D8F5', '#F7D3BF', arrets[chambre].couleur, arrets[chambre].couleur].map((c) => new THREE.Color(c)); // le fond de chaque chapitre
  let voyage = null; const preparer = () => { voyage ||= creerVoyage(scene, vol.places); chaise.userData.brancher(voyage.vol, voyage.pageVol); };
  const decorDe = (v) => (v < COUPES[0] ? 'douala' : v < COUPES[1] ? 'avion' : 'cathedrale');
  /* La lumière et l'ombre suivent le décor filmé. */
  const LUMIERES = { douala: [[0, 0, 0], [3.4, 8, 5.6], 6], avion: [[0, 1, 0], [-6, 6.5, 4], 5], cathedrale: [[0, 5, -5], [-13, 17, 16], 14] };
  const eclairer = (nom) => { const [c, d, b] = LUMIERES[nom]; const M = vol.places[nom]; soleil.target.position.set(...c).applyMatrix4(M); soleil.position.set(c[0] + d[0], c[1] + d[1], c[2] + d[2]).applyMatrix4(M); ombres(b); };
  const ombres = (b) => { const o = soleil.shadow.camera; if (o.right !== b) { Object.assign(o, { left: -b, right: b, top: b, bottom: -b, near: 1, far: 70 }); o.updateProjectionMatrix(); } };
  /* La couleur réelle de la page, calculée comme dans style.css. */
  const pinceau = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
  const papier = (c) => { const h = `#${c.getHexString()}`; if (!sombre.matches) return new THREE.Color(h); pinceau.fillStyle = '#0d0d11'; pinceau.fillStyle = `color-mix(in srgb, ${h} 14%, #0d0d11)`; pinceau.fillStyle = `oklch(from ${h} .2 calc(c * .28) h)`; pinceau.fillRect(0, 0, 1, 1); const [r, g, b] = pinceau.getImageData(0, 0, 1, 1).data; return new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace); };
  /* Photographie le décor suivant pour l'écran qui le montre ; refaite quand un modèle arrive ou quand la lumière change. */
  const oeil = new THREE.PerspectiveCamera(40, 1, 0.1, 300); const faites = {};
  const photographier = (nom, decor, teinte) => {
    if (faites[nom] !== undefined && Math.abs(faites[nom] - nuit.value) < 0.02) return; faites[nom] = nuit.value; const { p, c, fov } = vol.PHOTOS[nom]; const cadre = voyage.vues[nom];
    const vus = scene.children.map((o) => [o, o.visible]); for (const [o] of vus) if (!o.isLight) o.visible = false; soleil.visible = soleil.target.visible = true; voyage.decors[decor].visible = true; if (decor === 'cathedrale') sol.visible = true;
    voyage.vivre(temps); eclairer(decor); oeil.fov = fov; oeil.aspect = cadre.width / cadre.height; oeil.updateProjectionMatrix(); oeil.position.copy(p); oeil.lookAt(c);
    scene.background = papier(TEINTES[teinte]); rendu.setRenderTarget(cadre); rendu.render(scene, oeil); rendu.setRenderTarget(null); scene.background = null; for (const [o, etait] of vus) o.visible = etait;
  };

  const rayon = new THREE.Raycaster();
  const toucher = (x, y) => { rayon.setFromCamera(tmp2.set((x / L) * 2 - 1, -(y / H) * 2 + 1, 0), cam); const t = rayon.intersectObjects([...objets.filter((o) => o.visible).map((o) => o.userData.o), chaise], true)[0]; if (!t) return null; let n = t.object; while (n && n !== chaise && n.userData.i === undefined) n = n.parent; return n === chaise ? 'chaise' : n?.userData.i; };

  /* Un objet au modèle lourd ne se charge que s'il va bientôt servir : trois arrêts avant lui, sur le plan, ou dès que le film a démarré. */
  const attendus = new Set(objets.filter((g) => g.userData.o.userData.charger));
  const approcher = (u) => attendus.forEach((g) => { const e = g.userData.i - u; if (vue === 'plan' || vue === 'contact' || (vue === 'apropos' ? calme || (v ?? 0) > 0.6 : vue !== 'perdu' && e < 3.2 && depuis > 0.5)) { attendus.delete(g); g.userData.o.userData.charger().then(() => { if (!calme) g.userData.p = 0; }); } }); // une fois là, il surgit avec son rebond

  function image(dt) {
    temps += dt; const k = (v) => (calme ? 1 : 1 - Math.exp(-v * dt)); reglages();
    const avant = thPerso;
    const tourne = vue === 'apropos'; if (chaise.userData.assis) vol.asseoir(); if (tourne) { const w = v; v = v === null || calme ? prog : v + (prog - v) * k(7); if (Math.abs(prog - v) < 0.0004) v = prog; plan = vol.lire(v, calme); if (w === null || (w < COUPES[0]) !== (v < COUPES[0])) { if (w !== null || v >= COUPES[0]) thPerso = v < COUPES[0] ? 0 : chambre * PAS + 0.4; bulleT = 9; } }
    const scenario = calme ? Math.round(v ?? 0) : v ?? 0; const enAvion = tourne && scenario >= COUPES[0] && scenario < COUPES[1];
    film = tourne ? film + (1 - film) * k(5) : film * (1 - k(5)); if (film > 0.999) film = 1; if (film < 0.001) film = 0; if (!film && !tourne) v = plan = null;
    for (const c in vise) vu[c] += (vise[c] - vu[c]) * k(c === 'th' ? 4.2 : 3.2);
    regard.lerp(souris, k(6)); nuit.value += ((sombre.matches ? 1 : 0) - nuit.value) * k(3); eclairage();
    /* fond : la couleur suit la position réelle de la caméra */
    const u = ((vu.th / PAS) % N + N) % N; if (attendus.size) approcher(u); const i = Math.floor(u) % N; cible.copy(couleurs[i]).lerp(couleurs[(i + 1) % N], THREE.MathUtils.smoothstep(u - Math.floor(u), 0.25, 0.75)).lerp(blanc, vu.plan); if (film && plan) cible.lerp(tmpC.copy(TEINTES[plan.arret]).lerp(TEINTES[Math.min(6, plan.arret + 1)], plan.teinte), film); fond.copy(cible);
    /* caméra */
    const c = Math.cos(vu.th), s = Math.sin(vu.th); const centre = tmp.set(R * c, vu.regard, R * s);
    const x = (R - vu.dist) * c, z = (R - vu.dist) * s; const m = vu.plan;
    cam.position.set(x * (1 - m), vu.haut + regard.y * 0.12 + (R * 3.55 * vu.recul - vu.haut) * m, z * (1 - m) + R * 2.95 * vu.recul * m);
    centre.multiplyScalar(1 - m); cam.up.set(0, 1, 0); cam.lookAt(centre); cam.rotateY(-regard.x * 0.012 * (1 - m));
    let dx = vu.dx, dy = vu.dy, large = 0;
    if (film && plan) {
      posA.copy(cam.position); quatA.copy(cam.quaternion); cam.position.copy(plan.p); cam.lookAt(plan.c); cam.rotateZ(plan.roulis); const pose = 1 - Math.min(1, plan.mobile * 2); cam.rotateY(-regard.x * 0.012 * pose);
      cam.position.lerpVectors(posA, cam.position, film); cam.quaternion.slerp(quatA, 1 - film); dx += (plan.dx - dx) * film; dy += (plan.dy - dy) * film; large = (plan.fov - 32) * film;
    }
    cam.near = film && enAvion ? 0.02 : m > 0.5 && !film ? 2 : 0.1; cam.fov = 32 + large; cam.setViewOffset(L, H, -dx * L, -dy * H, L, H);
    /* les décors du film */
    if (voyage) {
      const D = voyage.decors; const vu = film > 0.02 && plan; const ici = vu && decorDe(scenario); if (voyage.sale) { voyage.sale = false; delete faites.vol; delete faites.ville; } if (vu && scenario < COUPES[0]) photographier('vol', 'avion', 2); if (vu && scenario > 1.62 && scenario < COUPES[1]) photographier('ville', 'cathedrale', 4);
      for (const n in D) D[n].visible = ici === n || (n === 'telephone' && ici === 'avion'); if (scenario > 4.97) D.cathedrale.visible = false; D.douala.scale.setScalar(tourne || film > 0.98 ? Math.min(1, film * 1.02) : film); voyage.vivre(calme ? 0 : temps);
      const page = (a) => (calme ? 1 : 1 - THREE.MathUtils.smoothstep(scenario, a, a + 0.13)); voyage.pageVille.opacity = page(3.42); chaise.userData.afficher(vu && scenario < COUPES[0], page(1.42));
    }
    chemin.visible = film < 0.5;
    /* L'iPhone est filmé de si près que le décor passerait sous le texte : il s'efface de ce côté. */
    { const S = THREE.MathUtils.smoothstep; const f = tourne && zones[3] ? S(scenario, 2.72, 2.92) * (1 - S(scenario, 3.24, 3.4)) : 0; const z = zones[3]; const c = `rgb(0 0 0 / ${(1 - f).toFixed(3)})`; const cote = z && z.x0 > 40;
      const masque = !f ? '' : cote ? `linear-gradient(90deg, ${c} ${Math.round(z.x0 - 24)}px, #000 ${Math.round(z.x0 + 90)}px)` : `linear-gradient(${c} ${Math.round(z.y0 - 8)}px, #000 ${Math.round(z.y0 + 50)}px, #000 ${Math.round(z.y1 - 50)}px, ${c} ${Math.round(z.y1 + 4)}px)`; if (masque !== masqueMis) canvas.style.maskImage = masqueMis = masque; }
    /* la chaise */
    depuis += dt; const pendu = vue === 'perdu'; const but = vise.plan ? temps * 0.12 : tourne ? (scenario < COUPES[0] ? 0 : chambre * PAS + (scenario < 5.25 ? 0.4 : 0.192)) : vise.th + vise.ecart; if (vise.plan && Math.abs(but - thPerso) > TAU) thPerso = but - ((but - thPerso) % TAU);
    let d = but - thPerso; if (Math.abs(d) > Math.PI) d -= TAU * Math.round(d / TAU); const sens = Math.sign(d) || 1;
    const part = !calme && !vise.plan && !pendu && Math.abs(d) > (enRoute ? 0.03 : 0.07);
    if (part && !enRoute) { tau = 0; allure = chaise.userData.assis ? (allure + 1 + Math.floor(Math.random() * (ALLURES.length - 1))) % ALLURES.length : 0; crier(allure); } // au sort, jamais deux fois de suite la même
    if (enRoute && !part) vChoc = -2.6; // il se tasse en s'arrêtant
    enRoute = part; tau += dt; const attend = enRoute && tau < 0.35; // elle prend son élan
    thPerso += attend ? 0 : d * k(vise.plan ? 1.2 : 4.6);
    const vers = (cle, v, r) => { jeu[cle] += (v - jeu[cle]) * k(r); };
    const comment = enRoute ? ALLURES[allure].nom : ''; vers('jus', comment === 'bio' || tour > 0.3 ? 1 : 0, 7); if (enAvion) jeu.jus = 0;
    vChoc += -choc * 210 * dt - vChoc * Math.min(1, 12 * dt); choc = calme ? 0 : choc + vChoc * dt; const file = calme ? 0 : Math.min(0.12, (Math.abs(thPerso - avant) * RC) / Math.max(dt, 0.008) * 0.008); chaise.scale.set(1 - choc / 2 - file / 2, 1 + choc - file / 2, 1 - choc / 2 + file); // étiré dans la vitesse
    const { assis } = chaise.userData; const retournee = pendu && !assis; // sans personnage, c'est la chaise qui pend
    chaise.position.set(RC * Math.cos(thPerso), retournee ? 2.2 + (calme ? 0 : Math.sin(temps * 1.3) * 0.08) : 0, RC * Math.sin(thPerso)); chaise.rotation.z = retournee ? Math.PI : 0;
    const versCam = tourne ? Math.atan2(-Math.cos(thPerso), -Math.sin(thPerso)) : Math.atan2(cam.position.x - chaise.position.x, cam.position.z - chaise.position.z); const versAvant = Math.atan2(-Math.sin(thPerso) * sens, Math.cos(thPerso) * sens) + (comment === 'eternue' ? Math.PI : 0);
    if (enAvion) { chaise.position.set(0, 0, 0).applyMatrix4(vol.places.avion); chaise.scale.setScalar(1); } chaise.visible = !tourne || !voyage || scenario < COUPES[1] || scenario > 5.2;
    let dr = (enRoute ? versAvant : vise.plan ? Math.atan2(-Math.sin(thPerso), Math.cos(thPerso)) : versCam - (vue === 'apropos' ? 0.25 : 0.4)) - cap; dr -= TAU * Math.round(dr / TAU); cap += dr * k(comment === 'eternue' ? 14 : 9); if (enAvion) cap = 0;
    tour = Math.max(0, tour - dt / 1.3); chaise.rotation.y = cap + (tour ? (1 - tour) ** 2 * (3 - 2 * (1 - tour)) * TAU * 2 : 0);
    /* Dans l'avion il reste face à la marche, et l'iPhone suit la chaise : il ne peut pas quitter ses mains. */
    if (enAvion) { tour = 0; chaise.rotation.set(0, 0, 0); if (voyage) { const { telephone } = voyage.decors; telephone.position.copy(TENU.centre).add(chaise.position); } }
    repos = enRoute ? 0 : repos + dt; vers('code', calme || repos > 0.35 ? 1 : 0, 6);
    Object.assign(jeu, { t: temps, dt, roule: enRoute, allure, attend, pendu, filme: tourne && v > 0.25 && v < COUPES[0], vol: enAvion, appel: vue === 'contact', salut: vue === 'apropos' || Math.round(u) % N === 0 || Math.round(u) % N === N - 1 }); chaise.userData.animer(jeu);
    bulleT += dt; cri.visible = bulleT < 1.1 && depuis > 0.05; if (cri.visible) { const e = Math.min(1, bulleT * 7); const z = (1.25 + 0.25 * Math.sin(e * Math.PI)) * e * (bulleT > 0.9 ? (1.1 - bulleT) * 5 : 1); cri.scale.set(z, z * 0.625, 1); cri.position.set(chaise.position.x, chaise.position.y + (assis ? 2.25 : 1.75), chaise.position.z); }
    matFil.color.set(nuit.value < 0.5 && fond.r + fond.g + fond.b > 2.7 ? '#55555f' : '#ffffff'); fil.visible = false;
    if (retournee) { A.copy(chaise.position); A.y -= 0.14; B.copy(A).setY(12); tendre(); }
    /* objets */
    tourLibre += (drag - tourLibre) * k(10); const actif = tourne ? (scenario > 4.98 && scenario < 5.2 ? chambre : -1) : Math.round(u) % N;
    /* à l'arrivée, l'objet joue sa scène une fois */
    if (enRoute) joue = -1; else if (!calme && joue !== actif && repos > 0.7 && m < 0.02 && actif > (tourne ? 0 : -1) && vue !== 'perdu') { joue = actif; objets[actif].userData.u = 0; }
    objets.forEach((g) => {
      const q = g.userData; let e = Math.abs(((q.i - u + N * 1.5) % N) - N / 2); const la = tourne ? q.i === chambre && scenario > 4.35 : m > 0.02 ? temps > q.i * 0.07 : e < 0.62; // il surgit à l'approche, avec un rebond
      if (calme) { q.p = la ? 1 : 0; q.vp = 0; } else { q.vp += ((la ? 1 : 0) - q.p) * 190 * dt - q.vp * Math.min(1, (la ? 13 : 24) * dt); q.p = Math.max(0, q.p + q.vp * dt); } g.visible = q.p > 0.01; if (!g.visible) { if (q.u < 1) q.o.userData.agir?.(0, q.u = 1); return; }
      q.u = Math.min(1, q.u + dt / (q.o.userData.duree || 1.9)); q.o.userData.agir?.(calme ? 0 : temps, q.u);
      (q.o.userData.pivot || q.o).rotation.y = !tourne && q.i === actif && m < 0.5 ? tourLibre + vu.orbite + (calme ? 0 : Math.sin(temps * 0.5) * 0.12 - 0.12) : 0;
      const efface = q.i === 0 && (vue === 'apropos' || vue === 'perdu'); q.taille += ((efface ? 0.001 : 1) - q.taille) * k(7); // seul en scène pour se présenter
      q.saut += ((survol === q.i ? 1 : 0) - q.saut) * k(9); g.position.y = q.saut * 0.9; const etire = Math.max(-0.2, Math.min(0.2, q.vp * 0.035)); const gr = Math.max(0.001, q.p) * q.taille * (1 + q.saut * 0.18 + m * 0.35); g.scale.set(gr * (1 - etire / 2), gr * (1 + etire), gr * (1 - etire / 2)); q.disque.material.opacity = m; q.disque.material.depthWrite = q.saut > 0.03; // soulevé, il cache l'ombre au sol
      q.disque.material.color.copy(couleurs[q.i]).multiplyScalar(1 - 0.72 * nuit.value);
    });
    const decor = tourne && voyage && film > 0.5 && scenario < 4.62 ? decorDe(scenario) : null;
    if (decor) eclairer(decor);
    else { const a = tourne ? chambre * PAS : vu.th; const c = Math.cos(a), s = Math.sin(a); const f = m > 0.5 ? tmp.set(0, 0, 0) : tmp.set(R * c, 0, R * s); soleil.target.position.copy(f); soleil.position.set(f.x - c * 5 + s * 4.5, 9, f.z - s * 5 - c * 4.5); if (m > 0.5) soleil.position.set(-14, 26, 12); ombres(m > 0.5 ? R + 5 : 7); }
    rendu.render(scene, cam);
    return fond.getHexString();
  }

  /* gestes : clic pour agir, glisser pour tourner */
  let appui = null; const surTexte = (e) => e.target.closest('a, button, .texte');
  addEventListener('pointerdown', (e) => { if (e.button || surTexte(e)) return; const t = toucher(e.clientX, e.clientY); appui = { x: e.clientX, y: e.clientY, drag, t, bouge: false }; });
  addEventListener('pointermove', (e) => {
    souris.set((e.clientX / L) * 2 - 1, -((e.clientY / H) * 2 - 1));
    if (appui) { const dx = e.clientX - appui.x; if (Math.abs(dx) > 6) appui.bouge = true; if (appui.bouge && vue !== 'plan') drag = appui.drag + dx * 0.009; document.documentElement.classList.toggle('tire', appui.bouge); }
    else if (e.pointerType === 'mouse') { const t = surTexte(e) ? null : toucher(e.clientX, e.clientY); document.documentElement.classList.toggle('touchable', t !== null && t !== undefined); if (vue === 'plan' && !surTexte(e)) survol = typeof t === 'number' ? t : -1; }
  }, { passive: true });
  const fin = (e) => { if (appui && !appui.bouge && e.type === 'pointerup' && appui.t != null) surClic(appui.t); appui = null; document.documentElement.classList.remove('tire'); };
  addEventListener('pointerup', fin); addEventListener('pointercancel', fin);

  return {
    image,
    taille(l, h, dpr) { L = l; H = h; rendu.setPixelRatio(Math.min(dpr, 2)); rendu.setSize(l, h, false); cam.aspect = l / h; cam.updateProjectionMatrix(); },
    aller(nom, a) { vue = nom; if (nom === 'apropos') { v = null; preparer(); } depuis = repos = 0; arret = a; prog = 0; drag -= TAU * Math.round(drag / TAU); drag = 0; survol = -1; },
    avancer(p) { prog = p; },
    cadrer(z) { zones = z; if (z.length > 5) vol.cadrer(z, L, H); },
    placer() { reglages(); objets.forEach((o, n) => { if (n === Math.round(((vise.th / PAS) % N + N) % N) % N && !vise.plan) o.userData.p = calme ? 1 : 0.6; }); if (vue === 'apropos' || vue === 'perdu') objets[0].userData.taille = 0.001; Object.assign(vu, vise); film = vue === 'apropos' ? 1 : 0; thPerso = vise.th + vise.ecart - (calme || vue === 'apropos' ? 0 : 0.24); cap = Math.atan2(-Math.cos(thPerso), -Math.sin(thPerso)); },
    agir(i) { const q = objets[i]?.userData; if (q && q.u === 1) { q.u = 0; return true; } return false; },
    /* touchée, la chaise part en toupie */
    toupie() { if (tour || calme || vue === 'perdu') return false; tour = 1; crier(0); return true; },
    survoler(i) { survol = i; },
  };
}
