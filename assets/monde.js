// Le monde : une boucle d'arrêts autour d'un cercle. La caméra est à l'intérieur et regarde vers l'extérieur ;
// le personnage roule sur le chemin, entre elle et les objets.
import * as THREE from 'three';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';
import { OBJETS, bulle, personnage } from '#objets';

const TAU = Math.PI * 2;
export function creerMonde(canvas, arrets, { calme, surClic }) {
  const N = arrets.length; const PAS = TAU / N; const R = Math.max(12, (N * 8.4) / TAU); const RC = R - 2.35;
  const rendu = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  rendu.shadowMap.enabled = true; rendu.shadowMap.type = THREE.PCFSoftShadowMap; rendu.toneMapping = THREE.NoToneMapping;
  const scene = new THREE.Scene(); const cam = new THREE.PerspectiveCamera(32, 1, 0.1, 160);
  const pm = new THREE.PMREMGenerator(rendu); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.85; pm.dispose();
  const soleil = new THREE.DirectionalLight('#fff', 2.5); soleil.castShadow = true; soleil.shadow.mapSize.setScalar(innerWidth < 820 ? 1024 : 2048); soleil.shadow.bias = -0.0004; soleil.shadow.normalBias = 0.03; soleil.shadow.radius = 5;
  scene.add(soleil, soleil.target);

  const sol = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.ShadowMaterial({ opacity: 0.2 })); sol.rotation.x = -Math.PI / 2; sol.receiveShadow = true; scene.add(sol);
  const chemin = new THREE.Mesh(new THREE.RingGeometry(RC - 0.55, RC + 0.55, 160), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.09, depthWrite: false })); chemin.rotation.x = -Math.PI / 2; chemin.position.y = 0.004; scene.add(chemin);

  const couleurs = arrets.map((a) => new THREE.Color(a.couleur));
  const objets = arrets.map((a, i) => {
    const o = a.objet === 'dossier' ? OBJETS.dossier(arrets.slice(1, -1).map((x) => x.couleur)) : (OBJETS[a.objet] || OBJETS.chemise)(a.couleur);
    const t = i * PAS; const g = new THREE.Group(); g.add(o); g.position.set(R * Math.cos(t), 0, R * Math.sin(t)); g.rotation.y = Math.atan2(-Math.cos(t), -Math.sin(t)); g.userData = { i, o, u: 1, saut: 0, taille: 1, p: 0, vp: 0 };
    const disque = new THREE.Mesh(new THREE.CircleGeometry(2.3, 64), new THREE.MeshBasicMaterial({ color: a.couleur, transparent: true, opacity: 0 })); disque.rotation.x = -Math.PI / 2; disque.position.y = 0.002; g.add(disque); g.userData.disque = disque;
    scene.add(g); return g;
  });
  const timeo = personnage(); scene.add(timeo);

  /* La toile : un fil tendu entre sa main et ce qu'il vise. */
  const matFil = new THREE.MeshBasicMaterial(); const geoFil = new THREE.CylinderGeometry(0.022, 0.022, 1, 6); geoFil.translate(0, 0.5, 0); const fil = new THREE.Mesh(geoFil, matFil); fil.visible = false; fil.frustumCulled = false; scene.add(fil);
  const HAUT = new THREE.Vector3(0, 1, 0); const A = new THREE.Vector3(); const B = new THREE.Vector3(); const D = new THREE.Vector3();
  const tendre = () => { D.subVectors(B, A); const l = D.length(); fil.visible = l > 0.05; if (!fil.visible) return; fil.position.copy(A); fil.scale.set(1, l, 1); fil.quaternion.setFromUnitVectors(HAUT, D.divideScalar(l)); };
  const regard = new THREE.Vector2();
  /* Ses quatre façons de se déplacer, à tour de rôle. */
  const MODES = ['toile', 'eternue', 'moteur', 'balance']; const BULLES = { toile: ['FSSSHT !', '#2F6BFF'], eternue: ['ATCHOUM !', '#FF8A1F'], moteur: ['BZZZZT !', '#7B5CFF'], balance: ['WOUUUH !', '#E3122B'] };
  const cri = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false })); cri.visible = false; cri.renderOrder = 5; scene.add(cri); const images = {}; for (const n of MODES) images[n] = bulle(...BULLES[n]);
  let mode = 'toile'; let suite = 0; let enRoute = false; let tau = 0; let atchi = -1; let bulleT = 9; let tour = 0; let cap = 0;
  const jeu = { t: 0, regard, salut: 0, code: 0, tirer: 0, voler: 0, jus: 0, atchi: -1, pendu: false, hauteur: 0 }; let repos = 0; let depuis = 0; let joue = -1; let choc = 0; let vChoc = 0;
  const crier = (n) => { cri.material.map = images[n]; cri.material.needsUpdate = true; bulleT = 0; };
  const gouttes = new THREE.InstancedMesh(new THREE.SphereGeometry(0.03, 8, 6), new THREE.MeshStandardMaterial({ color: '#dff4ff', roughness: 0.2 }), 34); gouttes.visible = false; gouttes.frustumCulled = false; scene.add(gouttes);
  const elans = Array.from({ length: 34 }, () => [(Math.random() - 0.5) * 1.5, Math.random() * 1.4 - 0.3, 2.2 + Math.random() * 2.6]); const bouche = new THREE.Vector3(); let angleJet = 0;
  const M = new THREE.Matrix4(); const Q = new THREE.Quaternion(); const V = new THREE.Vector3(); const UN = new THREE.Vector3(1, 1, 1);

  /* État visé et état affiché, rapprochés à chaque image. */
  const vise = { th: 0, dist: 8.6, haut: 2.0, regard: 1.3, dx: 0, dy: 0, plan: 0, orbite: 0, ecart: 0.17, recul: 1 }; const vu = { ...vise };
  let vue = 'promenade'; let arret = 0; let prog = 0; let L = 1, H = 1; let temps = 0; let thPerso = 0; let drag = 0; let tourLibre = 0; let survol = -1;
  const souris = new THREE.Vector2(); const fond = new THREE.Color(arrets[0].couleur); const cible = new THREE.Color(); const tmp = new THREE.Vector3(); const tmp2 = new THREE.Vector3(); const blanc = new THREE.Color('#ffffff');

  /* Cadrage : la scène se loge dans la zone laissée libre par les textes (en pixels), donc elle ne les couvre jamais.
     Une boîte [gauche, droite, bas, haut], en unités autour du point visé, doit tenir dans cette zone. */
  const PENTE = 2 * Math.tan((32 * Math.PI) / 360); const SCENE = [-2.15, 2.75, -2.12, 1.75]; const SEUL = [-0.8, 0.8, -1.3, 1.05]; const CHAMBRE = [-3.05, 3.65, -2.0, 2.45]; const PENDU = [-0.75, 0.75, -0.8, 1.1];
  let zones = [];
  const loger = (c, z, [g, d, b, h]) => {
    const e = Math.min((z.x1 - z.x0) / (d - g), (z.y1 - z.y0) / (h - b)); c.dist = Math.min(40, H / (PENTE * e));
    c.dx = ((z.x0 + z.x1) / 2 - ((g + d) / 2) * e) / L - 0.5; c.dy = ((z.y0 + z.y1) / 2 + ((b + h) / 2) * e) / H - 0.5;
  };
  const cadreDe = (i) => (arrets[i]?.objet === 'boite' ? CHAMBRE : SCENE);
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

  const rayon = new THREE.Raycaster();
  const toucher = (x, y) => { rayon.setFromCamera(tmp2.set((x / L) * 2 - 1, -(y / H) * 2 + 1, 0), cam); const t = rayon.intersectObjects([...objets.filter((o) => o.visible).map((o) => o.userData.o), timeo], true)[0]; if (!t) return null; let n = t.object; while (n && n !== timeo && n.userData.i === undefined) n = n.parent; return n === timeo ? 'timeo' : n?.userData.i; };

  function image(dt) {
    temps += dt; const k = (v) => (calme ? 1 : 1 - Math.exp(-v * dt)); reglages();
    const avant = thPerso;
    for (const c in vise) vu[c] += (vise[c] - vu[c]) * k(c === 'th' ? 4.2 : 3.2);
    regard.lerp(souris, k(6));
    /* fond : la couleur suit la position réelle de la caméra */
    const u = ((vu.th / PAS) % N + N) % N; const i = Math.floor(u) % N; cible.copy(couleurs[i]).lerp(couleurs[(i + 1) % N], THREE.MathUtils.smoothstep(u - Math.floor(u), 0.25, 0.75)).lerp(blanc, vu.plan); fond.copy(cible);
    /* caméra */
    const c = Math.cos(vu.th), s = Math.sin(vu.th); const centre = tmp.set(R * c, vu.regard, R * s);
    const x = (R - vu.dist) * c, z = (R - vu.dist) * s; const m = vu.plan;
    cam.position.set(x * (1 - m), vu.haut + regard.y * 0.12 + (R * 3.55 * vu.recul - vu.haut) * m, z * (1 - m) + R * 2.95 * vu.recul * m);
    centre.multiplyScalar(1 - m); cam.up.set(0, 1, 0); cam.lookAt(centre); cam.rotateY(-regard.x * 0.012 * (1 - m));
    cam.setViewOffset(L, H, -vu.dx * L, -vu.dy * H, L, H);
    /* personnage */
    depuis += dt; const pendu = vue === 'perdu'; const but = vise.plan ? temps * 0.12 : vise.th + vise.ecart; if (vise.plan && Math.abs(but - thPerso) > TAU) thPerso = but - ((but - thPerso) % TAU);
    let d = but - thPerso; if (Math.abs(d) > Math.PI) d -= TAU * Math.round(d / TAU); const sens = Math.sign(d) || 1;
    const part = !calme && !vise.plan && !pendu && Math.abs(d) > (enRoute ? 0.03 : 0.07);
    if (part && !enRoute) { mode = vue === 'promenade' ? MODES[Math.floor(prog) % 4] : MODES[suite++ % 4]; tau = 0; if (mode === 'eternue') atchi = 0; else crier(mode); }
    if (enRoute && !part) vChoc = -2.6; // il se tasse en s'arrêtant
    enRoute = part; tau += dt; const attend = enRoute && ((mode === 'eternue' && tau < 0.5) || (mode === 'moteur' && tau < 0.35)); // il prend son élan
    thPerso += attend ? 0 : d * k(vise.plan ? 1.2 : mode === 'eternue' || mode === 'moteur' ? 4.6 : 3.4);
    const vers = (cle, v, r) => { jeu[cle] += (v - jeu[cle]) * k(r); }; const roule = (m) => (enRoute && mode === m ? 1 : 0);
    vers('tirer', roule('toile'), 8); vers('voler', roule('balance'), 5); vers('jus', roule('moteur'), 7);
    if (atchi >= 0) { const avantAtchi = atchi; atchi += dt; if (avantAtchi < 0.5 && atchi >= 0.5) { crier('eternue'); gouttes.visible = true; angleJet = timeo.rotation.y; bouche.set(timeo.position.x, 1.42, timeo.position.z); } if (atchi > 2.4) { atchi = -1; gouttes.visible = false; } }
    if (gouttes.visible) { const a = atchi - 0.5; elans.forEach(([gx, gy, gz], n) => { const s2 = Math.sin(angleJet), c2 = Math.cos(angleJet); gouttes.setMatrixAt(n, M.compose(V.set(bouche.x + (gx * c2 + gz * s2) * a + s2 * 0.25, Math.max(0.02, bouche.y + gy * a - 3 * a * a), bouche.z + (gz * c2 - gx * s2) * a + c2 * 0.25), Q.identity(), UN.setScalar(Math.max(0.001, 1 - a * 0.7)))); }); gouttes.instanceMatrix.needsUpdate = true; UN.setScalar(1); }
    vChoc += -choc * 210 * dt - vChoc * Math.min(1, 12 * dt); choc = calme ? 0 : choc + vChoc * dt; const file = calme ? 0 : Math.min(0.12, (Math.abs(thPerso - avant) * RC) / Math.max(dt, 0.008) * 0.008); timeo.scale.set(1 - choc / 2 - file / 2, 1 + choc - file / 2, 1 - choc / 2 + file); // étiré dans la vitesse
    jeu.hauteur = pendu ? 0 : jeu.voler * 1.1; timeo.position.set(RC * Math.cos(thPerso), pendu ? 2.95 + (calme ? 0 : Math.sin(temps * 1.3) * 0.08) : jeu.hauteur, RC * Math.sin(thPerso)); timeo.rotation.z = pendu ? Math.PI : 0;
    const versCam = Math.atan2(cam.position.x - timeo.position.x, cam.position.z - timeo.position.z); const versAvant = Math.atan2(-Math.sin(thPerso) * sens, Math.cos(thPerso) * sens) + (mode === 'eternue' ? Math.PI : 0); // éternuer pousse la chaise en arrière
    let dr = (enRoute ? versAvant : vise.plan ? Math.atan2(-Math.sin(thPerso), Math.cos(thPerso)) : versCam - (vue === 'apropos' ? 0.25 : 0.4)) - cap; dr -= TAU * Math.round(dr / TAU); cap += dr * k(9);
    tour = Math.max(0, tour - dt / 1.3); timeo.rotation.y = cap + (tour ? (1 - tour) ** 2 * (3 - 2 * (1 - tour)) * TAU * 2 : 0);
    /* à l'arrêt : il salue, puis reprend son ordinateur */
    repos = enRoute || atchi >= 0 ? 0 : repos + dt; const accueil = (vue === 'promenade' && prog < 0.12) || vue === 'apropos' || vue === 'contact'; const salue = !calme && accueil && repos > 0.15 && depuis < 3.6;
    vers('salut', salue ? 1 : 0, 6); vers('code', !pendu && !salue && (calme || repos > 0.35) ? 1 : 0, 6);
    jeu.t = temps; jeu.atchi = atchi; jeu.pendu = pendu; timeo.userData.animer(jeu);
    bulleT += dt; cri.visible = bulleT < 1.1 && depuis > 0.05; if (cri.visible) { const e = Math.min(1, bulleT * 7); const z = (1.25 + 0.25 * Math.sin(e * Math.PI)) * e * (bulleT > 0.9 ? (1.1 - bulleT) * 5 : 1); cri.scale.set(z, z * 0.625, 1); cri.position.set(timeo.position.x, timeo.position.y + 2.15 + jeu.voler * 0.3, timeo.position.z); }
    matFil.color.set(fond.r + fond.g + fond.b > 2.7 ? '#55555f' : '#ffffff'); fil.visible = false;
    if (pendu) { A.set(timeo.position.x, timeo.position.y - 0.75, timeo.position.z); B.copy(A).setY(12); tendre(); }
    else if (jeu.voler > 0.12 || jeu.tirer > 0.2) {
      timeo.updateMatrixWorld(true); timeo.userData.main.getWorldPosition(A); const tx = -Math.sin(thPerso) * sens, tz = Math.cos(thPerso) * sens;
      if (jeu.voler > 0.12) B.set(A.x + tx * 2.6, 11, A.z + tz * 2.6); else B.set(A.x + tx * 7, 2.6, A.z + tz * 7);
      tendre();
    }
    /* objets */
    tourLibre += (drag - tourLibre) * k(10); const actif = Math.round(u) % N;
    /* à l'arrivée, l'objet joue sa scène une fois */
    if (enRoute) joue = -1; else if (!calme && joue !== actif && repos > 0.7 && m < 0.02 && vue !== 'apropos' && vue !== 'perdu') { joue = actif; if (vue !== 'contact' || !salue) objets[actif].userData.u = 0; else joue = -1; }
    objets.forEach((g) => {
      const q = g.userData; let e = Math.abs(((q.i - u + N * 1.5) % N) - N / 2); const la = m > 0.02 ? temps > q.i * 0.07 : e < 0.62; // il surgit à l'approche, avec un rebond
      if (calme) { q.p = la ? 1 : 0; q.vp = 0; } else { q.vp += ((la ? 1 : 0) - q.p) * 190 * dt - q.vp * Math.min(1, (la ? 13 : 24) * dt); q.p = Math.max(0, q.p + q.vp * dt); } g.visible = q.p > 0.01; if (!g.visible) { if (q.u < 1) q.o.userData.agir?.(0, q.u = 1); return; }
      q.u = Math.min(1, q.u + dt / (q.o.userData.duree || 1.9)); q.o.userData.agir?.(calme ? 0 : temps, q.u);
      (q.o.userData.pivot || q.o).rotation.y = q.i === actif && m < 0.5 ? tourLibre + vu.orbite + (calme ? 0 : Math.sin(temps * 0.5) * 0.12 - 0.12) : 0;
      const efface = q.i === 0 && (vue === 'apropos' || vue === 'perdu'); q.taille += ((efface ? 0.001 : 1) - q.taille) * k(7); // seul en scène pour se présenter
      q.saut += ((survol === q.i ? 1 : 0) - q.saut) * k(9); g.position.y = q.saut * 0.9; const etire = Math.max(-0.2, Math.min(0.2, q.vp * 0.035)); const gr = Math.max(0.001, q.p) * q.taille * (1 + q.saut * 0.18 + m * 0.35); g.scale.set(gr * (1 - etire / 2), gr * (1 + etire), gr * (1 - etire / 2)); q.disque.material.opacity = m;
    });
    const f = m > 0.5 ? tmp.set(0, 0, 0) : tmp.set(R * c, 0, R * s); soleil.target.position.copy(f);
    soleil.position.set(f.x - c * 5 + s * 4.5, 9, f.z - s * 5 - c * 4.5); if (m > 0.5) soleil.position.set(-14, 26, 12);
    const b = m > 0.5 ? R + 5 : 7; const o = soleil.shadow.camera; if (o.right !== b) { Object.assign(o, { left: -b, right: b, top: b, bottom: -b, near: 1, far: 70 }); o.updateProjectionMatrix(); }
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
    aller(v, a) { vue = v; depuis = repos = 0; arret = a; prog = 0; drag -= TAU * Math.round(drag / TAU); drag = 0; survol = -1; },
    avancer(p) { prog = p; },
    cadrer(z) { zones = z; },
    placer() { reglages(); objets.forEach((o, n) => { if (n === Math.round(((vise.th / PAS) % N + N) % N) % N && !vise.plan) o.userData.p = calme ? 1 : 0.6; }); if (vue === 'apropos' || vue === 'perdu') objets[0].userData.taille = 0.001; Object.assign(vu, vise); thPerso = vise.th + vise.ecart - (calme ? 0 : 0.24); cap = Math.atan2(-Math.cos(thPerso), -Math.sin(thPerso)); },
    agir(i) { const q = objets[i]?.userData; if (q && q.u === 1) { q.u = 0; return true; } return false; },
    /* on le chatouille : il éternue et sa chaise part en toupie */
    chatouiller() { if (atchi >= 0 || vue === 'perdu') return false; atchi = 0; tour = calme ? 0 : 1; return true; },
    survoler(i) { survol = i; },
  };
}
