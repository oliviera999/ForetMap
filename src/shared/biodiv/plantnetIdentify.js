/**
 * Identification Pl@ntNet, partie commune à ForetMap et G&L (T23) : organes proposés, emplacements
 * d'images, corps de la requête, nom usuel d'une proposition. Pur, sans transport : la route et ce
 * qu'une proposition écrit dans la fiche appartiennent à chaque produit.
 */

/** Nombre maximal d'images d'une identification (même limite que le serveur). */
export const PLANTNET_IDENTIFY_MAX_IMAGES = 5;

export const PLANTNET_IDENTIFY_ORGAN_OPTIONS = [
  { id: 'auto', label: 'Auto' },
  { id: 'leaf', label: 'Feuille' },
  { id: 'flower', label: 'Fleur' },
  { id: 'fruit', label: 'Fruit' },
  { id: 'bark', label: 'Écorce' },
  { id: 'habit', label: 'Port / habitude' },
  { id: 'branch', label: 'Branche' },
  { id: 'seed', label: 'Graine' },
  { id: 'bud', label: 'Bourgeon' },
  { id: 'scan', label: 'Scan' },
  { id: 'sheet', label: 'Planche' },
  { id: 'other', label: 'Autre' },
  { id: 'drawing', label: 'Dessin' },
  { id: 'anatomy', label: 'Anatomie' },
  { id: 'aerial', label: 'Vue aérienne' },
];

/** Emplacement d'image vide (organe « Auto »). */
export function newPlantnetIdentifySlot() {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
    organ: 'auto',
    imageData: '',
    fileName: '',
  };
}

/**
 * Choisit un nom vernaculaire dans une liste : privilégie ceux « à consonance française »
 * (accents ou articles élidés), sinon le premier. Retourne '' si la liste est vide.
 */
export function pickPlantnetVernacularName(commonNames) {
  const list = Array.isArray(commonNames)
    ? commonNames.map((x) => String(x || '').trim()).filter(Boolean)
    : [];
  if (!list.length) return '';
  const frHint = (s) =>
    /[àâäéèêëïîôùûüçœæ]/i.test(s) || /\b(l'|d'|de la |des |le |la |les |du |au )\b/i.test(` ${s} `);
  const scored = list.map((s) => ({ s, score: frHint(s) ? 2 : 0 }));
  scored.sort((a, b) => b.score - a.score);
  if (scored[0].score > 0) return scored[0].s;
  return list[0];
}

/** Slots d'identification ayant une image (imageData non vide après trim). */
export function filterNonEmptyIdentifySlots(slots) {
  return (Array.isArray(slots) ? slots : []).filter(
    (r) => String(r?.imageData || '').trim().length > 0,
  );
}

/**
 * Construit la liste d'images `{ organ, imageData }` envoyée à la route d'identification du produit
 * à partir des slots : ne garde que ceux avec image, `organ` par défaut `'auto'`.
 */
export function buildPlantnetIdentifyImages(slots) {
  return filterNonEmptyIdentifySlots(slots).map((r) => ({
    organ: r.organ || 'auto',
    imageData: r.imageData,
  }));
}
