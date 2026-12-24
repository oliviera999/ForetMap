/**
 * Les sons du tour : de quel évènement ou de quel champ naît chaque son (chantier G&L
 * « décisions », lot ecrans-11, étape 5). Pur, testable ; le crochet `useGlTourSons` les joue.
 * Doc : `docs/GL_TABLE_DE_JEU.md`, § 14.
 *
 * | Son              | Né de                                                  | Projection | Tablette    |
 * | ---------------- | ------------------------------------------------------ | ---------- | ----------- |
 * | Dés révélés      | évènement `dice_roll` (peuple de son équipe)            | oui        | la sienne   |
 * | Bonne réponse    | évènement `qcm_answer`, `payload.correct === true`      | oui        | oui         |
 * | « Pas encore »   | évènement `pas_encore`                                  | oui        | oui         |
 * | L'oiseau se pose | `carnet.kraa.at` change (l'équipe : dernière `fouille`) | oui        | la sienne   |
 * | Page trouvée     | évènement `page_trouvee` (rang : pages du carnet)       | oui        | oui         |
 * | Page tenue       | évènement `page_tenue`                                  | oui        | oui         |
 * | Le voile avance  | évènement `voile_avance` : **aucun son**, la musique pâlit | oui     | non         |
 * | Palier de Lumière| évènement `lumiere_palier`                              | oui        | non         |
 * | Chapardeur       | évènement `chapardeur` (l'équipe : `teamId` ou membre)  | oui        | la sienne   |
 * | Camp             | `arrivee_camp` de la première équipe (`premiere`)       | oui        | non         |
 *
 * « La sienne » : la tablette ne joue ce son que pour un évènement de sa propre équipe. Le compte
 * d'un élève et la console du prof ne jouent rien (aucune surface).
 */

/** Évènements qui posent l'oiseau, pour savoir quelle équipe l'a fait se poser. */
const POSENT_L_OISEAU = new Set(['fouille', 'chasse_sonde', 'page_trouvee', 'page_reparee']);
/** États d'une page déjà trouvée (le rang de la note du motif). */
const PAGE_TROUVEE = new Set(['trouvee', 'tenue', 'reparee']);
/** Pas plus de sons d'un coup : une rafale d'évènements ne fait pas un vacarme. */
export const TOUR_SONS_MAX_PAR_LECTURE = 4;

const idDe = (e) => Number(e?.id) || 0;
const typeDe = (e) => String(e?.eventType ?? e?.event_type ?? '');
const equipeDe = (e) =>
  (e?.teamId ?? e?.team_id ?? null) == null ? null : Number(e.teamId ?? e.team_id);

/**
 * Ce qui, dans l'état lu, fait un son (pur). `null` tant que rien n'est lu : la première lecture
 * ne sonne jamais.
 */
export function instantaneDesSons({ pret = true, events = [], carnet = null, auCamp = false }) {
  if (!pret) return null;
  const liste = Array.isArray(events) ? events : [];
  const pages = Array.isArray(carnet?.pages) ? carnet.pages : [];
  return {
    dernierId: liste.reduce((max, e) => Math.max(max, idDe(e)), 0),
    events: liste,
    // L'oiseau ne se « pose » qu'entre deux lectures du carnet (jamais à son premier chargement).
    carnetLu: !!carnet,
    kraaAt: carnet?.kraa?.at || null,
    pagesTrouvees: pages.filter((p) => PAGE_TROUVEE.has(String(p?.etat || ''))).length,
    auCamp: !!auCamp,
  };
}

/**
 * Les sons nés entre deux lectures (pur), dans l'ordre des évènements. `{ kind, options }` ; le
 * voile qui avance rend `{ kind: 'palir' }` (la musique pâlit : aucun son ajouté).
 *
 * @param {object} p
 * @param {object|null} p.avant `instantaneDesSons` précédent
 * @param {object|null} p.apres `instantaneDesSons` courant
 * @param {'projection'|'tablette'|null} p.surface
 * @param {number|null} [p.teamId] l'équipe de la tablette
 * @param {Array<object>} [p.teams] équipes (peuple d'un jet)
 * @param {Array<object>} [p.roster] membres (`playerId`, `teamId`) : à qui appartient un chapardé
 * @param {number|null} [p.plateau] plateau du chapitre (le motif)
 */
