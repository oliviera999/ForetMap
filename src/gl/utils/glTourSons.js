/**
 * Les sons du tour : de quel évènement ou de quel champ naît chaque son (chantier G&L
 * « décisions », lot ecrans-11, étape 5). Pur, testable ; le crochet `useGlTourSons` les joue.
 * Doc : `docs/GL_TABLE_DE_JEU.md`, § 14.
 *
 * | Son              | Né de                                                  | Projection | Tablette    |
 * | ---------------- | ------------------------------------------------------ | ---------- | ----------- |
 * | Le tour s'ouvre  | évènement `tour_ouvert`                                 | oui        | non         |
 * | Dés révélés      | évènement `dice_roll` ; à la pose des cubes quand ils se montrent (`useGlSonDesDes`) | oui | la sienne |
 * | Bonne réponse    | évènement `qcm_answer`, `payload.correct === true`      | oui        | la sienne   |
 * | « Pas encore »   | évènement `pas_encore`                                  | au tableau | la sienne   |
 * | Coup de main     | évènement `coup_de_main` (l'un des deux sons du dessus) | oui        | les deux équipes |
 * | Fouille          | évènement `fouille`                                     | oui        | la sienne   |
 * | L'oiseau se pose | évènements `chasse_sonde`, `page_reparee`               | oui        | la sienne   |
 * | Page trouvée     | évènement `page_trouvee` (rang : `payload.rang`)        | oui        | la sienne   |
 * | Page tenue       | évènement `page_tenue`                                  | oui        | les deux équipes |
 * | Carnet complet   | évènement `carnet_complet`                              | oui        | non         |
 * | Un sort part     | évènement `spell_cast` (`payload.spellCode` : son objet) | oui        | la sienne   |
 * | Défi relevé      | évènements `defi_case_releve`, `defi_trame_reussi`      | oui        | la sienne   |
 * | Le voile avance  | évènement `voile_avance` : **aucun son**, la musique pâlit | oui     | non         |
 * | Palier de Lumière| évènement `lumiere_palier`                              | oui        | non         |
 * | Chapardeur       | évènement `chapardeur` (l'équipe : `teamId` ou membre)  | oui        | la sienne   |
 * | Camp             | `arrivee_camp` de la première équipe (`premiere`)       | oui        | non         |
 *
 * « Au tableau » : quand le tour se joue en surface « Tableau » ; sinon la projection ne montre pas
 * les réponses, et ne les dit pas non plus au son.
 *
 * **Un son, un écran** : la projection sonne pour toute la caravane ; une tablette, pour sa propre
 * équipe seulement (« les deux équipes » : un geste joué à deux sonne chez l'une et chez l'autre).
 * Sans cela, le même son partait de chaque tablette, avec un léger décalage. Le compte d'un élève
 * et la console du prof ne jouent rien (aucune surface) ; le sablier a son propre chemin
 * (`sonnerLeSablier`).
 */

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
 * @param {boolean} [p.verdictAuTableau] la projection montre les réponses (surface « Tableau ») ;
 *   sinon elle ne dit pas non plus « Pas encore » au son
 * @param {boolean} [p.desMontres] cet écran montre les cubes : leur son part quand ils se posent
 *   (`useGlSonDesDes`), pas à l'évènement
 */
