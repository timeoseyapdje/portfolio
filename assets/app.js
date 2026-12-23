const $ = (s, r = document) => r.querySelector(s);
const calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
const racine = document.documentElement; const arrets = JSON.parse($('#donnees').textContent); const canvas = $('#scene');
let main = $('main'); let monde = null; let vue = main.dataset.vue;

/* ---------- Où en est la visite ---------- */
const progression = () => {
  if (vue === 'promenade' || vue === 'apropos') { const s = main.querySelectorAll('.arret, .chapitre'); return s.length ? Math.min(s.length - 1, Math.max(0, (scrollY - s[0].offsetTop) / s[0].offsetHeight)) : 0; }
  const h = racine.scrollHeight - innerHeight; return h > 0 ? Math.min(1, scrollY / h) : 0;
};
const agir = (i) => monde?.agir(i);
/* ---------- La place libre autour des textes, où la 3D vient se loger ---------- */
const boiteTexte = (e) => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect(); };
const mesurer = () => {
  const W = innerWidth, H = innerHeight; const haut = $('.barre').offsetHeight + 8; const etroit = W < 820 && H > W; const bas = H - (etroit ? 0 : 14);
  const surface = (z, l, h) => Math.min((z.x1 - z.x0) / l, (z.y1 - z.y0) / h);
  if (vue === 'plan') { const l = boiteTexte($('.plan ul', main)); return [etroit ? { x0: 6, x1: W - 6, y0: haut, y1: Math.max(haut + 120, $('.plan h1', main).offsetTop - 14) } : { x0: l.right + 24, x1: W - 10, y0: haut, y1: H - 10 }]; }
  return [...main.querySelectorAll(vue === 'promenade' || vue === 'apropos' ? '.cadre' : '.ouverture')].map((c) => {
    const o = c.getBoundingClientRect(); const t = boiteTexte($('.geant', c)); const x = $('.texte', c).getBoundingClientRect(); const xt = Math.max(...[...$('.texte', c).children].map((e) => boiteTexte(e).right)); const tb = t.bottom - o.top + 6, th = x.top - o.top - 10;
    if (etroit) return { x0: 6, x1: W - 6, y0: tb, y1: Math.max(tb + 90, th) };
    if (W >= 820 && c.closest('.droite')) return { x0: 0, x1: Math.min(t.left, x.left) - 20, y0: haut, y1: bas };
    const sous = { x0: xt + 28, x1: W - 16, y0: tb, y1: bas }; const forme = c.closest('.haut') ? [1.8, 3.3] : [4.85, 3.47]; const cote = { x0: Math.max(xt, t.right) + 28, x1: W - 16, y0: haut, y1: bas }; // sous le titre, ou à côté s'il est court
    return surface(cote, ...forme) > surface(sous, ...forme) ? cote : sous;
  });
};
const cadrer = () => { main.classList.add('mesure'); monde?.cadrer(mesurer()); main.classList.remove('mesure'); };
/* À propos : chaque texte arrive de loin, se pose, puis passe devant la caméra quand elle s'envole. */
let joues = [];
const monter = (p) => {
  if (vue !== 'apropos' || calme) return; const s = main.querySelectorAll('.chapitre');
  s.forEach((c, i) => { const d = p - i; const fin = i === s.length - 1; const e = d < 0 ? Math.max(-1, Math.min(0, (d - .05) / .08)) : fin ? 0 : Math.min(1, Math.max(0, (d - .22) / .13)); if (joues[i] !== e || !c.style.length) { joues[i] = e; c.style.setProperty('--e', e.toFixed(3)); c.style.setProperty('--o', (1 - Math.abs(e)).toFixed(3)); c.classList.toggle('loin', Math.abs(e) === 1); } });
};
document.addEventListener('focusin', (e) => { const c = vue === 'apropos' && !calme && monde && e.target.closest?.('.chapitre.loin'); if (c) scrollTo({ top: c.offsetTop, behavior: 'instant' }); });

const surClic = (c) => {
  if (c === 'chaise') { if (vue === 'plan') naviguer('/a-propos'); else monde.toupie(); return; }
  if (vue === 'plan') naviguer(c === 0 ? '/' : arrets[c].slug ? `/projets/${arrets[c].slug}` : '/contact'); else agir(c);
};

