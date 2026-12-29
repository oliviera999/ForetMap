/**
 * Contenu du mode visite/découverte ForetMap.
 *
 * À la première ouverture d'un onglet, ses éléments sont présentés « petit à petit »
 * via une séquence d'étapes (coach marks). Chaque parcours peut être relancé à tout
 * moment depuis le bouton d'aide « ? » de la page (cf. `HelpPanel`).
 *
 * Les clés correspondent aux identifiants d'onglet (`tab`) ET aux `sectionId` des
 * panneaux d'aide, afin que l'auto-démarrage par onglet et la relance manuelle
 * partagent la même définition.
 *
 * Structure d'une étape :
 *   - `key`      : identifiant stable de l'étape **dans son parcours**. Sert de clé de
 *     surcharge éditoriale (voir plus bas) : le renommer perd les textes déjà saisis.
 *   - `target`   : sélecteur CSS de l'élément à mettre en lumière (`null` => carte centrée).
 *   - `title`    : titre court de l'étape.
 *   - `body`     : texte affiché (élève par défaut).
 *   - `bodyTeacher` (optionnel) : texte alternatif pour le mode prof (n3boss).
 *   - `placement` (optionnel) : 'top' | 'bottom' | 'left' | 'right' | 'center' | 'auto'.
 *   - `role`     (optionnel) : 'teacher' | 'student' pour limiter l'étape à un rôle.
 *   - `expression` (optionnel) : expression du narrateur (`src/utils/mascotExpressions.js`,
 *     cf. `docs/MASCOT_NARRATEUR_OLU.md` §4.3). Absente ou inconnue => `neutre`.
 *
 * Une étape dont la cible est absente du DOM au démarrage est ignorée : le parcours
 * ne montre que ce qui figure réellement à l'écran.
 *
 * **Surcharge éditoriale.** La structure (cibles, placements, rôles) reste du code ;
 * seuls les trois champs de texte sont éditables depuis l'application, par clé plate
 * `<parcours>.<étape>.<champ>` (`content.tour.registry`, cf. `lib/tourContent.js`).
 * `applyTourOverrides()` applique ces textes à la volée, sans jamais toucher la
 * structure : une surcharge ne peut donc pas faire disparaître une étape.
 */

import {
  SHARED_TOUR_KEY,
  TOUR_EDITABLE_FIELDS,
  applyTourOverridesFrom,
  createTourRegistryApi,
  resolveDiscoveryBodyFrom,
  resolveDiscoveryExpressionFrom,
  tourOverrideKeyFrom,
} from '../shared/tour/tourRegistryCore.js';

// Sélecteurs génériques stables, présents quel que soit l'onglet.
const ACTIVE_NAV = '.nav-btn.active, .top-tab.active';
const HELP_BTN = '.fm-help-btn';

/**
 * Étape « relance » commune : rappelle où relancer la visite.
 *
 * ⚠️ Objet **partagé par référence** par les 13 parcours : son texte doit fonctionner
 * partout, quel que soit l'onglet. Ne pas le dupliquer pour l'adapter à un parcours.
 */
const RELAUNCH_STEP = {
  key: 'relaunch',
  target: HELP_BTN,
  title: 'Rejouer la visite',
  body: 'Si tu me perds en route, ce « ? » me rappelle. Autant de fois que tu veux — je ne compte pas.',
  bodyTeacher:
    'Ce « ? » rouvre l’aide de la page et relance la visite guidée. Pratique en début de séance, quand la moitié de la classe découvre l’écran.',
  placement: 'auto',
  expression: 'complice',
};

/**
 * **Accueil — première connexion.** OLU se présente, dit ce qu'est ForetMap, puis
 * s'efface.
 *
 * Aucune étape ne vise d'élément : les bulles s'affichent au centre (le moteur conserve
 * les étapes sans `target`). C'est voulu — à la première seconde, désigner un bouton
 * qu'on n'a pas encore appris à lire ne veut rien dire.
 *
 * Trois bulles, pas davantage : le reste, ce sont les parcours d'onglet qui le montrent.
 * Rangé sous une clé qui n'est celle d'aucun onglet, il ne se déclenche jamais par la
 * navigation.
 */
