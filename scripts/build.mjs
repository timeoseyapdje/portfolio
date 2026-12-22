// Assemble index.html à partir de contenu.json (écrit à la main) et data/depots.json (GitHub).
import { readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createHash } from 'node:crypto';

const c = JSON.parse(await readFile('contenu.json', 'utf8'));
const { depots } = JSON.parse(await readFile('data/depots.json', 'utf8'));
// Échappe le HTML et pose les espaces insécables du français.
const h = (s = '') => String(s).replace(/ (?=[:;!?%»])/g, '\u00a0').replace(/[&<>"']/g, (x) => `&#${x.charCodeAt(0)};`);
const version = async (f) => `/${f}?v=${createHash('sha1').update(await readFile(f)).digest('hex').slice(0, 8)}`;
const [css, js] = await Promise.all([version('assets/style.css'), version('assets/app.js')]);

const COULEURS = ['#F29A8E', '#B9A5F0', '#F2B94E', '#8FD3EA', '#2FC46B'];
const jour = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Paris' });
const date = (d) => `<time datetime="${h(d)}">${jour.format(new Date(d)).replace(/^1 /, '1er ')}</time>`;
const clair = (hex) => {
  const [r, v, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * v + 0.0722 * b > 0.2;
};
const court = (s = '', n = 220) => (s.length > n ? s.slice(0, s.lastIndexOf(' ', n)) + '…' : s);

const projets = [];
const autres = [];
depots.forEach((d, i) => {
  const f = c.projets.find((p) => p.depot === d.fiche);
  const aChange = f?.identifiant && d.readmeTitre && !d.readmeTitre.toLowerCase().includes(f.identifiant.toLowerCase());
  const base = { ...d, id: 'p-' + d.nom.toLowerCase().replace(/[^a-z0-9]+/g, '-') };
  const image = d.capture && existsSync(d.capture.fichier) ? d.capture.fichier : undefined;
  if (f && !aChange) {
    projets.push({ ...base, image, titre: f.titre, resume: f.resume, details: f.details, couleur: f.couleur, stack: f.stack === 'auto' ? d.stack : f.stack });
    return;
  }
  const texte = d.description || d.readmeTexte;
  const titre = (d.readmeTitre || d.nom.replace(/[-_]+/g, ' ')).split(/\s[—–|:-]\s/)[0];
  const p = { ...base, titre, resume: court(texte), couleur: f?.couleur || COULEURS[i % COULEURS.length], image: aChange && d.capture?.pousse !== d.pousse ? undefined : image };
  if (texte && (d.site || f)) projets.push(p); else autres.push(p);
});

/* Portrait du logo, une case par pixel. Les pupilles sont dessinées à part pour suivre le curseur. */
const PORTRAIT = `....................
....................
.......#######......
......#########.....
.....###########....
.....###########....
.....###.....###....
.....##.......##....
.....###########....
.....##..#.#..##....
.....##..#.#..##....
......####.####.....
......#.......#.....
.......#.....#......
........#####.......
........#...#.......
.....####...####....
...##############...
..################..
.##################.
.##################.`.split('\n');
const pixels = PORTRAIT.flatMap((l, y) => [...l.matchAll(/#+/g)].map((m) => `M${m.index} ${y}h${m[0].length}v1h-${m[0].length}z`)).join('');
const portrait = `<svg class="portrait" viewBox="0 0 20 21" shape-rendering="crispEdges" role="img" aria-label="Portrait en pixels de Timéo, avec ses lunettes">
<path fill="#fff" d="M0 0h20v21H0z"/><path d="${pixels}"/><g class="pupilles"><path d="M8 10h1v1h-1zM13 10h1v1h-1z"/></g><path class="paupieres" d="M7 9h2v2h-2zM12 9h2v2h-2z"/></svg>`;

const feuilles = projets.filter((p) => p.image).slice(0, 4).map((p, i) => `
      <a class="feuille" style="--i:${i}" href="#${p.id}"><img src="/${p.image}" width="1280" height="800" alt="Voir ${h(p.titre)}"></a>`).join('');

const chemise = (p, i) => `
    <span class="ancre" id="${p.id}"></span>
    <article class="chemise${clair(p.couleur) ? '' : ' sombre'}" style="--c:${p.couleur};--i:${i};--n:${i % 6}">
      <div class="onglet"><h3>${h(p.titre)}</h3></div>
      <div class="corps">
        <div class="texte">
          <p class="resume">${h(p.resume)}</p>
          ${p.details ? `<p>${h(p.details)}</p>` : ''}
          <p class="stack"><span>Construit avec</span> ${h(p.stack.join(', '))}.</p>
          <p class="modif">Dernière modification le ${date(p.pousse)}.</p>
          <p class="liens">${p.site ? `<a class="bouton" href="${h(p.site)}" target="_blank" rel="noopener">Ouvrir ${h(p.titre)}</a>` : ''}<a href="${h(p.url)}" target="_blank" rel="noopener">Lire le code</a></p>
        </div>
        ${p.image ? `<img class="capture" src="/${p.image}" width="1280" height="800" loading="lazy" alt="Page d'accueil de ${h(p.titre)}">` : ''}
      </div>
    </article>`;

const outils = new Map();
for (const p of projets) for (const o of p.stack) outils.set(o, [...(outils.get(o) || []), p]);
// Les outils qui servent exactement aux mêmes projets partagent une ligne.
const groupes = new Map();
for (const [o, ps] of outils) {
  const cle = ps.map((p) => p.id).join();
  groupes.set(cle, [[...(groupes.get(cle)?.[0] || []), o], ps]);
}
const lignes = [...groupes.values()].sort((a, b) => b[1].length - a[1].length).map(([os, ps]) => `
        <li><strong>${h(os.join(', '))}</strong><span>${ps.map((p) => `<a href="#${p.id}" style="--c:${p.couleur}"${clair(p.couleur) ? '' : ' class="sombre"'}>${h(p.titre)}</a>`).join(' ')}</span></li>`).join('');

const dernier = projets[0];
const description = `${c.nom}, ${c.metier.toLowerCase()} à ${c.ville}. ${c.accroche}`;
const mots = c.nom.split(' ');
const nomFamille = mots.pop();

await writeFile('index.html', `<!doctype html>
<!-- Fichier généré par scripts/build.mjs : modifier contenu.json, pas cette page. -->
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${h(c.nom)}, ${h(c.metier.toLowerCase())}</title>
<meta name="description" content="${h(description)}">
<meta name="theme-color" content="#ffffff">
<link rel="canonical" href="${h(c.siteUrl)}/">
<meta property="og:type" content="website">
<meta property="og:locale" content="fr_FR">
<meta property="og:title" content="${h(c.nom)}, ${h(c.metier.toLowerCase())}">
<meta property="og:description" content="${h(c.accroche)}">
<meta property="og:url" content="${h(c.siteUrl)}/">
<meta property="og:image" content="${h(c.siteUrl)}/favicon.jpg">
<link rel="icon" href="/favicon.jpg" type="image/jpeg">
<link rel="preload" href="/assets/fonts/anybody.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${css}">
<script src="${js}" defer></script>
</head>
<body>
<a class="evitement" href="#projets">Aller aux projets</a>
<header class="accueil">
  <nav aria-label="Navigation principale">
    <a href="#projets">Projets</a><a href="#outils">Outils</a><a href="#apropos">À propos</a><a href="#contact">Contact</a>
  </nav>
  <div class="feuilles">${feuilles}
  </div>
  <div class="dossier">
    <div class="face">
      <div class="identite">
        <h1><span>${h(mots.join(' '))}</span> <span>${h(nomFamille)}</span></h1>
        <p class="metier">${h(c.metier)}, ${h(c.ville)}. ${h(c.disponibilite)}.</p>
        <p>${h(c.accroche)}</p>
        <p class="liens"><a class="bouton" href="#projets">Voir les ${projets.length} projets</a><a href="mailto:${h(c.email)}">M'écrire</a></p>
        <p class="modif">Dernier travail publié : <a href="#${dernier.id}">${h(dernier.titre)}</a>, le ${date(dernier.pousse)}.</p>
      </div>
      <div class="photo">${portrait}<span aria-hidden="true">CODE</span></div>
    </div>
  </div>
</header>

<main>
  <section class="projets" id="projets" aria-labelledby="t-projets">
    <div class="intro"><h2 id="t-projets">Projets</h2><p>Le plus récemment modifié est devant.</p></div>
    <div class="classeur">${projets.map(chemise).join('')}
    </div>
  </section>
${autres.length ? `
  <section class="autres" aria-labelledby="t-autres">
    <h2 id="t-autres">Aussi sur GitHub</h2>
    <ul>${autres.map((p) => `
      <li><a href="${h(p.url)}" target="_blank" rel="noopener">${h(p.titre)}</a> <span>${h(p.resume || p.stack.join(', '))}</span></li>`).join('')}
    </ul>
  </section>
` : ''}
  <section class="outils" id="outils" aria-labelledby="t-outils">
    <div class="intro"><h2 id="t-outils">Outils</h2><p>Chaque outil, et le projet où il tourne.</p></div>
    <ul>${lignes}
    </ul>
  </section>

  <section class="apropos" id="apropos" aria-labelledby="t-apropos">
    <h2 id="t-apropos">À propos</h2>
    <div>${c.apropos.map((p) => `<p>${h(p)}</p>`).join('')}</div>
  </section>
</main>

<footer class="dossier contact" id="contact">
  <div class="face">
    <h2>Un projet, une mission, une question&nbsp;?</h2>
    <p class="liens"><a class="courriel" href="mailto:${h(c.email)}">${h(c.email)}</a><button type="button" class="bouton" data-copier="${h(c.email)}" hidden>Copier l'adresse</button><a href="https://github.com/${h(c.utilisateur)}" target="_blank" rel="noopener">GitHub</a></p>
    <p class="visuellement-cache" role="status" id="etat"></p>
  </div>
</footer>
</body>
</html>
`);
console.log(`index.html : ${projets.length} projets, ${autres.length} autres dépôts`);