/* ---------- 3D : chargée après le texte, et facultative ---------- */
async function lancer() {
  try {
    const [{ creerMonde }, { charger }] = await Promise.all([import('#monde'), import('#objets')]); await charger();
    monde = creerMonde(canvas, arrets, { calme, surClic });
  } catch (e) { racine.classList.add('sans-3d'); console.warn('3D indisponible', e); return; }
  let l, h; const taille = () => { if (l === innerWidth && Math.abs(h - innerHeight) < 120 && innerWidth < 820) return; l = innerWidth; h = innerHeight; monde.taille(l, h, devicePixelRatio); cadrer(); }; // la barre d'adresse mobile ne redimensionne pas la scène
  await document.fonts.ready; taille(); addEventListener('resize', taille);
  monde.aller(vue, +main.dataset.arret); monde.avancer(progression()); monde.placer(); racine.classList.add('avec-3d');
  canvas.addEventListener('webglcontextlost', () => { racine.classList.remove('avec-3d'); racine.classList.add('sans-3d'); });
  let avant = performance.now(); let couleur;
  const boucle = (t) => { const dt = Math.min(0.05, (t - avant) / 1000); avant = t; const p = progression(); monde.avancer(p); monter(p); const c = monde.image(dt); if (c !== couleur) { couleur = c; racine.style.setProperty('--fond', '#' + c); } requestAnimationFrame(boucle); };
  requestAnimationFrame(boucle);
}

/* ---------- Changer de page sans quitter le monde ---------- */
const interne = (a) => a && a.origin === location.origin && !a.target && !a.hasAttribute('download') && !/\.\w+$/.test(a.pathname);
let voyage = 0;
async function naviguer(url, { pousser = true, y = 0 } = {}) {
  const n = ++voyage; const u = new URL(url, location.href);
  if (!monde) { location.href = u; return; }
  main.classList.add('part');
  try {
    const [r] = await Promise.all([fetch(u), new Promise((f) => setTimeout(f, calme ? 0 : 260))]);
    const d = new DOMParser().parseFromString(await r.text(), 'text/html'); if (n !== voyage) return;
    const neuf = d.querySelector('main'); if (!neuf) throw new Error('page inattendue');
    if (pousser) { history.replaceState({ y: scrollY }, ''); history.pushState({ y: 0 }, '', u); }
    main.replaceWith(neuf); main = neuf; vue = main.dataset.vue; document.title = d.title;
    $('.barre nav').replaceWith(d.querySelector('.barre nav')); scrollTo({ top: y, behavior: 'instant' });
    monde.aller(vue, +main.dataset.arret); cadrer(); equiper(); joues = []; main.classList.add('arrive'); if (pousser) main.focus({ preventScroll: true });
  } catch { if (n === voyage) location.href = u; }
}
history.scrollRestoration = 'manual';
addEventListener('popstate', (e) => { if (monde) naviguer(location.href, { pousser: false, y: e.state?.y || 0 }); });
addEventListener('pagehide', () => history.replaceState({ y: scrollY }, ''));
if (history.state?.y) scrollTo({ top: history.state.y, behavior: 'instant' });
document.addEventListener('click', (e) => {
  const a = e.target.closest('a'); if (!interne(a) || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  if (a.hash && a.pathname === location.pathname) return;
  e.preventDefault(); if (a.pathname === location.pathname) scrollTo({ top: 0, behavior: calme ? 'auto' : 'smooth' }); else naviguer(a.href);
});

/* ---------- Petits comportements de page ---------- */
function equiper() {
  main.querySelectorAll('[data-objet]').forEach((a) => { const i = +a.dataset.objet; for (const [e, v] of [['pointerenter', i], ['focus', i], ['pointerleave', -1], ['blur', -1]]) a.addEventListener(e, () => monde?.survoler(v)); });
  const geste = $('.geste', main); // l'objet se manipule aussi au clavier
  if (geste && monde) { const b = Object.assign(document.createElement('button'), { type: 'button', className: 'animer', textContent: "Animer l'objet" }); b.addEventListener('click', () => agir(+main.dataset.arret)); geste.after(b); }
  const copier = $('[data-copier]', main);
  if (copier && navigator.clipboard) {
    copier.hidden = false; copier.addEventListener('click', async () => {
      const etat = $('#etat'); try { await navigator.clipboard.writeText(copier.dataset.copier); etat.textContent = copier.textContent = 'Adresse copiée'; agir(arrets.length - 1); } catch { etat.textContent = copier.textContent = 'Copie refusée par le navigateur'; }
      setTimeout(() => { copier.textContent = "Copier l'adresse"; }, 2500);
    });
  }
}

await lancer(); equiper();
