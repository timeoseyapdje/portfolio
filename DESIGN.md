# Direction

**Idée centrale.** On se promène dans le portfolio. La chaise de joueur de Timéo roule d'un projet à l'autre, et chaque projet est un objet posé dans son propre monde de couleur.

**Élément signature.** Son personnage, dans sa chaise de joueur, avec, sur les genoux, son MacBook Pro tactile couvert de stickers découpés à leur forme : Cameroun, Marvel, Michael Jackson, études, code et voyages. La chaise n'a pas de moteur : ce sont ses pouvoirs qui la font avancer, à commencer par sa bioélectricité, en éclairs bleus et blancs. Il salue en souriant à l'arrivée et code devant chaque projet. Pour aller de l'un à l'autre, quatre façons tirées au sort, jamais deux fois de suite la même : il décharge ses mains vers l'arrière, se tracte avec sa toile, éternue et part à reculons, ou se balance la tête en bas au bout de son fil. Sur la page Contact, l'ordinateur laisse place à son iPhone : il passe un appel. Entre deux, il tire une toile, éternue si fort que la chaise recule, ou fait signe. Sur la page introuvable, il code la tête en bas, pendu à sa toile. Tant que le personnage charge, la chaise fait la visite seule. Une bulle de bande dessinée accompagne chaque départ, différente selon la façon d'avancer. Quand on touche la chaise, elle part en toupie.

**Le monde.** Une boucle en 3D (Three.js) : un dossier « top secret », les projets, puis sa chambre de codeur : bureau à deux écrans, tableau d'enquête rempli d'idées et d'objectifs, affiches, collection de sneakers, panier de basket et panthère noire sur le lit. La chaise qui roule est celle de son bureau. Les pages ne le quittent jamais. Changer de page, c'est déplacer la caméra : devant un objet, autour de lui, ou au-dessus de toute la boucle pour la liste des projets.

**Objets, pas captures.** Un étal pour AkwaOne, une calculatrice pour Nkap Control, une carte ESP32 pour la station RS485, un chronomètre pour TOEIC Master, une bobine pour AfriqueSchengen, un scooter pour ShopLink, un cartable pour Colco. Chacun réagit quand on le touche.

**Palette.** Encre `#111113`, blanc au départ, puis une couleur claire par projet (champ `couleur`). Le texte reste toujours en encre.

**Jour et nuit.** Le site suit le réglage du système. La nuit, chaque couleur garde sa teinte en version sombre et l'encre devient ivoire. Le soleil de la scène baisse et la chambre s'éclaire à ses néons, rouge sous le panier et violet au bureau.

**Typographie.** Open Sans Condensed, très grasse et très grande, comme sur une affiche de film. Les objets se logent dans la place libre et ne couvrent jamais un texte. La même famille, moins serrée, pour le texte courant.

**Mouvement.** Chaque objet surgit avec un rebond quand on approche, puis joue sa scène une fois ; un clic la rejoue. Toutes suivent les mêmes principes d'animation (Disney, repris par Lasseter pour la 3D) : prise d'élan, étirement et tassement, dépassement, pièces décalées, amorti. Une scène commence et finit dans la même pose.

**À propos, un film.** La page se regarde comme une keynote, au rythme du défilement (`assets/vol.js` pour la caméra, `assets/voyage.js` pour les décors). Timéo est dans sa chambre à Douala ; la caméra passe par-dessus son épaule et plonge dans son ordinateur, sur un site de vols. On ressort au hublot de l'avion, avec Japoma en bas. Assis à sa place, il regarde sur son iPhone 18 Pro Max un site touristique de Strasbourg : la caméra entre dans l'écran, dans la photo de la cathédrale. On monte le long de la flèche, et on finit par la fenêtre de sa chambre d'aujourd'hui. Les deux écrans affichent une vraie vue 3D du décor suivant, au cadrage exact de la coupe : le raccord ne se voit pas. Les deux sites affichés sont inventés. Les décors sont des maquettes coupées, posées sur un fond uni, donc les textes restent lisibles. En mouvement réduit, chaque chapitre est un plan fixe.

**Garde-fous.** Défilement natif, jamais détourné. Toutes les pages se lisent sans 3D et sans JavaScript. `prefers-reduced-motion` coupe les déplacements et les rotations. Aucun son.
