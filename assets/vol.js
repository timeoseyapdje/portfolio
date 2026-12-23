// Le film de la page À propos : la caméra suit Timéo de Douala à Strasbourg, au rythme du défilement.
// v va de 0 à 6, un entier par chapitre ; entre deux entiers, la caméra est en vol.
import * as THREE from 'three';
import { ECRAN_TEL, HUBLOT, STADE, TAILLE_TEL } from '#voyage';

/* Les trois coupes : dans l'écran de l'ordinateur, dans les nuages, dans l'écran de l'iPhone. */
export const COUPES = [1.6, 2.7, 3.6];
const V = (...p) => new THREE.Vector3(...p); const borne = (x, a, b) => Math.min(1, Math.max(0, (x - a) / (b - a)));
const doux = (x) => x * x * x * (x * (x * 6 - 15) + 10); const lance = (x) => x ** 2.2; const pose = (x) => 1 - (1 - x) ** 2.6;
const RAD = Math.PI / 180; const PENTE = 2 * Math.tan(16 * RAD);

export function creerVol({ R, RC, PAS, chambre }) {
  const repere = (r, t, cap) => new THREE.Matrix4().makeRotationY(cap).setPosition(r * Math.cos(t), 0, r * Math.sin(t));
  const CHAISE = repere(RC, 0, -Math.PI / 2 - 0.25); const CHAMBRE = repere(R, chambre * PAS, Math.atan2(-Math.cos(chambre * PAS), -Math.sin(chambre * PAS)));
  const AVION = new THREE.Matrix4().makeTranslation(320, 60, 0); const TEL = new THREE.Matrix4().makeTranslation(-320, 60, 0);
  const CATHEDRALE = CHAMBRE.clone().multiply(new THREE.Matrix4().makeTranslation(-20, 0, -13));
  const places = { douala: CHAISE, avion: AVION, telephone: TEL, cathedrale: CATHEDRALE };
  const dans = (m, ...p) => V(...p).applyMatrix4(m);
  /* Un plan : ce qu'on regarde, d'où, et la boîte [largeur, hauteur] qui doit tenir dans la place libre. */
  const plan = (m, point, dir, boite) => ({ c: dans(m, ...point), n: V(...dir).normalize().transformDirection(m), boite });
  let assis = false; // le personnage tient l'ordinateur plus haut que la chaise seule, et sa tête cache la vue de dessus
  const PLANS = [
    plan(CHAISE, [0.1, 1.4, -0.5], [0.42, 0.26, 1], [6.3, 4.3]),
    plan(CHAISE, [0, 0.67, 0.28], [0.12, 0.95, -0.72], [0.74, 0.5]),
    plan(AVION, [0.3, 1.12, 0.15], [-1, 0.13, 0.2], [3.6, 2.5]),
    plan(TEL, [0, 0, 0], [-0.34, 0.05, 1], [1.8, 3.2]),
    plan(CATHEDRALE, [0.1, 6.9, -3], [0.5, -0.09, 1], [8.6, 15.4]),
    plan(CHAMBRE, [1.35, 1.55, -1.2], [-0.62, 0.16, 0.8], [4.1, 3.1]),
    plan(CHAMBRE, [0, 1.65, 0], [0, 0.1, 1], [6.7, 4.7]),
  ];
  const EPAULE = plan(CHAISE, [0.04, 0.97, 0.22], [0.72, 0.52, -0.5], [1.35, 1.35]); // par-dessus son épaule
  /* Les écrans : centre, direction, hauteur affichée, et la part de cette hauteur qui remplit la fenêtre à la coupe. */
  const PORTABLE = { c: dans(CHAISE, 0, 0.674, 0.284), n: V(0, Math.sin(0.3), -Math.cos(0.3)).transformDirection(CHAISE), h: 0.386, part: () => 0.415 };
  const PORTABLE_ASSIS = { c: dans(CHAISE, 0, 0.8779, 0.452), n: V(0, 0.2282, -0.9736).transformDirection(CHAISE), h: 0.386 * 0.7368, part: () => 0.415 };
  const MOBILE = { c: dans(TEL, 0, 0, ECRAN_TEL.z * TAILLE_TEL), n: V(0, 0, 1), h: ECRAN_TEL.h * TAILLE_TEL, part: (a) => Math.min(1, ECRAN_TEL.l / ECRAN_TEL.h / a) * 0.97 };
  /* Les vues affichées sur ces écrans. La caméra entre dans l'écran et ressort exactement à cet endroit. */
  const PHOTOS = {
    vol: { p: dans(AVION, HUBLOT.x - 0.98, HUBLOT.y + 0.04, HUBLOT.z), c: dans(AVION, HUBLOT.x, HUBLOT.y - 0.02, HUBLOT.z), fov: 46 },
    ville: { p: dans(CATHEDRALE, 1.5, 3, 27), c: dans(CATHEDRALE, 0, 5.6, 0), fov: 41 },
  };
  let poses = []; let chemins = []; let cadre = null;
  const courbe = (...p) => new THREE.CatmullRomCurve3(p, false, 'centripetal');
  const cadrer = (zones, L, H) => {
    cadre = [zones, L, H]; const aspect = L / H;
    poses = PLANS.map((q, i) => {
      const p = assis && i === 1 ? EPAULE : q;
      const z = zones[i] || { x0: 0, x1: L, y0: 0, y1: H }; const [l, h] = i === 5 && L < 820 ? [H > L ? 6.4 : 8, 4.6] : p.boite; const e = Math.max(20, Math.min((z.x1 - z.x0) / l, (z.y1 - z.y0) / h));
      if (i === 4) { const f = Math.max(7, Math.min((z.x1 - z.x0) / l, (z.y1 - z.y0) / h)); return { p: p.c.clone().addScaledVector(p.n, H / (PENTE * f)), c: p.c, dx: (z.x0 + z.x1) / 2 / L - 0.5, dy: (z.y0 + z.y1) / 2 / H - 0.5 }; }
      return { p: p.c.clone().addScaledVector(p.n, Math.min(26, H / (PENTE * e))), c: p.c, dx: (z.x0 + z.x1) / 2 / L - 0.5, dy: (z.y0 + z.y1) / 2 / H - 0.5 };
    });
    const [a, b, c, d, e, f, g] = poses; const ordi = assis ? PORTABLE_ASSIS : PORTABLE;
    const entree = (s) => ({ p: s.c.clone().addScaledVector(s.n, (s.h * s.part(aspect)) / PENTE), c: s.c, dx: 0, dy: 0 });
    const sortie = (s, v) => ({ p: v.p, c: v.c, dx: 0, dy: 0, fov: (2 * Math.atan(Math.tan((v.fov * RAD) / 2) * s.part(aspect))) / RAD });
    const E1 = entree(ordi), S1 = sortie(ordi, PHOTOS.vol), E2 = entree(MOBILE), S2 = sortie(MOBILE, PHOTOS.ville);
    const ville = dans(AVION, ...STADE); const plonge = { p: dans(AVION, 23, 2.5, -1), c: ville, dx: 0, dy: 0 }; const derriere = { p: dans(TEL, 2.6, 0.9, -6.4), c: dans(TEL, 0, 0, 0), dx: 0, dy: 0 };
    chemins = [
      { de: 0.22, a: 0.98, x: a, y: b, p: courbe(a.p, dans(CHAISE, 2.6, 2.0, 2.0), dans(CHAISE, 2.5, 2.2, -0.2), b.p), c: courbe(a.c, b.c), roulis: 0.05, large: 4 },
      { de: 1.22, a: COUPES[0], x: b, y: E1, p: assis ? courbe(b.p, dans(CHAISE, 0.3, 1.12, 0.24), dans(CHAISE, 0.06, 0.965, 0.24), E1.p) : courbe(b.p, E1.p), c: courbe(b.c, E1.c), rythme: lance },
      { de: COUPES[0], a: 1.98, x: S1, y: c, p: courbe(S1.p, dans(AVION, -1.4, 1.35, 1.1), c.p), c: courbe(S1.c, c.c), rythme: pose },
      { de: 2.22, a: COUPES[1], x: c, y: plonge, p: courbe(c.p, dans(AVION, -0.7, 1.3, 0.8), dans(AVION, 0.45, 1.21, 0.72), dans(AVION, 1.6, 1.05, 0.6), dans(AVION, 11, 1.4, 0), plonge.p), c: courbe(c.c, dans(AVION, 0.9, 1.15, 0.72), dans(AVION, 6, 0.7, 0.4), dans(AVION, 30, -3, -2), ville.clone().add(V(1, 0, 0)), ville), libre: 1, rythme: (x) => x ** 1.25, roulis: 0.12 },
      { de: COUPES[1], a: 2.98, x: derriere, y: d, p: courbe(derriere.p, dans(TEL, -5.2, 0.8, -4.6), dans(TEL, -6.4, 0.5, 2.6), d.p), c: courbe(derriere.c, d.c), rythme: pose },
      { de: 3.22, a: COUPES[2], x: d, y: E2, p: courbe(d.p, dans(TEL, -0.25, 0.05, 4.6), E2.p), c: courbe(d.c, E2.c), rythme: lance },
      { de: COUPES[2], a: 3.98, x: S2, y: e, p: courbe(S2.p, e.p), c: courbe(S2.c, e.c), rythme: pose },
      { de: 4.22, a: 4.98, x: e, y: f, p: courbe(e.p, dans(CATHEDRALE, 5, 11, 10), dans(CATHEDRALE, 3.4, 14.4, 0), dans(CATHEDRALE, 6.6, 10, -3), dans(CHAMBRE, -8.6, 4.4, -4.4), dans(CHAMBRE, -6, 2.3, -2.5), dans(CHAMBRE, -2.17, 1.6, -1.35), dans(CHAMBRE, -0.9, 1.65, 0.2), f.p), c: courbe(e.c, dans(CATHEDRALE, -1, 9, -1), dans(CATHEDRALE, -0.6, 11.2, -2.2), dans(CATHEDRALE, 10, 6, 6), dans(CHAMBRE, -1.5, 1.6, -0.9), dans(CHAMBRE, -0.6, 1.5, -0.6), dans(CHAMBRE, 0.4, 1.5, -0.6), f.c), libre: 1, roulis: 0.1, large: 14 },
      { de: 5.22, a: 5.98, x: f, y: g, p: courbe(f.p, g.p), c: courbe(f.c, g.c) },
    ];
  };
  /* La pose de la caméra à l'instant v. calme : un plan fixe par chapitre, sans vol. teinte : d'un fond à l'autre. voile : les nuages. */
  const o = { p: V(), c: V(), dx: 0, dy: 0, roulis: 0, fov: 32, arret: 0, teinte: 0, voile: 0, dehors: false, mobile: 0 }; const local = V(); const versAvion = AVION.clone().invert();
  const lire = (v, calme) => {
    if (!poses.length) return null;
    if (calme) { const n = Math.min(6, Math.round(v)); const q = poses[n]; o.p.copy(q.p); o.c.copy(q.c); return Object.assign(o, { dx: q.dx, dy: q.dy, roulis: 0, fov: 32, arret: n, teinte: 0, voile: 0, dehors: false, mobile: 0 }); }
    const s = chemins.findLast((q) => v >= Math.floor(q.de) && (v >= q.de || q.de < Math.floor(q.de) + 0.5)) || chemins[0]; const x = borne(v, s.de, s.a); const k = (s.rythme || doux)(x);
    if (s.libre) { s.p.getPoint(k, o.p); s.c.getPoint(k, o.c); } else { s.p.getPointAt(k, o.p); s.c.getPointAt(k, o.c); }
    const plein = Math.sin(k * Math.PI); const g = s.libre ? 1 - plein * 0.85 : 1; const i = Math.min(5, Math.floor(v)); const t = v - i; const fa = s.x.fov || 32, fb = s.y.fov || 32;
    const e = i === 1 || i === 3 ? doux(borne(t, 0.3, 0.58)) : i === 2 ? doux(borne(t, 0.45, 0.69)) : doux(borne(t, 0.22, 0.98));
    return Object.assign(o, { dx: (s.x.dx + (s.y.dx - s.x.dx) * k) * g, dy: (s.x.dy + (s.y.dy - s.x.dy) * k) * g, roulis: (s.roulis || 0) * Math.sin(k * Math.PI * 2) * plein, fov: fa + (fb - fa) * k + (s.large || 0) * plein, mobile: plein, arret: i, teinte: e, voile: borne(v, 2.57, 2.68) * (1 - borne(v, 2.72, 2.82)), dehors: i === 2 && local.copy(o.p).applyMatrix4(versAvion).x > HUBLOT.x - 0.17 });
  };
  const asseoir = () => { if (assis) return false; assis = true; if (cadre) cadrer(...cadre); return true; };
  return { cadrer, lire, asseoir, places, PHOTOS };
}
