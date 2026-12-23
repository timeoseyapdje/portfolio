// Le film de la page À propos : une caméra qui vole d'un décor à l'autre, au rythme du défilement.
// v va de 0 à 5, un entier par chapitre ; entre deux entiers, la caméra est en vol.
import * as THREE from 'three';

export const COUPE = 1.6; // l'instant du raccord, entre l'écran du MacBook et la calculatrice
const V = (...p) => new THREE.Vector3(...p); const borne = (x, a, b) => Math.min(1, Math.max(0, (x - a) / (b - a)));
const doux = (x) => x * x * x * (x * (x * 6 - 15) + 10); const PENTE = 2 * Math.tan((32 * Math.PI) / 360);

export function creerVol({ R, RC, PAS, nkap, carte, chambre }) {
  const repere = (r, t, cap) => new THREE.Matrix4().makeRotationY(cap).setPosition(r * Math.cos(t), 0, r * Math.sin(t));
  const arret = (i) => repere(R, i * PAS, Math.atan2(-Math.cos(i * PAS), -Math.sin(i * PAS)));
  const CHAISE = repere(RC, 0, -Math.PI / 2 - 0.25); const NKAP = arret(nkap); const CARTE = arret(carte); const CHAMBRE = arret(chambre);
  const dans = (m, ...p) => V(...p).applyMatrix4(m);
  /* Un plan : ce qu'on regarde, d'où, et la boîte [largeur, hauteur] qui doit tenir dans la place libre. */
  const plan = (m, point, dir, boite) => ({ c: dans(m, ...point), n: V(...dir).normalize().transformDirection(m), boite });
  let assis = false; // le personnage tient l'ordinateur plus haut que la chaise seule, et sa tête cache la vue de dessus
  const PLANS = [
    plan(CHAISE, [0, 0.98, 0], [-0.25, 0.08, 1], [1.6, 2.3]),
    plan(CHAISE, [0, 0.67, 0.28], [0.12, 0.95, -0.72], [0.74, 0.5]),
    plan(NKAP, [0.45, 1.3, 0], [0, 0.1, 1], [4.6, 3.4]),
    plan(CARTE, [0, 1.2, 0], [-0.3, 0.18, 1], [4.7, 3.2]),
    plan(CHAMBRE, [1.35, 1.55, -1.2], [-0.62, 0.16, 0.8], [4.1, 3.1]),
    plan(CHAMBRE, [0, 1.65, 0], [0, 0.1, 1], [6.7, 4.7]),
  ];
  /* Le raccord : l'écran du MacBook et celui de la calculatrice, cadrés pareil. */
  const bas = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-0.12, 0.12, 0)).setPosition(-0.1, 0.02, 0).premultiply(NKAP);
  const entree = { c: dans(CHAISE, 0, 0.674, 0.284), n: V(0, Math.sin(0.3), -Math.cos(0.3)).transformDirection(CHAISE), h: 0.36 * (0.58 / 1.3) };
  const EPAULE = plan(CHAISE, [0.04, 0.97, 0.22], [0.72, 0.52, -0.5], [1.35, 1.35]); // par-dessus son épaule
  const ECRAN = { c: dans(CHAISE, 0, 0.8779, 0.452), n: V(0, 0.2282, -0.9736).transformDirection(CHAISE), h: entree.h * 0.7368 };
  const sortie = { c: dans(bas, 0, 2, 0.265), n: V(0, 0, 1).transformDirection(bas), h: 0.36 };
  const serre = (p) => ({ p: p.c.clone().addScaledVector(p.n, p.h / PENTE), c: p.c, dx: 0, dy: 0 });
  const survol = (k) => { const a = (carte + (chambre - carte) * k) * PAS; return V(R * Math.cos(a), 1, R * Math.sin(a)); }; // le regard balaie les autres projets
  let poses = []; let chemins = []; let cadre = null;
  const courbe = (...p) => new THREE.CatmullRomCurve3(p, false, 'centripetal');
  const cadrer = (zones, L, H) => {
    cadre = [zones, L, H];
    poses = PLANS.map((q, i) => {
      const p = assis && i === 1 ? EPAULE : q;
      const z = zones[i] || { x0: 0, x1: L, y0: 0, y1: H }; const [l, h] = i === 4 && L < 820 ? [H > L ? 6.4 : 8, 4.6] : p.boite; const e = Math.max(20, Math.min((z.x1 - z.x0) / l, (z.y1 - z.y0) / h));
      return { p: p.c.clone().addScaledVector(p.n, Math.min(26, H / (PENTE * e))), c: p.c, dx: (z.x0 + z.x1) / 2 / L - 0.5, dy: (z.y0 + z.y1) / 2 / H - 0.5 };
    });
    const [a, b, c, d, e, f] = poses; const E = serre(assis ? ECRAN : entree), S = serre(sortie);
    chemins = [
      { a, b, p: courbe(a.p, dans(CHAISE, 1.9, 1.9, 1.7), dans(CHAISE, 1.7, 2.1, -0.5), b.p), c: courbe(a.c, b.c), roulis: 0.05, large: 4 },
      { a: b, b: E, p: assis ? courbe(b.p, dans(CHAISE, 0.3, 1.12, 0.24), dans(CHAISE, 0.06, 0.965, 0.24), E.p) : courbe(b.p, E.p), c: courbe(b.c, E.c) },
      { a: S, b: c, p: courbe(S.p, c.p), c: courbe(S.c, c.c) },
      { a: c, b: d, p: courbe(c.p, c.p.clone().lerp(d.p, 0.5).multiplyScalar(0.8).setY(1.1), d.p), c: courbe(c.c, c.c.clone().lerp(d.c, 0.5).multiplyScalar(1.12), d.c), roulis: -0.16, large: 20 },
      { a: d, b: e, p: courbe(d.p, d.p.clone().multiplyScalar(0.2).setY(3.4), dans(CHAMBRE, -7.4, 3.6, 7.5), dans(CHAMBRE, -6.6, 2.5, -2.6), dans(CHAMBRE, -2.17, 1.6, -1.35), dans(CHAMBRE, -0.9, 1.65, 0.2), e.p), c: courbe(d.c, survol(0.4), survol(0.78), dans(CHAMBRE, -1.5, 1.4, -0.5), dans(CHAMBRE, 0, 1.5, -0.6), e.c), roulis: 0.14, large: 16, fin: 1 },
      { a: e, b: f, p: courbe(e.p, f.p), c: courbe(e.c, f.c) },
    ];
  };
  /* La pose de la caméra à l'instant v. calme : un plan fixe par chapitre, sans vol. */
  const o = { p: V(), c: V(), dx: 0, dy: 0, roulis: 0, large: 0, arret: 0, vers: 0, e: 0 };
  const lire = (v, calme) => {
    if (!poses.length) return null;
    if (calme) { const q = poses[Math.min(5, Math.round(v))]; o.p.copy(q.p); o.c.copy(q.c); Object.assign(o, { dx: q.dx, dy: q.dy, roulis: 0, large: 0, arret: Math.round(v), vers: Math.round(v), e: 0 }); return o; }
    const i = Math.min(4, Math.floor(v)); const t = v - i; let k, s;
    if (i === 1) { const u = COUPE - 1; if (t < u) { k = borne(t, 0.22, assis ? u - 0.012 : u) ** 2.2; s = chemins[1]; } else { k = 1 - (1 - borne(t, u, 0.98)) ** 2.6; s = chemins[2]; } } // on accélère dans l'écran, on ralentit en sortant
    else { k = doux(borne(t, 0.22, 0.98)); s = chemins[i < 1 ? 0 : i + 1]; }
    s.p.getPointAt(k, o.p); (s.fin ? s.c.getPoint(k, o.c) : s.c.getPointAt(k, o.c));
    const plein = Math.sin(k * Math.PI); const g = s.roulis ? 1 - plein * 0.85 : 1;
    Object.assign(o, { dx: (s.a.dx + (s.b.dx - s.a.dx) * k) * g, dy: (s.a.dy + (s.b.dy - s.a.dy) * k) * g, roulis: (s.roulis || 0) * Math.sin(k * Math.PI * 2) * plein, large: (s.large || 0) * plein, arret: i, vers: i + 1, e: i === 1 ? +(t >= COUPE - 1) : k });
    return o;
  };
  const asseoir = () => { if (assis) return; assis = true; if (cadre) cadrer(...cadre); };
  return { cadrer, lire, asseoir };
}