export const WELCOME_TOUR_KEY = 'welcome';

const WELCOME_TOUR = {
  title: 'Accueil · Première connexion',
  steps: [
    {
      key: 'hello',
      title: 'Salut, moi c’est OLU',
      body: 'Renard, explorateur, et accessoirement guide. J’ai arpenté cette forêt en long et en large — et il me reste des coins entiers à voir.',
      bodyTeacher:
        'Salut. Je suis OLU : j’accompagne les n3beurs dans l’application, et je vous signale au passage ce qui se règle où.',
      target: null,
      placement: 'center',
      expression: 'content',
    },
    {
      key: 'what',
      title: 'Ce qu’on fait ici',
      body: 'Une forêt comestible, ça se cartographie, ça s’entretient et ça se raconte. Tout ce que tu notes ici sert à quelqu’un d’autre, plus tard.',
      bodyTeacher:
        'Cartographier les zones, suivre les plantes, distribuer les tâches et voir où en est la classe. Chaque onglet a sa visite.',
      target: null,
      placement: 'center',
      expression: 'parle',
    },
    {
      key: 'where',
      title: 'Si tu me cherches',
      body: 'Le « ? » de chaque page me rappelle, et je te fais le tour de l’onglet où tu es. Rien à retenir maintenant.',
      bodyTeacher:
        'Le « ? » de chaque page rouvre l’aide et relance la visite de l’onglet affiché.',
      target: null,
      placement: 'center',
      expression: 'complice',
    },
  ],
};

