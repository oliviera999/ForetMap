/** Le clic suit le doigt levé de près ; au-delà, c'est un autre geste. */
const CLIC_ATTENDU_MS = 500;

/**
 * Un toucher a passé une scène : il ne presse pas, du même coup, un bouton qu'elle cachait encore.
 *
 * Au tactile, le navigateur vise le clic au lever du doigt, sur l'écran déjà changé : un toucher
 * pour « montrer tout » tombait sur « Fermer ». Le clic ne passe que s'il vise ce que le doigt a
 * vraiment touché : le bouton du prof, déjà visible, marche pendant une scène.
 *
 * @param {Event} e l'évènement qui a passé la scène ; sans effet pour le clavier
 */
export function neTouchePasLaSuite(e) {
  if (e?.type !== 'pointerdown') return;
  const touche = e.target;
  let minuteur = null;
  const retirer = () => {
    clearTimeout(minuteur);
    window.removeEventListener('click', surClic, true);
    window.removeEventListener('pointerup', surLever, true);
    window.removeEventListener('pointercancel', retirer, true);
    window.removeEventListener('pointerdown', surAutreToucher, true);
  };
  function surClic(clic) {
    // `detail` nul : le clavier ou une aide technique, jamais le doigt.
    if (clic.detail === 0) return;
    retirer();
    if (clic.target === touche || clic.target?.contains?.(touche)) return;
    clic.preventDefault();
    clic.stopPropagation();
  }
  function surLever() {
    clearTimeout(minuteur);
    minuteur = setTimeout(retirer, CLIC_ATTENDU_MS);
  }
  function surAutreToucher(autre) {
    if (autre !== e) retirer();
  }
  window.addEventListener('click', surClic, true);
  window.addEventListener('pointerup', surLever, true);
  window.addEventListener('pointercancel', retirer, true);
  window.addEventListener('pointerdown', surAutreToucher, true);
}
