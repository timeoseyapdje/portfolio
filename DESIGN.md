# Direction

**Idée centrale.** On se promène dans le portfolio. Timéo, modelé en 3D, roule d'un projet à l'autre sur sa chaise, et chaque projet est un objet posé dans son propre monde de couleur.

**Élément signature.** Le personnage : Timéo sans masque, lunettes carrées, dans une tenue inspirée de Miles Morales (veste verte, capuche rouge, short, baskets montantes). Il vit sur une chaise de joueur, un ordinateur couvert d'autocollants sur les genoux. Il se déplace de quatre façons, à tour de rôle : une toile tracte sa chaise, il éternue et part en arrière, sa bioélectricité allume le moteur du dossier, ou il se balance au bout d'une toile. Une bulle de bande dessinée accompagne chaque départ. Quand on le touche, il éternue et tourne.

**Le monde.** Une boucle en 3D (Three.js) : un dossier « top secret », les projets, puis un coin de sa chambre (bureau de joueur, affiches, baskets) avec une boîte aux lettres française couverte d'autocollants (cinéma, code, jeux vidéo, animés). Les pages ne le quittent jamais. Changer de page, c'est déplacer la caméra : devant un objet, autour de lui, ou au-dessus de toute la boucle pour la liste des projets.

**Objets, pas captures.** Un étal pour AkwaOne, une calculatrice pour Nkap Control, une carte ESP32 pour la station RS485, un chronomètre pour TOEIC Master, une bobine pour AfriqueSchengen, un scooter pour ShopLink, un cartable pour Colco. Chacun réagit quand on le touche.

**Palette.** Encre `#111113`, blanc au départ, puis une couleur claire par projet (champ `couleur`). Le texte reste toujours en encre.

**Typographie.** Open Sans Condensed, très grasse et très grande, comme sur une affiche de film. Les objets se logent dans la place libre et ne couvrent jamais un texte. La même famille, moins serrée, pour le texte courant.

**Mouvement.** Chaque objet surgit avec un rebond quand on approche, puis joue sa scène une fois ; un clic la rejoue. Toutes suivent les mêmes principes d'animation (Disney, repris par Lasseter pour la 3D) : prise d'élan, étirement et tassement, dépassement, pièces décalées, amorti. Une scène commence et finit dans la même pose.

**Garde-fous.** Défilement natif, jamais détourné. Toutes les pages se lisent sans 3D et sans JavaScript. `prefers-reduced-motion` coupe les déplacements et les rotations. Aucun son.
