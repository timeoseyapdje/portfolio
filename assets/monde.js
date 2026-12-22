// Le monde : une boucle d'arrêts autour d'un cercle. La caméra est à l'intérieur et regarde vers l'extérieur ;
// le personnage marche sur le chemin, entre elle et les objets.
import * as THREE from 'three';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';
import { OBJETS, personnage } from '#objets';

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
    const t = i * PAS; const g = new THREE.Group(); g.add(o); g.position.set(R * Math.cos(t), 0, R * Math.sin(t)); g.rotation.y = Math.atan2(-Math.cos(t), -Math.sin(t)); g.userData = { i, o, a: 0, saut: 0, taille: 1 };
    const disque = new THREE.Mesh(new THREE.CircleGeometry(2.3, 64), new THREE.MeshBasicMaterial({ color: a.couleur, transparent: true, opacity: 0 })); disque.rotation.x = -Math.PI / 2; disque.position.y = 0.002; g.add(disque); g.userData.disque = disque;
    scene.add(g); return g;
  });
  const timeo = personnage(); timeo.scale.setScalar(0.86); scene.add(timeo);

  /* État visé et état affiché, rapprochés à chaque image. */
  const vise = { th: 0, dist: 8.6, haut: 2.0, regard: 1.3, dx: 0, dy: 0, plan: 0, orbite: 0, ecart: 0.17 }; const vu = { ...vise };
  let vue = 'promenade'; let arret = 0; let prog = 0; let L = 1, H = 1; let temps = 0; let phase = 0; let thPerso = 0; let salut = 0; let drag = 0; let tourLibre = 0; let survol = -1;
  const souris = new THREE.Vector2(); const regard = new THREE.Vector2(); const fond = new THREE.Color(arrets[0].couleur); const cible = new THREE.Color(); const tmp = new THREE.Vector3(); const tmp2 = new THREE.Vector3(); const blanc = new THREE.Color('#ffffff');

  const reglages = () => {
    const mobile = L < 820; const c = { th: arret * PAS, dist: 9.4, haut: 2.1, regard: 1.35, dx: mobile ? -0.05 : 0.16, dy: mobile ? -0.03 : 0.1, plan: 0, orbite: 0, ecart: 0.142 };
    if (vue === 'promenade') {
      const i = Math.floor(prog); const f = prog - i; const e = THREE.MathUtils.smoothstep(f, 0.18, 0.82); // on s'arrête devant chaque objet
      c.th = (i + e) * PAS; c.dist = 9.6 + Math.sin(e * Math.PI) * 1.4;
    } else if (vue === 'projet') { c.dist = 9.2; c.orbite = calme ? 0 : prog * TAU * 0.92; c.haut = 1.9 + Math.sin(prog * Math.PI) * 1.5; c.ecart = 0.15; }
    else if (vue === 'plan') { c.plan = 1; c.dx = mobile ? 0 : 0.24; c.dy = mobile ? -0.24 : 0.02; }
    else if (vue === 'apropos' || vue === 'perdu') { c.dist = 7; c.regard = 1.2; c.haut = 1.5; c.ecart = 0.05; c.dx = mobile ? 0 : 0.17; c.dy = mobile ? -0.02 : 0.06; }
    if (mobile && !c.plan) { c.dist *= vue === 'apropos' || vue === 'perdu' ? 1.25 : 1.42; c.ecart *= 0.72; }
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
    cam.position.set(x * (1 - m), vu.haut + regard.y * 0.12 + ((R * 3.55 * (L < 820 ? 1.95 : 1)) - vu.haut) * m, z * (1 - m) + R * 2.95 * (L < 820 ? 1.95 : 1) * m);
    centre.multiplyScalar(1 - m); cam.up.set(0, 1, 0); cam.lookAt(centre); cam.rotateY(-regard.x * 0.012 * (1 - m));
    cam.setViewOffset(L, H, -vu.dx * L, -vu.dy * H, L, H);
    /* personnage */
    const but = vise.plan ? temps * 0.12 : vise.th + vise.ecart; if (vise.plan && Math.abs(but - thPerso) > TAU) thPerso = but - ((but - thPerso) % TAU);
    let d = but - thPerso; if (Math.abs(d) > Math.PI) d -= TAU * Math.round(d / TAU); thPerso += d * k(vise.plan ? 1.2 : 3.4);
    const vit = dt ? (thPerso - avant) / dt : 0; const force = calme ? 0 : Math.min(1, Math.abs(vit) * 6); phase += dt * (4 + Math.min(9, Math.abs(vit) * 26));
    timeo.position.set(RC * Math.cos(thPerso), 0, RC * Math.sin(thPerso));
    const versCam = Math.atan2(cam.position.x - timeo.position.x, cam.position.z - timeo.position.z); const versAvant = Math.atan2(-Math.sin(thPerso) * Math.sign(vit || 1), Math.cos(thPerso) * Math.sign(vit || 1));
    let but2 = force > 0.25 ? versAvant : versCam - (vise.plan || vue === 'apropos' ? 0 : 0.35); let dr = but2 - timeo.rotation.y; dr -= TAU * Math.round(dr / TAU); timeo.rotation.y += dr * k(9);
    const veutSaluer = !calme && force < 0.15 && ((vue === 'promenade' && prog < 0.12) || vue === 'apropos' || vue === 'contact') ? 1 : 0; salut += (Math.max(veutSaluer, 0) - salut) * k(6);
    timeo.userData.marcher(phase, force, regard, salut);
    /* objets */
    tourLibre += (drag - tourLibre) * k(10); const actif = Math.round(u) % N;
    objets.forEach((g) => {
      const q = g.userData; let e = Math.abs(((q.i - u + N * 1.5) % N) - N / 2); g.visible = m > 0.02 || e < 1.6; if (!g.visible) return;
      q.a = Math.max(0, q.a - dt / 1.9); q.o.userData.agir?.(temps, q.a);
      q.o.rotation.y = q.i === actif && m < 0.5 ? tourLibre + vu.orbite + (calme ? 0 : Math.sin(temps * 0.5) * 0.12 - 0.12) : 0;
      const efface = q.i === 0 && (vue === 'apropos' || vue === 'perdu'); q.taille += ((efface ? 0.001 : 1) - q.taille) * k(7); // seul en scène pour se présenter
      q.saut += ((survol === q.i ? 1 : 0) - q.saut) * k(9); g.position.y = q.saut * 0.9; g.scale.setScalar(q.taille * (1 + q.saut * 0.18 + m * 0.35)); q.disque.material.opacity = m;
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
    aller(v, a) { vue = v; arret = a; prog = 0; drag -= TAU * Math.round(drag / TAU); drag = 0; survol = -1; },
    avancer(p) { prog = p; },
    placer() { reglages(); if (vue === 'apropos' || vue === 'perdu') objets[0].userData.taille = 0.001; Object.assign(vu, vise); thPerso = vise.th + vise.ecart - (calme ? 0 : 0.2); timeo.rotation.y = Math.atan2(-Math.cos(thPerso), -Math.sin(thPerso)); },
    agir(i) { const q = objets[i]?.userData; if (q && q.a === 0) { q.a = 1; return true; } return false; },
    survoler(i) { survol = i; },
  };
}
