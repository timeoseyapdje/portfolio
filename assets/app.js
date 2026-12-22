const calme = matchMedia('(prefers-reduced-motion: reduce)');
const portrait = document.querySelector('.portrait');
const pupilles = portrait?.querySelector('.pupilles');

/* Les pupilles sautent d'un pixel entier, comme le reste du portrait. */
if (pupilles && !calme.matches) {
  addEventListener('pointermove', (e) => {
    const r = portrait.getBoundingClientRect();
    const x = e.clientX < r.left + r.width * 0.52 ? -1 : 0;
    const y = e.clientY < r.top + r.height * 0.48 ? -1 : 0;
    pupilles.style.transform = `translate(${x}px, ${y}px)`;
  }, { passive: true });
}

const copier = document.querySelector('[data-copier]');
if (copier && navigator.clipboard) {
  copier.hidden = false;
  copier.addEventListener('click', async () => {
    const etat = document.getElementById('etat');
    try {
      await navigator.clipboard.writeText(copier.dataset.copier);
      etat.textContent = copier.textContent = 'Adresse copiée';
    } catch {
      etat.textContent = copier.textContent = 'Copie refusée par le navigateur';
    }
    setTimeout(() => { copier.textContent = "Copier l'adresse"; }, 2500);
  });
}

/* Au clavier, une chemise recouverte par la suivante revient devant quand on y entre. */
document.querySelectorAll('.chemise').forEach((chemise) => {
  chemise.addEventListener('focusin', (e) => {
    const suivante = chemise.nextElementSibling?.nextElementSibling;
    if (suivante && suivante.getBoundingClientRect().top < e.target.getBoundingClientRect().bottom) {
      chemise.previousElementSibling.scrollIntoView();
    }
  });
});
