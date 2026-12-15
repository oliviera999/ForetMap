/**
 * Un message de refus de la console reste lisible ce temps-là (ms), puis s'efface ; le geste
 * réussi suivant l'efface aussi (recette du 15/12, `DEC-128` : « Dés déjà lancés pour ce tour »
 * restait collé tout le tour). Même durée qu'au tableau (`MESSAGE_COMMANDE_MS`).
 */
export const MESSAGE_REFUS_MS = 12_000;