export function sonsDuTour({
  avant,
  apres,
  surface,
  teamId = null,
  teams = [],
  roster = [],
  plateau = null,
  verdictAuTableau = true,
  desMontres = false,
}) {
  if (!avant || !apres || (surface !== 'projection' && surface !== 'tablette')) return [];
  const projection = surface === 'projection';
  const miens = (...equipes) =>
    projection || equipes.some((equipe) => equipe != null && Number(equipe) === Number(teamId));
  // En surface « Tablettes », la réponse à revoir d'une équipe reste entre elle et sa tablette.
  const ditPasEncore = !projection || verdictAuTableau;
  const peupleDe = (equipe) =>
    (teams || []).find((t) => Number(t?.id) === Number(equipe))?.type || null;
  const membreDe = (playerId) =>
    (roster || []).find((m) => Number(m?.playerId) === Number(playerId))?.teamId ?? null;

  const nouveaux = apres.events
    .filter((e) => idDe(e) > avant.dernierId)
    .sort((a, b) => idDe(a) - idDe(b));
  const trouveesDuLot = nouveaux.filter((e) => typeDe(e) === 'page_trouvee').length;
  // Repli d'un évènement sans rang (partie commencée avant) : les pages du carnet, qui se relit à
  // part et peut dater d'avant la page.
  let rangPage = Math.max(0, apres.pagesTrouvees - trouveesDuLot);

  const sons = [];
  // Des cubes à l'écran : leur son viendra d'eux, ce qui suit le jet attend qu'ils soient posés.
  const desAVoir = (e) => ({
    kind: 'des-montres',
    options: { roulent: e.payload?.mode === 'serveur' || e.payload?.serverRoll === true },
  });
  if (!avant.auCamp && apres.auCamp) {
    const jet = desMontres && nouveaux.find((e) => typeDe(e) === 'dice_roll' && miens(equipeDe(e)));
    if (jet) sons.push(desAVoir(jet));
    if (projection)
      sons.push({ kind: 'camp', options: { plateau, trouvees: apres.pagesTrouvees } });
    return sons;
  }
  for (const e of nouveaux) {
    const equipe = equipeDe(e);
    switch (typeDe(e)) {
      case 'tour_ouvert':
        if (projection) sons.push({ kind: 'tour-ouvert', options: { plateau } });
        break;
      case 'dice_roll':
        if (miens(equipe)) {
          sons.push(
            desMontres ? desAVoir(e) : { kind: 'des', options: { people: peupleDe(equipe) } },
          );
        }
        break;
      case 'qcm_answer':
        if (e.payload?.correct === true && miens(equipe)) {
          sons.push({ kind: 'bonne-reponse', options: {} });
        }
        break;
      case 'coup_de_main':
        if (miens(equipe, e.payload?.aideId) && (e.payload?.correct === true || ditPasEncore)) {
          sons.push({
            kind: e.payload?.correct === true ? 'bonne-reponse' : 'pas-encore',
            options: {},
          });
        }
        break;
      case 'pas_encore':
        if (miens(equipe) && ditPasEncore) sons.push({ kind: 'pas-encore', options: {} });
        break;
      case 'fouille':
        // Des mains dans la terre, là où l'équipe cherche.
        if (miens(equipe)) sons.push({ kind: 'fouille', options: {} });
        break;
      case 'chasse_sonde':
      case 'page_reparee':
        // L'oiseau se pose là où l'équipe vient de chercher ; un sort qui nomme ne le déplace pas.
        if (miens(equipe) && e.payload?.via !== 'nommer')
          sons.push({ kind: 'oiseau-pose', options: {} });
        break;
      case 'page_trouvee': {
        const rang = Number(e.payload?.rang);
        const index = rang >= 1 ? rang - 1 : rangPage;
        rangPage += 1;
        if (miens(equipe)) sons.push({ kind: 'page-trouvee', options: { plateau, index } });
        break;
      }
      case 'page_tenue':
        if (miens(equipe, e.payload?.tenanteTeamId, e.payload?.decouvreuseTeamId)) {
          sons.push({ kind: 'page-tenue', options: {} });
        }
        break;
      case 'carnet_complet':
        if (projection) sons.push({ kind: 'carnet-complet', options: { plateau } });
        break;
      case 'spell_cast':
        if (miens(equipe)) {
          // Chaque sort a son objet (`GL_SONS_DES_SORTS`).
          sons.push({ kind: 'sort-lance', options: { sort: e.payload?.spellCode ?? null } });
        }
        break;
      case 'defi_case_releve':
      case 'defi_trame_reussi':
        if (miens(equipe)) sons.push({ kind: 'defi-releve', options: {} });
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
  // Le voile et les dés montrés passent toujours (ce ne sont pas des sons) ; les sons, quatre au plus.
  const palir = sons.filter((s) => s.kind === 'palir');
  let reste = TOUR_SONS_MAX_PAR_LECTURE;
  const joues = sons.filter((s) => {
    if (s.kind === 'palir') return false;
    if (s.kind === 'des-montres') return true;
    reste -= 1;
    return reste >= 0;
  });
  return [...palir, ...joues];
}
