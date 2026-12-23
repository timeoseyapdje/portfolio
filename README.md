# Portfolio de Timéo Dave Seyapdje

Site statique avec une scène Three.js. Les pages HTML sont générées : ne pas les modifier à la main.

## Ce qui se met à jour seul

Chaque nuit, `.github/workflows/mise-a-jour.yml` lit les dépôts publics GitHub, puis publie s'il y a du nouveau. Vercel redéploie à chaque commit sur `main`.

- L'ordre des projets et leur date de modification.
- Les nouveaux dépôts publics : ils reçoivent une page et une place dans le monde, avec un dossier comme objet.
- Les liens vers des sites disparus, qui sont retirés, comme les dépôts supprimés ou devenus privés.
- Un dépôt dont le contenu a changé : si le titre du README ne contient plus `identifiant`, la fiche rédigée est remplacée par le README.

Pour la lancer tout de suite : onglet Actions, « Mise à jour du portfolio », Run workflow.

## Ce qui s'écrit à la main

Tout est dans `contenu.json`. Modifier ce fichier sur `main` régénère le site.

- `verificationGoogle` : le code de Google Search Console, placé sur l'accueil. À garder, sinon Google retire l'accès.
- `masquer` : dépôts publics à ne pas montrer.
- Un projet sans dépôt public n'a pas de champ `depot`, mais une `date`.
- `objet` : `etal`, `calculatrice`, `carte`, `chrono`, `bobine`, `scooter`, `cartable` ou `chemise` (dossier). Ils sont modelés dans `assets/objets.js`.
- `creditsModeles` : les auteurs des modèles du personnage, de la chambre et des décors du film, cités sur la page `/credits`, liée depuis Contact (la licence CC BY l'exige).

## En local

```bash
node scripts/build.mjs     # régénère les pages
node scripts/serveur.mjs   # http://localhost:8000
```