const DISCOVERY_TOURS = {
  [WELCOME_TOUR_KEY]: WELCOME_TOUR,
  map: {
    title: 'Découverte · Carte',
    steps: [
      {
        key: 'intro',
        target: ACTIVE_NAV,
        title: 'La carte de la forêt',
        body: 'Voilà la carte. Je l’ai arpentée dans tous les sens et je m’y perds encore une fois sur deux — mais avec beaucoup d’assurance.',
        bodyTeacher:
          'Voilà la carte. Les zones et les repères que tu poses ici, c’est le terrain de jeu des n3beurs — et le mien, accessoirement.',
        placement: 'auto',
        expression: 'parle',
      },
      {
        key: 'switch',
        target: '.map-switch-inline, .map-switch-select',
        title: 'Changer de carte',
        body: 'Il y a plusieurs cartes. Ce sélecteur choisit laquelle on explore aujourd’hui : je suis partant pour n’importe laquelle.',
        placement: 'auto',
        expression: 'montre',
      },
      {
        key: 'toolbar',
        target: '.map-view-toolbar',
        title: 'La barre d’outils',
        body: 'Zoom, étiquettes, gestes : je règle ma vue ici avant de partir. J’ai découvert un framboisier entier en zoomant, un jour où je cherchais tout autre chose.',
        bodyTeacher:
          'Les modes Zone et Repère servent à construire le terrain. Le verrou, lui, évite de déplacer un repère en voulant juste zoomer — ça n’arrive qu’aux autres, évidemment.',
        placement: 'bottom',
        expression: 'montre',
      },
      {
        key: 'sheet',
        target: null,
        title: 'Ouvre une fiche',
        body: 'Clique une zone ou un repère : sa fiche dit quoi observer, et quoi y faire. Ce que tu notes aujourd’hui, quelqu’un le lira quand tu auras quitté ce lycée. Ça me retourne à chaque fois — alors prends deux minutes de plus.',
        placement: 'center',
        expression: 'grave',
      },
      RELAUNCH_STEP,
    ],
  },
  tasks: {
    title: 'Découverte · Tâches',
    steps: [
      {
        key: 'intro',
        target: ACTIVE_NAV,
        title: 'Les tâches',
        body: 'Ici, tout ce qu’il y a à faire dehors. Je lis cette liste chaque matin : c’est comme ça que je choisis où je vais.',
        bodyTeacher:
          'Tout passe par ici : créer, suivre, valider. Je surveille qui s’est inscrit et quand — discrètement, promis.',
        placement: 'auto',
        expression: 'parle',
      },
      {
        key: 'filters',
        target: '.section-title',
        title: 'Filtrer et trier',
        body: 'Filtre par carte ou par groupe. Une liste entière, ça décourage ; une liste qui te concerne, ça se lit en dix secondes chrono.',
        bodyTeacher:
          'Carte, groupe, statut. Attaque par les retours en attente : il y a quelqu’un derrière, qui rafraîchit sa page depuis hier.',
        placement: 'bottom',
        expression: 'montre',
      },
      {
        key: 'take',
        target: null,
        title: 'Prendre une tâche',
        body: 'Lis la consigne, inscris-toi seulement si tu peux vraiment y aller, puis envoie un retour avec une photo. Une tâche prise et jamais faite, c’est un arbre qui attend son eau pendant que tout le monde croit la question réglée. Aucune honte à ne pas s’inscrire — la honte, c’est pour l’arbre.',
        bodyTeacher:
          'Duplique les missions répétitives plutôt que de tout retaper. Et valide vite : un retour validé trois semaines après, ça fait moins d’effet qu’on croit.',
        placement: 'center',
        expression: 'grave',
      },
      RELAUNCH_STEP,
    ],
  },
  plants: {
    title: 'Découverte · Biodiversité',
    steps: [
      {
        key: 'intro',
        target: ACTIVE_NAV,
        title: 'La base biodiversité',
        body: 'Toutes les espèces du site : plantes, animaux, champignons. J’en ai croisé un paquet, et il en reste que personne n’a notées — dont un champignon qui me fixe depuis deux semaines.',
        bodyTeacher:
          'C’est toi qui remplis la base : créer, corriger, compléter. Moi je m’en sers dehors, et je repère très vite les fiches qui manquent.',
        placement: 'auto',
        expression: 'parle',
      },
      {
        key: 'search',
        target: '.section-title',
        title: 'Chercher une espèce',
        body: 'Cherche par nom ou par groupe, puis ouvre la fiche. Un noyer met quarante ans à donner sa pleine récolte : celui que tu notes aujourd’hui nourrira quelqu’un que tu ne rencontreras jamais. Ça me fait quelque chose à chaque fois — alors soigne ta fiche, l’inconnu compte sur toi.',
        bodyTeacher:
          'Recherche par nom ou par groupe. Pour une fiche neuve, la pré-saisie et Pl@ntNet font le gros du travail — je vérifie quand même sur place : eux confondent l’ortie, moi je la sens passer.',
        placement: 'bottom',
        expression: 'grave',
      },
      RELAUNCH_STEP,
    ],
  },
  visit: {
    title: 'Découverte · Visite',
    steps: [
      {
        key: 'intro',
        target: ACTIVE_NAV,
        title: 'Le mode visite',
        body: 'Le mode visite, c’est la promenade guidée : une mascotte t’accompagne de lieu en lieu. Je connais le chemin par cœur et je le refais quand même — c’est dire s’il est bien.',
        bodyTeacher:
          'C’est le parcours que verront les visiteurs. Choisis les repères et les tutoriels vraiment utiles : au-delà, la promenade se transforme en randonnée.',
        placement: 'auto',
        expression: 'parle',
      },
      {
        key: 'progress',
        target: null,
        title: 'Avance dans la visite',
        body: 'Clique les zones et les repères, coche ce que tu as vu — je tiens le compte. Un jardin ne se visite jamais deux fois à l’identique : ce que tu regardes aujourd’hui aura changé au printemps.',
        bodyTeacher:
          '« Aperçu comme élève » montre exactement ce que verra un n3beur. À regarder avant la sortie : sur le terrain, il est un peu tard pour corriger une faute de frappe.',
        placement: 'center',
        expression: 'cherche',
      },
      RELAUNCH_STEP,
    ],
  },
  stats: {
    title: 'Découverte · Statistiques',
    steps: [
      {
        key: 'intro',
        target: ACTIVE_NAV,
        title: 'Tes statistiques',
        body: 'Le relevé de ce que tu as fait, semaine après semaine. Des chiffres, pas un jugement — et personne n’a jamais trouvé sa propre courbe ennuyeuse !',
        bodyTeacher:
          'L’avancement des n3beurs et la comparaison des groupes. Un chiffre bas dit rarement pourquoi il est bas : va voir la personne, c’est plus fiable qu’un graphique.',
        bodyClassTeacher:
          'Les statistiques de tes élèves : ce qu’ils ont lu, observé et noté dans leurs carnets, filtrable par classe. Un chiffre bas dit rarement pourquoi il est bas : va voir la personne.',
        placement: 'auto',
        expression: 'content',
      },
      RELAUNCH_STEP,
    ],
  },
  quiz: {
    title: 'Découverte · Quiz',
    steps: [
      {
        key: 'intro',
        target: ACTIVE_NAV,
        title: 'Les quiz',
        body: 'Des questions sur la forêt comestible. Se tromper ici ne coûte rien — c’est le seul endroit du site où l’erreur n’a strictement aucune conséquence, profites-en.',
        bodyTeacher:
          'Les quiz servent à réviser, et leurs réponses montrent où ça coince. Une question ratée par toute la classe en dit plus long sur la question que sur la classe.',
        placement: 'auto',
        expression: 'parle',
      },
      RELAUNCH_STEP,
    ],
  },
  glossary: {
    title: 'Découverte · Glossaire',
    steps: [
      {
        key: 'intro',
        target: ACTIVE_NAV,
        title: 'Le glossaire',
        body: 'Les mots de la permaculture et de l’écologie, expliqués sans détour. Certains sonnent très savants et désignent des choses toutes simples — « mycorhize », par exemple.',
        placement: 'auto',
        expression: 'parle',
      },
      RELAUNCH_STEP,
    ],
  },
  foodweb: {
    title: 'Découverte · Réseau trophique',
    steps: [
      {
        key: 'intro',
        target: ACTIVE_NAV,
        title: 'Le réseau trophique',
        body: 'Qui mange qui : chaque trait est un lien réel entre deux espèces d’ici. La première fois que j’ai vu la toile entière, je suis resté un bon moment devant — retire un fil et tout le reste bouge. Regarde qui tient à quoi avant de décider ce qui est utile.',
        placement: 'auto',
        expression: 'grave',
      },
      RELAUNCH_STEP,
    ],
  },
  notebook: {
    title: 'Découverte · Carnet',
    steps: [
      {
        key: 'intro',
        target: ACTIVE_NAV,
        title: 'Ton carnet d’observations',
        body: 'Note et photographie ce que tu vois, même ce qui te paraît banal. Le banal d’aujourd’hui, c’est la donnée de dans dix ans, et personne ne sait à l’avance ce qui comptera. J’ai rempli trois carnets comme ça — dont un que j’ai fait tomber dans la mare.',
        placement: 'auto',
        expression: 'grave',
      },
      RELAUNCH_STEP,
    ],
  },
  fresque: {
    title: 'Découverte · Fresque',
    steps: [
      {
        key: 'intro',
        target: ACTIVE_NAV,
        title: 'Les fresques',
        body: 'Ici, on relie des cartes : La Fresque du Climat va de la cause à l’effet, jusqu’à la banquise, l’océan et nous. « Qui mange qui au jardin ? » suit la nourriture, de la plante jusqu’au rapace.',
        bodyTeacher:
          'Ici, tes n3beurs relient des cartes, seuls ou en équipe, chacun à son rythme. Deux jeux les attendent : La Fresque du Climat, et le réseau alimentaire du jardin. Si ton rôle suit les élèves, « Suivi des élèves » montre leurs plateaux en lecture seule.',
        placement: 'auto',
        expression: 'grave',
      },
      {
        key: 'ouvrir',
        target: '[data-testid="fm-fresque-picker"]',
        title: 'Ta fresque',
        body: 'Ouvre ta fresque ici. Elle s’enregistre toute seule : tu peux la quitter en plein lot et la retrouver telle quelle.',
        placement: 'auto',
        expression: 'montre',
      },
      {
        key: 'gestes',
        target: null,
        title: 'Poser et lire',
        body: 'Glisse une carte de ta main sur la table, ou touche-la puis touche la table. Touche une carte pour la voir en grand, recto et verso — sur téléphone, c’est là qu’on la lit.',
        placement: 'center',
        expression: 'parle',
      },
      {
        key: 'relier',
        target: null,
        title: 'Tracer les flèches',
        body: 'Pour tracer une flèche, touche « Relier à… » puis la carte où elle arrive : l’effet, ou celui qui mange. Une flèche se retire d’un toucher si tu changes d’avis.',
        placement: 'center',
        expression: 'cherche',
      },
      {
        key: 'indice',
        target: null,
        title: 'Un indice',
        body: 'Coincé ? « Un indice » colle un post-it sur la table, autant de fois que tu veux. J’en ai collé trois sur la même carte — le CO2 est plus têtu qu’il n’en a l’air.',
        placement: 'center',
        expression: 'complice',
      },
      RELAUNCH_STEP,
    ],
  },
  forum: {
    title: 'Découverte · Forum',
    steps: [
      {
        key: 'intro',
        target: ACTIVE_NAV,
        title: 'Le forum',
        body: 'Questions, idées, coups de main. Poser une question qu’on croit bête fait gagner du temps à quatre personnes qui n’osaient pas — j’ai longtemps été les quatre personnes.',
        placement: 'auto',
        expression: 'parle',
      },
      RELAUNCH_STEP,
    ],
  },
  tuto: {
    title: 'Découverte · Tutoriels',
    steps: [
      {
        key: 'intro',
        target: ACTIVE_NAV,
        title: 'Les tutoriels',
        body: 'Des guides pratiques, en vidéo ou en fiche, pour les gestes qui s’apprennent mieux en regardant qu’en lisant. Regarde deux fois avant de couper : la branche, elle, ne repousse pas sur commande.',
        bodyTeacher:
          'Crée, importe et range les tutoriels, puis rattache-les aux tâches et aux repères. Un tuto rattaché arrive pile au bon moment ; un tuto orphelin ne sert qu’à celui qui l’a écrit.',
        placement: 'auto',
        expression: 'parle',
      },
      RELAUNCH_STEP,
    ],
  },
  profiles: {
    title: 'Découverte · Profils',
    steps: [
      {
        key: 'intro',
        target: ACTIVE_NAV,
        title: 'Profils et comptes',
        body: 'Les comptes, les rôles et les permissions se tiennent ici. C’est la page qui décide qui peut quoi — la seule où je ne fais pas le malin.',
        bodyTeacher:
          'Comptes, rôles, permissions, et le profil rattaché à chacun. Donner un droit prend trois secondes ; comprendre six mois plus tard pourquoi quelqu’un l’a, beaucoup plus longtemps. Note-le quelque part.',
        bodyClassTeacher:
          'Ta classe : crée ou importe les comptes de tes élèves, range-les dans tes sous-groupes et accueille les nouveaux visiteurs. Tu ne vois que les classes qui te sont confiées.',
        placement: 'auto',
        role: 'teacher',
        expression: 'vigilant',
      },
      RELAUNCH_STEP,
    ],
  },
  settings: {
    title: 'Découverte · Paramètres',
    steps: [
      {
        key: 'intro',
        target: ACTIVE_NAV,
        title: 'Les paramètres',
        body: 'Les modules s’allument et s’éteignent ici, et le reste se règle autour. Coupe ce qui ne sert pas à ta classe : je n’ai jamais vu personne se plaindre d’un menu trop court.',
        placement: 'auto',
        role: 'teacher',
        expression: 'vigilant',
      },
      RELAUNCH_STEP,
    ],
  },
};

