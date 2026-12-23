// Écrit toutes les pages à partir de contenu.json (à la main) et data/depots.json (GitHub).
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const c = JSON.parse(await readFile('contenu.json', 'utf8'));
const { depots, horsLigne = [] } = JSON.parse(await readFile('data/depots.json', 'utf8'));
// Échappe le HTML et pose les espaces insécables du français.
const h = (s = '') => String(s).replace(/ (?=[:;!?%»])/g, '\u00a0').replace(/[&<>"']/g, (x) => `&#${x.charCodeAt(0)};`);
const empreinte = createHash('sha1');
for (const f of ['style.css', 'app.js', 'monde.js', 'objets.js', 'vol.js', 'voyage.js']) empreinte.update(await readFile(`assets/${f}`));
const v = empreinte.digest('hex').slice(0, 8);

const COULEURS = ['#F29A8E', '#8FD3EA', '#D9C2F5', '#F5D76E'];
const jour = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric', timeZone: 'Europe/Paris' });
const date = (d) => `<time datetime="${h(d)}">${jour.format(new Date(d))}</time>`;
const court = (s = '', n = 220) => (s.length > n ? s.slice(0, s.lastIndexOf(' ', n)) + '…' : s);
const slug = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/* ---------- Projets : fiches rédigées, puis nouveaux dépôts ---------- */
const auto = (d, i) => ({
  slug: slug(d.nom), titre: (d.readmeTitre || d.nom.replace(/[-_]+/g, ' ')).split(/\s[—–|:-]\s/)[0],
  objet: 'chemise', geste: 'Touchez le dossier pour l\'ouvrir.', couleur: COULEURS[i % COULEURS.length],
  resume: court(d.description || d.readmeTexte || `Un projet en ${d.stack.join(', ') || 'cours'}.`),
  points: [], stack: d.stack, site: d.site, code: d.url, date: d.pousse,
});
const projets = [];
for (const f of c.projets) {
  if (!f.depot) { projets.push({ ...f }); continue; }
  const d = depots.find((x) => x.fiche === f.depot);
  if (!d) continue; // dépôt supprimé ou devenu privé
  const aChange = f.identifiant && d.readmeTitre && !d.readmeTitre.toLowerCase().includes(f.identifiant.toLowerCase());
  projets.push(aChange ? auto(d, 0) : { ...f, stack: f.stack === 'auto' ? d.stack : f.stack, code: d.url, date: d.pousse });
}
depots.filter((d) => !d.fiche).forEach((d, i) => projets.push(auto(d, i)));
for (const p of projets) if (horsLigne.includes(p.site)) delete p.site;
projets.sort((a, b) => b.date.localeCompare(a.date));

// Un titre long en un seul mot peut se couper à sa majuscule.
const ht = (t) => h(t).replace(/([a-zà-ÿ]{5,})([A-Z][a-zà-ÿ]{5,})/g, '$1<wbr>$2');

/* ---------- Gabarit ---------- */
const monde = JSON.stringify([
  { objet: 'dossier', couleur: '#FFFFFF' },
  ...projets.map((p) => ({ objet: p.objet, couleur: p.couleur, slug: p.slug, titre: p.titre })),
  { objet: 'chambre', couleur: '#FFD9A8' },
]).replace(/</g, '\\u003c');

const pages = [];
const page = async (fichier, { titre, description, vue, arret = 0, corps, couleur = '#FFFFFF', indexer = true }) => {
  const chemin = fichier === 'index.html' ? '/' : '/' + fichier.replace(/\.html$/, '');
  if (indexer) pages.push(chemin);
  const lien = (href, texte) => `<a href="${href}"${chemin === href || (href === '/projets' && chemin.startsWith('/projets/')) ? ' aria-current="page"' : ''}>${texte}</a>`;
  await writeFile(fichier, `<!doctype html>
<!-- Fichier généré par scripts/build.mjs : modifier contenu.json, pas cette page. -->
<html lang="fr" style="--fond:${couleur}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${h(titre)}</title>
<meta name="description" content="${h(description)}">
<meta name="theme-color" content="${couleur}" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#18181c" media="(prefers-color-scheme: dark)">
${indexer ? `<link rel="canonical" href="${h(c.siteUrl + chemin)}">` : '<meta name="robots" content="noindex">'}
${chemin === '/' && c.verificationGoogle ? `<meta name="google-site-verification" content="${h(c.verificationGoogle)}">\n` : ''}<meta property="og:type" content="website">
<meta property="og:locale" content="fr_FR">
<meta property="og:title" content="${h(titre)}">
<meta property="og:description" content="${h(description)}">
<meta property="og:image" content="${h(c.siteUrl)}/favicon.jpg">
<link rel="icon" href="/favicon.jpg" type="image/jpeg">
<link rel="preload" href="/assets/fonts/open-sans.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/assets/style.css?v=${v}">
<script type="importmap">{"imports":{"three":"/assets/vendor/three.module.min.js","#objets":"/assets/objets.js?v=${v}","#monde":"/assets/monde.js?v=${v}","#vol":"/assets/vol.js?v=${v}","#voyage":"/assets/voyage.js?v=${v}"}}</script>
<script type="application/json" id="donnees">${monde}</script>
<script type="module" src="/assets/app.js?v=${v}"></script>
</head>
<body>
<a class="evitement" href="#contenu">Aller au contenu</a>
<header class="barre">
  <a class="marque" href="/">Timéo Seyapdje</a>
  <nav aria-label="Navigation principale">${lien('/projets', 'Projets')}${lien('/a-propos', 'À propos')}${lien('/contact', 'Contact')}</nav>
</header>
<canvas id="scene" aria-hidden="true"></canvas>
<main id="contenu" tabindex="-1" data-vue="${vue}" data-arret="${arret}">
${corps}
</main>
</body>
</html>
`);
};

const liens = (p) => `<p class="liens">${p.site ? `<a class="bouton" href="${h(p.site)}" target="_blank" rel="noopener">Ouvrir le site</a>` : ''}${p.code ? `<a href="${h(p.code)}" target="_blank" rel="noopener">Lire le code</a>` : ''}</p>`;
const signature = `${c.nom}, ${c.metier.toLowerCase()} à ${c.ville}`;
const base = c.nom.split(' ')[0] + ' ' + c.nom.split(' ').at(-1);

/* ---------- Accueil : la promenade ---------- */
await page('index.html', {
  titre: signature, description: `${signature}. ${c.disponibilite}. Une promenade en 3D parmi ses projets.`, vue: 'promenade',
  corps: `<section class="arret depart">
  <div class="cadre">
    <h1 class="geant">${h(base)}</h1>
    <div class="texte">
      <p class="fort">${h(c.metier)} à ${h(c.ville)}. ${h(c.disponibilite)}.</p>
      <p>${h(c.accroche)}</p>
      <p class="liens"><span class="defiler">Scrollez pour commencer la visite</span><a href="/projets">Voir la liste</a></p>
    </div>
  </div>
</section>
${projets.map((p, i) => `<section class="arret" id="arret-${i + 1}" style="--c:${p.couleur}">
  <div class="cadre">
    <h2 class="geant">${ht(p.titre)}</h2>
    <div class="texte">
      <p class="fort">${h(p.resume)}</p>
      <p class="liens"><a class="bouton" href="/projets/${p.slug}">Découvrir ${h(p.titre)}</a></p>
    </div>
  </div>
</section>`).join('\n')}
<section class="arret">
  <div class="cadre">
    <h2 class="geant">Et le vôtre&nbsp;?</h2>
    <div class="texte">
      <p class="fort">La visite s'arrête ici. Le prochain projet peut commencer par un message.</p>
      <p class="liens"><a class="bouton" href="mailto:${h(c.email)}">M'écrire</a><a href="/a-propos">Mieux me connaître</a></p>
    </div>
  </div>
</section>`,
});

/* ---------- Une page par projet ---------- */
await rm('projets', { recursive: true, force: true });
await mkdir('projets', { recursive: true });
for (const [i, p] of projets.entries()) {
  const suivant = projets[(i + 1) % projets.length];
  await page(`projets/${p.slug}.html`, {
    titre: `${p.titre}, un projet de ${base}`, description: p.resume, vue: 'projet', arret: i + 1, couleur: p.couleur,
    corps: `<section class="ouverture">
  <h1 class="geant">${ht(p.titre)}</h1>
  <div class="texte">
    <p class="fort">${h(p.resume)}</p>
    ${liens(p)}
    <p class="geste">${h(p.geste)} Faites glisser pour tourner autour.</p>
  </div>
</section>
${(p.points || []).map(([t, x]) => `<section class="point"><div class="texte"><h2>${h(t)}</h2><p>${h(x)}</p></div></section>`).join('\n')}
<section class="point fiche"><div class="texte">
  <h2>Construit avec</h2>
  <p class="fort">${h(p.stack.join(', '))}</p>
  ${p.note ? `<p>${h(p.note)}</p>` : ''}
  <p>Dernière modification : ${date(p.date)}.</p>
  ${liens(p)}
</div></section>
<section class="suite" style="--c:${suivant.couleur}"><a href="/projets/${suivant.slug}"><span>Continuer la promenade</span> <strong class="geant">${ht(suivant.titre)}</strong></a></section>`,
  });
}

/* ---------- Plan, à propos, contact, 404 ---------- */
await page('projets.html', {
  titre: `Les projets de ${base}`, description: `La liste des ${projets.length} projets de ${c.nom}.`, vue: 'plan',
  corps: `<section class="plan"><h1>Projets</h1>
<ul>${projets.map((p, i) => `<li><a href="/projets/${p.slug}" data-objet="${i + 1}" style="--c:${p.couleur}"><strong>${h(p.titre)}</strong><span>${h(p.resume)}</span></a></li>`).join('')}</ul></section>`,
});
await page('a-propos.html', {
  titre: `À propos de ${base}`, description: signature, vue: 'apropos',
  corps: `${[
    ['h1', 'Bonjour', `<p class="fort">Je suis ${h(c.nom)}, ${h(c.metier.toLowerCase())} à ${h(c.ville)}.</p><p class="defiler">Faites défiler, la caméra s'envole</p>`],
    ...c.apropos.map((p) => ['h2', p.titre, `<p class="fort">${h(p.texte)}</p>`]),
    ['h2', 'Mes outils', `<p class="fort">${h([...new Set(projets.flatMap((p) => p.stack))].join(', '))}.</p>`],
    ['h2', 'À vous', `<p class="fort">Vous avez fait le tour. Racontez-moi votre projet.</p><p class="liens"><a class="bouton" href="/contact">Me contacter</a><a href="/projets">Voir les projets</a></p>`],
  ].map(([b, t, x]) => `<section class="chapitre${t === 'Mes outils' ? ' droite' : /bouton|Strasbourg|étage/.test(t) ? ' haut' : ''}"><div class="cadre"><${b} class="geant">${ht(t)}</${b}><div class="texte">${x}</div></div></section>`).join('\n')}`,
});
await page('contact.html', {
  titre: `Contacter ${base}`, description: `Écrire à ${c.nom}.`, vue: 'contact', arret: projets.length + 1, couleur: '#FFD9A8',
  corps: `<section class="ouverture"><h1 class="geant">Écrivez-moi</h1><div class="texte">
<p class="fort">Une mission, un projet, une question\u00a0: je lis tous mes messages.</p>
<p><a class="courriel" href="mailto:${h(c.email)}">${h(c.email)}</a></p>
<p class="liens"><button type="button" class="bouton" data-copier="${h(c.email)}" hidden>Copier l'adresse</button><a href="https://github.com/${h(c.utilisateur)}" target="_blank" rel="noopener">GitHub</a><a class="discret" href="/credits" target="_blank">Crédits</a></p>
<p class="visuellement-cache" role="status" id="etat"></p></div></section>`,
});
await page('404.html', {
  titre: 'Page introuvable', description: 'Cette page n\'existe pas.', vue: 'perdu', indexer: false,
  corps: `<section class="ouverture"><h1 class="geant">Perdu&nbsp;?</h1><div class="texte"><p class="fort">Il n'y a rien à cette adresse. Moi aussi, je cherche.</p><p class="liens"><a class="bouton" href="/">Reprendre la promenade</a><a href="/projets">Voir les projets</a></p></div></section>`,
});
/* Les auteurs des modèles, à part : leurs licences demandent de les citer. Page de texte, sans 3D ni référencement. */
await writeFile('credits.html', `<!doctype html>
<!-- Fichier généré par scripts/build.mjs : modifier contenu.json, pas cette page. -->
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Crédits, ${base}</title>
<meta name="robots" content="noindex">
<link rel="icon" href="/favicon.jpg" type="image/jpeg">
<link rel="stylesheet" href="/assets/style.css?v=${v}">
</head>
<body>
<main class="credits"><h1>Crédits</h1>
<p>Personnage et chambre\u00a0: modèles trouvés sur Sketchfab, sous licence <a href="https://creativecommons.org/licenses/by/4.0/deed.fr">CC BY 4.0</a>, modifiés et allégés pour ce site\u00a0: ${c.creditsModeles.map(([t, a, id]) => `<a href="https://sketchfab.com/3d-models/${h(id)}">${h(t)}</a> par ${h(a)}`).join(', ')}. Sur l'ordinateur, le lion vient de <a href="https://game-icons.net">game-icons.net</a>, sous licence <a href="https://creativecommons.org/licenses/by/3.0/deed.fr">CC BY 3.0</a>, recoloré.</p>
<p><a href="/">Retour au site</a></p></main>
</body>
</html>
`);
await writeFile('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map((p) => `<url><loc>${c.siteUrl}${p}</loc></url>`).join('\n')}\n</urlset>\n`);
await writeFile('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${c.siteUrl}/sitemap.xml\n`);
console.log(`${pages.length} pages, ${projets.length} projets : ${projets.map((p) => p.titre).join(', ')}`);
