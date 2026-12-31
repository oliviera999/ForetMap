/**
 * Morceaux du jeu connecté chargés à la demande (chantier G&L « projection », lot allege-2,
 * `DEC-155` : « Alléger la tablette »).
 *
 * Après le lien de classe, la tablette d'équipe charge le shell connecté (`GLAppShell`) et sa
 * fermeture statique avant d'afficher le plateau. Ce qui ne sert pas à ce premier écran (le
 * plateau, la carte du moment, la bulle d'Olu, le bandeau) en sort : les panneaux qui s'ouvrent
 * par-dessus la table (question de case, fiche, mot du glossaire, page, assistant de sort…),
 * les onglets d'un compte (Nature, Carnet, Caravane…) et la projection. Avec eux partent le
 * rendu Markdown (`marked`, DOMPurify), le réseau trophique, les paramètres d'effets des sorts
 * et l'éditeur du plateau.
 *
 * Ce fichier ne fait **que** des `import()` : un import statique ici ramènerait le module dans
 * la fermeture du shell (garde-fou `tests/gl-shell-lazy.test.js`, plafond « shell connecté G&L »
 * de `scripts/check-bundle-budget.js`).
 *
 * Un morceau se rend sans détour par `Suspense` une fois chargé (`morceauADemande`) ; ceux de la
 * tablette se préchargent au repos après le premier écran (`MORCEAUX_DE_LA_TABLETTE`).
 */
import { morceauADemande } from '../utils/lazyAvecReprise.jsx';

const nomme = (charger, nom) => morceauADemande(() => charger().then((m) => ({ default: m[nom] })));

// Panneaux qui s'ouvrent par-dessus la table.
export const GLQcmPopoverADemande = nomme(() => import('./GLQcmPopover.jsx'), 'GLQcmPopover');
// L'effet d'une case : la console du prof et le jeu classique, jamais la tablette de « Tenir ».
export const GLMarkerEffectPopoverADemande = nomme(
  () => import('./GLMarkerEffectPopover.jsx'),
  'GLMarkerEffectPopover',
);
export const GLZoneContentPopoverADemande = nomme(
  () => import('./GLZoneContentPopover.jsx'),
  'GLZoneContentPopover',
);
export const GLPageFeuilleADemande = nomme(() => import('./GLPageFeuille.jsx'), 'GLPageFeuille');
// Les listes de pages (chantier « pages », lot carnets-1) : le tiroir de la tablette et l'onglet.
export const GLCarnetClasseViewADemande = nomme(
  () => import('./tenir/GLCarnetClasseView.jsx'),
  'GLCarnetClasseView',
);
// Le tiroir « L'équipe », ses présences, son Bestiaire et ses badges : rien tant qu'il est fermé.
export const GLTenirTiroirADemande = nomme(
  () => import('./tenir/GLTenirTiroir.jsx'),
  'GLTenirTiroir',
);
export const GLFeuilletPopoverADemande = nomme(
  () => import('./GLFeuilletPopover.jsx'),
  'GLFeuilletPopover',
);
export const GLSpeciesDetailModalADemande = nomme(
  () => import('./GLSpeciesDetailModal.jsx'),
  'GLSpeciesDetailModal',
);
export const GLGlossaryPopoverADemande = nomme(
  () => import('./GLGlossaryPopover.jsx'),
  'GLGlossaryPopover',
);
export const GLLoreGlossaryPopoverADemande = nomme(
  () => import('./GLLoreGlossaryPopover.jsx'),
  'GLLoreGlossaryPopover',
);
export const GLPageTexteADemande = nomme(() => import('./GLPageTexte.jsx'), 'GLPageTexte');
export const GLSpellCastWizardADemande = nomme(
  () => import('./GLSpellCastWizard.jsx'),
  'GLSpellCastWizard',
);
export const GLSpellPopoverADemande = nomme(() => import('./GLSpellPopover.jsx'), 'GLSpellPopover');
export const GLSpellCastResultPopoverADemande = nomme(
  () => import('./GLSpellCastResultPopover.jsx'),
  'GLSpellCastResultPopover',
);
export const GLProfileModalADemande = nomme(() => import('./GLProfileModal.jsx'), 'GLProfileModal');
export const GLIntroOverlayADemande = nomme(() => import('./GLIntroOverlay.jsx'), 'GLIntroOverlay');
// Le décor du plateau : le moteur des petits gestes et l'oiseau témoin arrivent juste après la carte.
// Rien d'utile au jeu n'en dépend : un échec de chargement ne montre rien.
const SansRien = () => null;
const decor = (charger, nom) =>
  morceauADemande(() => charger().then((m) => ({ default: m[nom] })), undefined, SansRien);
