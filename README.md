# Portfolio de Timéo Dave Seyapdje

Site statique, sans framework. `index.html` est généré : ne pas le modifier à la main.

## Ce qui se met à jour seul

Chaque nuit, `.github/workflows/mise-a-jour.yml` lit les dépôts publics GitHub, puis publie s'il y a du nouveau. Vercel redéploie à chaque commit sur `main`.

- L'ordre des projets et la date de dernière modification.
- Les nouveaux dépôts publics. Avec une description et un site en ligne, ils ont leur propre dossier ; sinon ils rejoignent la liste « Aussi sur GitHub ».
- Les captures d'écran, refaites quand le dépôt a changé.
- Les liens morts et les dépôts supprimés ou passés en privé, qui sont retirés.
- Un dépôt dont le contenu a changé : si le titre du README ne contient plus `identifiant`, la fiche rédigée est remplacée par le README.

Pour lancer la mise à jour tout de suite : onglet Actions, « Mise à jour du portfolio », Run workflow.

## Ce qui s'écrit à la main

Tout est dans `contenu.json` : présentation, textes des projets, couleurs. Modifier ce fichier sur `main` régénère le site. Pour cacher un dépôt public, ajouter son nom dans `masquer`.

## En local

```bash
node scripts/build.mjs        # régénère index.html
python3 -m http.server 8000   # puis ouvrir http://localhost:8000
```