/*
 * Les règles de résolution (rôle, surcharges, clés) vivent désormais dans le noyau
 * partagé `src/shared/tour/tourRegistryCore.js` : ce module ne garde que le **contenu**
 * ForetMap et son API historique, inchangée pour ses appelants.
 */

/** Étapes rangées sous `SHARED_TOUR_KEY` : partagées par les 13 parcours. */
const SHARED_STEP_KEYS = [RELAUNCH_STEP.key];

const foretMapTours = createTourRegistryApi(DISCOVERY_TOURS, {
  sharedStepKeys: SHARED_STEP_KEYS,
});

/** Texte d'une étape selon le rôle (prof si dispo, sinon élève). */
export function resolveDiscoveryBody(step, isTeacher) {
  return resolveDiscoveryBodyFrom(step, isTeacher);
}

/**
 * Expression du narrateur pour une étape. Une étape sans `expression` — ou portant
 * une valeur inconnue — retombe sur `neutre` : le portrait n'est jamais une
 * dépendance du parcours.
 * @returns {string} expression canonique
 */
export function resolveDiscoveryExpression(step) {
  return resolveDiscoveryExpressionFrom(step);
}

/** Clé plate de surcharge d'un champ d'étape (`<parcours>.<étape>.<champ>`). */
export function tourOverrideKey(tabKey, step, field) {
  return tourOverrideKeyFrom(tabKey, step, field, SHARED_STEP_KEYS);
}