export const GLVieDesMascottesADemande = decor(
  () => import('./GLVieDesMascottes.jsx'),
  'GLVieDesMascottes',
);
export const GLKraaWitnessADemande = decor(
  () => import('./tenir/GLKraaWitness.jsx'),
  'GLKraaWitness',
);
// Ce qui s'envole d'une fouille : la page qui rejoint le carnet, le rouleau qui rejoint la question.
export const GLPageArracheeADemande = decor(
  () => import('./tenir/GLPageArrachee.jsx'),
  'GLPageArrachee',
);
export const GLRouleauTrouveADemande = decor(
  () => import('./tenir/GLRouleauTrouve.jsx'),
  'GLRouleauTrouve',
);
// Le lanceur de dés virtuels du plateau (jamais sur l'écran d'équipe) : à son ouverture.
export const GLVirtualDicePopoverADemande = nomme(
  () => import('./GLVirtualDicePopover.jsx'),
  'GLVirtualDicePopover',
);
// L'éditeur du plateau (prof, mode édition) : trois pièces du même module, un seul chargement.
const chargerEditeurDuPlateau = () => import('./GLPlateauMapEditor.jsx');
export const GLPlateauMapEditorProviderADemande = nomme(
  chargerEditeurDuPlateau,
  'GLPlateauMapEditorProvider',
);
export const GLPlateauMapEditorMapLayerADemande = nomme(
  chargerEditeurDuPlateau,
  'GLPlateauMapEditorMapLayer',
);
export const GLPlateauMapEditorPanelADemande = nomme(
  chargerEditeurDuPlateau,
  'GLPlateauMapEditorPanel',
);

// Le récit en planches (lot recit-1) : trois pièces du même module, à la projection et au Carnet.
const chargerRecitPlanches = () => import('./tenir/GLRecitPlanches.jsx');
export const GLRecitPlanchesADemande = nomme(chargerRecitPlanches, 'GLRecitPlanches');
export const GLPhraseGardeeADemande = nomme(chargerRecitPlanches, 'GLPhraseGardee');
export const GLRecitListeADemande = nomme(chargerRecitPlanches, 'GLRecitListe');

// Onglets d'un compte et écrans d'un autre appareil.
export const GLNatureViewADemande = nomme(() => import('./GLNatureView.jsx'), 'GLNatureView');
export const GLCarnetViewADemande = nomme(() => import('./GLCarnetView.jsx'), 'GLCarnetView');
export const GLCaravaneViewADemande = nomme(() => import('./GLCaravaneView.jsx'), 'GLCaravaneView');
// « Comprendre le jeu » : le panneau du bouton d'aide et ses pages (onglet d'une découverte).
const chargerComprendre = () => import('./GLComprendrePanel.jsx');
export const GLComprendrePanelADemande = nomme(chargerComprendre, 'GLComprendrePanel');
export const GLComprendrePagesADemande = nomme(chargerComprendre, 'GLComprendrePages');
export const GLSpellsViewADemande = nomme(() => import('./GLSpellsView.jsx'), 'GLSpellsView');
export const GLStatsViewADemande = nomme(() => import('./GLStatsView.jsx'), 'GLStatsView');
export const GLGuestDemoBoardADemande = nomme(
  () => import('./GLGuestDemoBoard.jsx'),
  'GLGuestDemoBoard',
);
export const GLProjectionViewADemande = nomme(
  () => import('./tenir/GLProjectionView.jsx'),
  'GLProjectionView',
);

// L'invitation à installer le jeu : facultative, un échec de chargement ne montre rien.
export const GLInstallInviteADemande = morceauADemande(() =>
  import('./GLInstallInvite.jsx').then(
    (m) => ({ default: m.GLInstallInvite }),
    () => ({ default: () => null }),
  ),
);

/**
 * Ce que la tablette d'équipe peut ouvrir d'elle-même pendant le tour : préchargé au repos, une
 * fois le plateau affiché, pour que rien n'attende quand une question ou une fouille s'ouvre.
 */
export const MORCEAUX_DE_LA_TABLETTE = Object.freeze([
  GLQcmPopoverADemande,
  GLZoneContentPopoverADemande,
  GLPageFeuilleADemande,
  GLTenirTiroirADemande,
  GLCarnetClasseViewADemande,
  GLFeuilletPopoverADemande,
  GLSpeciesDetailModalADemande,
  GLGlossaryPopoverADemande,
  GLPageTexteADemande,
  GLSpellCastWizardADemande,
]);

/** Les panneaux d'un compte d'élève (même plateau, mêmes panneaux, plus les siens). */
export const MORCEAUX_DU_COMPTE = Object.freeze([
  ...MORCEAUX_DE_LA_TABLETTE,
  GLMarkerEffectPopoverADemande,
  GLLoreGlossaryPopoverADemande,
  GLSpellPopoverADemande,
  GLSpellCastResultPopoverADemande,
  GLProfileModalADemande,
  GLStatsViewADemande,
  GLComprendrePanelADemande,
]);