export function sonsDuTour({
  avant,
  apres,
  surface,
  teamId = null,
  teams = [],
  roster = [],
  plateau = null,
}) {
  if (!avant || !apres || (surface !== 'projection' && surface !== 'tablette')) return [];
  const projection = surface === 'projection';
  const miens = (equipe) => projection || (equipe != null && Number(equipe) === Number(teamId));
  const peupleDe = (equipe) =>
    (teams || []).find((t) => Number(t?.id) === Number(equipe))?.type || null;
  const membreDe = (playerId) =>
    (roster || []).find((m) => Number(m?.playerId) === Number(playerId))?.teamId ?? null;

  const nouveaux = apres.events
    .filter((e) => idDe(e) > avant.dernierId)
    .sort((a, b) => idDe(a) - idDe(b));
  const trouveesDuLot = nouveaux.filter((e) => typeDe(e) === 'page_trouvee').length;
  let rangPage = Math.max(0, apres.pagesTrouvees - trouveesDuLot);

  const sons = [];
  if (!avant.auCamp && apres.auCamp) {
    if (projection)
      sons.push({ kind: 'camp', options: { plateau, trouvees: apres.pagesTrouvees } });
    return sons;
  }
  for (const e of nouveaux) {
    const equipe = equipeDe(e);
    switch (typeDe(e)) {
      case 'dice_roll':
        if (miens(equipe)) sons.push({ kind: 'des', options: { people: peupleDe(equipe) } });
        break;
      case 'qcm_answer':
        if (e.payload?.correct === true) sons.push({ kind: 'bonne-reponse', options: {} });
        break;
      case 'coup_de_main':
        sons.push({
          kind: e.payload?.correct === true ? 'bonne-reponse' : 'pas-encore',
          options: {},
        });
        break;
      case 'pas_encore':
        sons.push({ kind: 'pas-encore', options: {} });
        break;
      case 'page_trouvee':
        sons.push({ kind: 'page-trouvee', options: { plateau, index: rangPage } });
        rangPage += 1;
        break;
      case 'page_tenue':
        sons.push({ kind: 'page-tenue', options: {} });
        break;
      case 'voile_avance':
        if (projection) sons.push({ kind: 'palir', options: {} });
        break;
      case 'arrivee_camp':
        // La caravane arrive au camp : la première équipe (la projection se ferme à la fin de
        // la partie, le camp ne s'entend qu'à l'arrivée).
        if (projection && e.payload?.premiere === true) {
          sons.push({ kind: 'camp', options: { plateau, trouvees: apres.pagesTrouvees } });
        }
        break;
      case 'lumiere_palier':
        if (projection) sons.push({ kind: 'lumiere-palier', options: { plateau } });
        break;
      case 'chapardeur': {
        const chaparde = equipe ?? membreDe(e.payload?.playerId);
        if (miens(chaparde)) sons.push({ kind: 'chapardeur', options: {} });
        break;
      }
      default:
        break;
    }
  }
  if (avant.carnetLu && apres.kraaAt && apres.kraaAt !== avant.kraaAt) {
    const pose = [...nouveaux].reverse().find((e) => POSENT_L_OISEAU.has(typeDe(e)));
    if (miens(pose ? equipeDe(pose) : null)) sons.push({ kind: 'oiseau-pose', options: {} });
  }
  // Le voile passe toujours (ce n'est pas un son) ; les sons, quatre au plus.
  const palir = sons.filter((s) => s.kind === 'palir');
  const joues = sons.filter((s) => s.kind !== 'palir').slice(0, TOUR_SONS_MAX_PAR_LECTURE);
  return [...palir, ...joues];
}