/** Applique les surcharges éditoriales à une liste d'étapes. */
export function applyTourOverrides(steps, tabKey, overrides) {
  return applyTourOverridesFrom(steps, tabKey, overrides, SHARED_STEP_KEYS);
}

/**
 * Étapes du parcours d'un onglet, filtrées par rôle et surchargées si besoin.
 * @param {Object} [overrides] registre `content.tour.registry` (clés plates).
 * @returns {Array} étapes (le filtrage par présence DOM est fait au démarrage).
 */
export function getDiscoverySteps(
  tabKey,
  isTeacher = false,
  overrides = null,
  { classTeacher = false } = {},
) {
  if (isTeacher || !classTeacher) return foretMapTours.getSteps(tabKey, isTeacher, overrides);
  // Prof de classe : parcours apprenant (les textes staff parlent d'édition qu'il n'a pas),
  // sauf les étapes dotées d'un `bodyClassTeacher`, incluses quel que soit leur rôle.
  // Ce texte n'est pas éditable : il n'existe que pour ce profil.
  const steps = (DISCOVERY_TOURS[tabKey]?.steps || []).filter(
    (step) => !step.role || step.role === 'student' || step.bodyClassTeacher,
  );
  return applyTourOverrides(steps, tabKey, overrides).map((step) =>
    step.bodyClassTeacher ? { ...step, body: step.bodyClassTeacher } : step,
  );
}

/** Indique s'il existe un parcours de découverte pour cet onglet/section. */
export function hasDiscoveryTour(tabKey, isTeacher = false) {
  return foretMapTours.hasTour(tabKey, isTeacher);
}

export { DISCOVERY_TOURS, RELAUNCH_STEP, SHARED_TOUR_KEY, TOUR_EDITABLE_FIELDS };
