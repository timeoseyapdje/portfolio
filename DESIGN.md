# Direction

**Idée centrale.** On se promène dans le portfolio. Le Timéo en pixels du logo marche d'un projet à l'autre, et chaque projet est un objet posé dans son propre monde de couleur.

**Élément signature.** Le personnage. Il accompagne chaque page, salue, marche quand on avance et suit le curseur des yeux.

**Le monde.** Une boucle en 3D (Three.js) : le dossier CODE, les projets, puis la boîte aux lettres. Les pages ne le quittent jamais. Changer de page, c'est déplacer la caméra : devant un objet, autour de lui, ou au-dessus de toute la boucle pour la liste des projets.

**Objets, pas captures.** Un étal pour AkwaOne, une calculatrice pour Nkap Control, une carte ESP32 pour la station RS485, un chronomètre pour TOEIC Master, une bobine pour AfriqueSchengen, un scooter pour ShopLink, un cartable pour Colco. Chacun réagit quand on le touche.

**Palette.** Encre `#111113`, blanc au départ, puis une couleur claire par projet (champ `couleur`). Le texte reste toujours en encre.

**Typographie.** Anybody, très large et très grasse, passe derrière les objets comme sur une affiche. Hanken Grotesk pour le texte.

**Garde-fous.** Défilement natif, jamais détourné. Toutes les pages se lisent sans 3D et sans JavaScript. `prefers-reduced-motion` coupe la marche et les rotations. Le son est coupé par défaut.
