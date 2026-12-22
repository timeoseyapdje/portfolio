// Refait la capture d'un site quand son dépôt a bougé depuis la précédente.
// Un site qui répond mal garde son ancienne image.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';

const contenu = JSON.parse(await readFile('contenu.json', 'utf8'));
const data = JSON.parse(await readFile('data/depots.json', 'utf8'));
const aFaire = data.depots.filter((d) => d.site && d.capture?.pousse !== d.pousse);
if (!aFaire.length) { console.log('Captures à jour'); process.exit(0); }

await mkdir('assets/captures', { recursive: true });
const nav = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : { channel: 'chrome' });
for (const d of aFaire) {
  const ctx = await nav.newContext({ viewport: { width: 1280, height: 800 }, locale: 'fr-FR' });
  try {
    const stockage = contenu.projets.find((p) => p.depot === d.fiche)?.stockage || {};
    await ctx.addInitScript((s) => { for (const k in s) localStorage.setItem(k, s[k]); }, stockage);
    const page = await ctx.newPage();
    const r = await page.goto(d.site, { waitUntil: 'load', timeout: 45000 });
    if (!r?.ok()) throw new Error(`réponse ${r?.status()}`);
    await page.waitForTimeout(4000);
    const fichier = `assets/captures/${d.nom.toLowerCase().replace(/[^a-z0-9_-]/g, '-')}.jpg`;
    await page.screenshot({ path: fichier, type: 'jpeg', quality: 82 });
    d.capture = { fichier, pousse: d.pousse };
    console.log(`${d.nom} : capture refaite`);
  } catch (e) {
    console.log(`${d.nom} : capture conservée (${e.message.split('\n')[0]})`);
  }
  await ctx.close();
}
await nav.close();
await writeFile('data/depots.json', JSON.stringify(data, null, 2) + '\n');
