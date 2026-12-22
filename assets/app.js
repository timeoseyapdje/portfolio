const $ = (s, r = document) => r.querySelector(s);
const calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
const racine = document.documentElement; const arrets = JSON.parse($('#donnees').textContent); const canvas = $('#scene');
let main = $('main'); let monde = null; let vue = main.dataset.vue; let sons = null; let audio = null;

/* ---------- Où en est la visite ---------- */
const progression = () => {
  if (vue === 'promenade') { const s = main.querySelectorAll('.arret'); return s.length ? Math.min(s.length - 1, Math.max(0, (scrollY - s[0].offsetTop) / s[0].offsetHeight)) : 0; }
  const h = racine.scrollHeight - innerHeight; return h > 0 ? Math.min(1, scrollY / h) : 0;
};
const agir = (i) => { if (monde?.agir(i)) sonner(arrets[i].objet); };
/* ---------- Les pixels perdus : un par monde, mémorisés sur l'appareil ---------- */
const cle = (a) => a.slug || a.objet; let trouves = new Set();
try { trouves = new Set(JSON.parse(localStorage.getItem('pixels') || '[]')); } catch { /* stockage indisponible : la partie dure le temps de la visite */ }
const manquants = () => arrets.map((a, i) => ({ ...a, i })).filter((a) => !trouves.has(cle(a)));
const compteur = $('#pixels'); const annonce = $('#annonce'); let fermer;
const annoncer = (html, duree = 5000) => { annonce.innerHTML = html; annonce.classList.add('la'); clearTimeout(fermer); fermer = setTimeout(() => annonce.classList.remove('la'), duree); };
const compter = () => { compteur.textContent = `Pixels ${arrets.length - manquants().length}/${arrets.length}`; };
const FINI = 'Tous les pixels sont là. Merci, ma couronne est complète ! <a href="/contact">Écrivez-moi</a>';
const surPixel = (i, n, total) => {
  trouves.add(cle(arrets[i])); try { localStorage.setItem('pixels', JSON.stringify([...trouves])); } catch { /* idem */ }
  compter(); $('.ramasser', main)?.remove(); sonner(n === total ? 'complet' : 'pixel');
  if (n === total) annoncer(FINI, 12000); else annoncer(`Pixel retrouvé ! Encore ${total - n}.`, 3000);
};
compteur.addEventListener('click', () => {
  const m = manquants(); if (!m.length) { annoncer(FINI, 9000); return; }
  const a = m[0]; const [url, nom] = a.slug ? [`/projets/${a.slug}`, a.titre.replace(/[&<>"]/g, '')] : a.i ? ['/contact', 'la boîte aux lettres'] : ['/', 'le dossier'];
  annoncer(`Le prochain se cache près de <a href="${url}">${nom}</a>. Faites tourner l'objet pour le voir.`, 9000);
});

const surClic = (c) => {
  if (c.pixel !== undefined) { monde.ramasser(c.pixel); return; }
  if (c === 'timeo') { if (vue === 'plan') naviguer('/a-propos'); else { monde.masquer(); sonner('masque'); } return; }
  if (vue === 'plan') naviguer(c === 0 ? '/' : arrets[c].slug ? `/projets/${arrets[c].slug}` : '/contact'); else agir(c);
};

/* ---------- 3D : chargée après le texte, et facultative ---------- */
async function lancer() {
  try {
    const [{ creerMonde }, o] = await Promise.all([import('#monde'), import('#objets')]);
    sons = o.SONS; monde = creerMonde(canvas, arrets, { calme, surClic, surPixel }); monde.reprendre(arrets.map((a, i) => (trouves.has(cle(a)) ? i : -1)).filter((i) => i >= 0)); compter();
  } catch (e) { racine.classList.add('sans-3d'); console.warn('3D indisponible', e); return; }
  let l, h; const taille = () => { if (l === innerWidth && Math.abs(h - innerHeight) < 120 && innerWidth < 820) return; l = innerWidth; h = innerHeight; monde.taille(l, h, devicePixelRatio); }; // la barre d'adresse mobile ne redimensionne pas la scène
  taille(); addEventListener('resize', taille);
  monde.aller(vue, +main.dataset.arret); monde.avancer(progression()); monde.placer(); racine.classList.add('avec-3d'); $('#son').hidden = compteur.hidden = false;
  canvas.addEventListener('webglcontextlost', () => { racine.classList.remove('avec-3d'); racine.classList.add('sans-3d'); });
  let avant = performance.now(); let couleur;
  const boucle = (t) => { const dt = Math.min(0.05, (t - avant) / 1000); avant = t; monde.avancer(progression()); const c = monde.image(dt); if (c !== couleur) { couleur = c; racine.style.setProperty('--fond', '#' + c); } requestAnimationFrame(boucle); };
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
    monde.aller(vue, +main.dataset.arret); equiper(); main.classList.add('arrive'); if (pousser) main.focus({ preventScroll: true });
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
  const ici = vue === 'projet' || vue === 'contact' ? +main.dataset.arret : vue === 'promenade' ? 0 : -1;
  if (monde && arrets[ici] && !trouves.has(cle(arrets[ici]))) { const b = Object.assign(document.createElement('button'), { type: 'button', className: 'animer ramasser', textContent: 'Ramasser le pixel caché' }); b.addEventListener('click', () => { if (monde.ramasser(ici)) compteur.focus({ preventScroll: true }); }); $('.texte', main).append(b); }
  const copier = $('[data-copier]', main);
  if (copier && navigator.clipboard) {
    copier.hidden = false; copier.addEventListener('click', async () => {
      const etat = $('#etat'); try { await navigator.clipboard.writeText(copier.dataset.copier); etat.textContent = copier.textContent = 'Adresse copiée'; agir(arrets.length - 1); } catch { etat.textContent = copier.textContent = 'Copie refusée par le navigateur'; }
      setTimeout(() => { copier.textContent = "Copier l'adresse"; }, 2500);
    });
  }
}

/* ---------- Son : coupé tant qu'on ne le demande pas ---------- */
const bouton = $('#son');
bouton.addEventListener('click', () => { const actif = bouton.getAttribute('aria-pressed') !== 'true'; if (actif) { audio ??= new AudioContext(); audio.resume(); } bouton.setAttribute('aria-pressed', actif); bouton.textContent = actif ? 'Couper le son' : 'Activer le son'; if (actif) sonner('defaut'); });
function sonner(objet) {
  if (!audio || bouton.getAttribute('aria-pressed') !== 'true') return;
  for (const [f, depart, duree, forme] of sons[objet] || sons.defaut) {
    const o = audio.createOscillator(); const g = audio.createGain(); const t = audio.currentTime + depart; o.type = forme; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.07, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + duree); o.connect(g).connect(audio.destination); o.start(t); o.stop(t + duree + 0.02);
  }
}

await lancer(); equiper();
