/**
 * « Voir » depuis le carnet : ouvre la fiche visée (`importTargetNav`, `fmJournalMeta.js`).
 * Une zone s'ouvre sur sa carte et une clé dans son onglet, sur l'élément lui-même ; les autres
 * types mènent à leur onglet. Une observation n'arrive pas ici : sa fiche s'ouvre dans le carnet.
 *
 * @param {{ tab?: string|null, focusType?: string, focusRef?: string, mapId?: string|null }|null} nav
 * @param {object} shell
 * @param {(tab: string) => void} shell.navigateTab
 * @param {(target: object) => boolean} shell.openTarget `useAppTargetNavigation`
 * @param {(idOrSlug: string) => void} shell.openIdKey `useAppPedago`
 */
export function openJournalItem(nav, { navigateTab, openTarget, openIdKey }) {
  if (nav?.focusType === 'zone') {
    openTarget({ type: 'place', kind: 'zone', id: nav.focusRef, mapId: nav.mapId });
  } else if (nav?.focusType === 'id_key') {
    openIdKey(nav.focusRef);
  } else if (nav?.tab) {
    navigateTab(nav.tab);
  }
}
