// Lit les dépôts publics sur GitHub et écrit data/depots.json.
// Toute erreur réseau arrête le script : on garde alors les données précédentes.
import { readFile, writeFile } from 'node:fs/promises';

const API = process.env.GITHUB_API_URL || 'https://api.github.com';
const contenu = JSON.parse(await readFile('contenu.json', 'utf8'));
const avant = JSON.parse(await readFile('data/depots.json', 'utf8').catch(() => '{"depots":[]}'));
const user = contenu.utilisateur;

const LIBELLES = {
  next: 'Next.js', react: 'React', vue: 'Vue', svelte: 'Svelte', astro: 'Astro', express: 'Express',
  typescript: 'TypeScript', '@prisma/client': 'Prisma', tailwindcss: 'Tailwind CSS', stripe: 'Stripe',
  '@supabase/supabase-js': 'Supabase', '@anthropic-ai/sdk': 'Claude API', 'next-auth': 'NextAuth.js',
  pg: 'PostgreSQL', mysql2: 'MySQL', mongoose: 'MongoDB', three: 'Three.js', expo: 'Expo',
};

async function gh(chemin, { brut = false } = {}) {
  const r = await fetch(API + chemin, {
    headers: {
      Accept: brut ? 'application/vnd.github.raw+json' : 'application/vnd.github+json',
      ...(process.env.GITHUB_TOKEN && { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` }),
    },
    signal: AbortSignal.timeout(20000),
  });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`GitHub ${r.status} sur ${chemin}`);
  return brut ? r.text() : r.json();
}

/** Titre et premier paragraphe d'un README, sans la syntaxe Markdown. */
function lireReadme(md) {
  if (!md) return {};
  const nu = (s) => s.replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]*>/g, '').replace(/[*_`]/g, '').replace(/\s+/g, ' ').trim();
  const titre = md.match(/^#\s+(.+)$/m);
  const blocs = md.replace(/```[\s\S]*?```/g, '').split(/\n\s*\n/).map((b) => b.trim());
  const para = blocs.filter((b) => !/^([#>|\-*!<]|\d+\.)/.test(b) || /^\*\*/.test(b)).map(nu).find((b) => b.length > 40);
  return { titre: titre && nu(titre[1]), texte: para };
}

/** Faux seulement si le site a clairement disparu ; un simple ralentissement ne retire pas le lien. */
async function enLigne(url) {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(15000) });
    return ![404, 410].includes(r.status);
  } catch (e) {
    return e.cause?.code !== 'ENOTFOUND';
  }
}

const web = (u) => (/^https?:\/\//.test(u || '') ? u : undefined);

const liste = [];
for (let page = 1; ; page++) {
  const lot = await gh(`/users/${user}/repos?per_page=100&type=owner&page=${page}`);
  if (!lot) throw new Error(`Utilisateur ${user} introuvable`);
  liste.push(...lot);
  if (lot.length < 100) break;
}
const masques = new Set(['portfolio', user, ...contenu.masquer].map((s) => s.toLowerCase()));
const visibles = liste.filter((r) => !r.private && !r.fork && !masques.has(r.name.toLowerCase()));
if (!visibles.length) throw new Error('Aucun dépôt public reçu : données conservées');

// Un dépôt renommé répond encore à son ancien nom : on garde le lien avec sa fiche.
const fiches = new Map();
for (const p of contenu.projets) {
  let r = visibles.find((v) => v.name.toLowerCase() === p.depot.toLowerCase());
  if (!r) {
    const suivi = await gh(`/repos/${user}/${p.depot}`);
    r = suivi && visibles.find((v) => v.id === suivi.id);
  }
  if (r) fiches.set(r.name, p);
}

const depots = await Promise.all(visibles.map(async (r) => {
  const [readme, paquet, langages] = await Promise.all([
    gh(`/repos/${r.full_name}/readme`, { brut: true }),
    gh(`/repos/${r.full_name}/contents/package.json`, { brut: true }),
    gh(`/repos/${r.full_name}/languages`),
  ]);
  let deps = {};
  try { const j = JSON.parse(paquet || '{}'); deps = { ...j.dependencies, ...j.devDependencies }; } catch { /* package.json illisible */ }
  const detectes = Object.keys(LIBELLES).filter((d) => deps[d]).map((d) => LIBELLES[d]);
  const { titre, texte } = lireReadme(readme);
  const fiche = fiches.get(r.name);
  let site;
  for (const u of new Set([web(fiche?.site), web(r.homepage)])) {
    if (u && await enLigne(u)) { site = u; break; }
  }
  return {
    nom: r.name,
    fiche: fiche?.depot,
    url: r.html_url,
    pousse: r.pushed_at,
    description: r.description || undefined,
    readmeTitre: titre,
    readmeTexte: texte,
    stack: detectes.length ? detectes : Object.keys(langages || {}).slice(0, 4),
    site,
    capture: avant.depots.find((d) => d.nom === r.name || (fiche && d.fiche === fiche.depot))?.capture,
  };
}));
depots.sort((a, b) => b.pousse.localeCompare(a.pousse));
await writeFile('data/depots.json', JSON.stringify({ depots }, null, 2) + '\n');
console.log(depots.map((d) => `${d.nom} · ${d.pousse.slice(0, 10)} · ${d.site || 'pas de site'}`).join('\n'));
