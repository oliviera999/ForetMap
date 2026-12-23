/**
 * Le récit en planches se joue à la projection à l'ouverture d'un tour et au camp (chantier G&L
 * « pages », lot recit-1), avant « Tour {n} » et les rôles du jour. Les specs qui regardent autre
 * chose le passent, comme le prof le ferait : « Passer » (ou « Suite », sous la phrase gardée).
 * Le récit lui-même est couvert par `gl-recit-planches.spec.js`.
 */
async function passerLeRecit(page) {
  await page.addLocatorHandler(page.getByTestId('gl-recit-passer'), (bouton) => bouton.click());
  await page.addLocatorHandler(page.getByTestId('gl-phrase-gardee'), (carte) => carte.click());
}

module.exports = { passerLeRecit };
