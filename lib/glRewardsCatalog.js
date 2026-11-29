'use strict';

/**
 * Gnomes & Licornes — catalogue des badges individuels « Tenir à deux » (spec § 12), servi
 * au client par `GET /api/gl/rewards/me` (jamais recopié dans le front).
 *
 * Même forme que le catalogue de la forêt (`lib/rewards/catalog.js`) : `{ key, family, emoji,
 * title, description, tiers?, unit?, source, metric? }`. Les mesures (`metric`) sont calculées
 * par `lib/glRewardsMetrics.js`, bornées au joueur ; les paliers portent les noms de la Trame
 * (🧵 Fil, 🪢 Nœud, 🧶 Étoffe).
 *
 * Garde-fous (règles § 1) : aucun badge ne donne de ressource ; aucun classement ; l'oiseau
 * n'est jamais nommé ; le Souffle n'est jamais personnifié ; l'erreur ne punit pas (« Pas
 * encore » est un badge de persévérance, jamais une faute). Descriptions tutoyées, niveau 6e.
 *
 * Tisserand et Voyant des fils (l'ancien « Révélateur ») ne sont plus réservés (lot 3) : avec
 * Gardien des fils et Réparateur, ce sont les badges de la famille `trame`, comptés sur les
 * unités de défi réussies.
 *
 * Ensemble unifié (L2) — noms seuls, les clés ne bougent pas : « Passeur de page » → Porte-page,
 * « Passeur de seuil » → Grand voyageur (le Passeur est celui qui lit la page de route), et
 * « Révélateur » → Voyant des fils, pour ne pas doubler le sceau licorne des Révélatrices.
 * L'ancien « Trouveur (Opérateur) » disparaît : Trouveur compte désormais les pages trouvées ou
 * réparées par l'équipe en présence de l'élève.
 *
 * Seule source des badges (décision 5 du chantier G&L « décisions », 19/11/2026) :
 * `data/gl/tenir/badges.json` et la table `gl_tenir_badges` sont hérités, non affichés. Titres en
 * formes doubles (décision 10) : « Fouilleuse / Fouilleur »… ; les titres neutres ne bougent pas.
 */

/** Paliers de la Trame (même forme et même nombre que `REWARD_TIERS` du noyau). */
const GL_REWARD_TIERS = Object.freeze([
  Object.freeze({ n: 1, emoji: '🧵', label: 'Fil' }),
  Object.freeze({ n: 2, emoji: '🪢', label: 'Nœud' }),
  Object.freeze({ n: 3, emoji: '🧶', label: 'Étoffe' }),
]);

/** Familles, dans l'ordre d'affichage. */
const GL_REWARD_FAMILIES = Object.freeze([
  Object.freeze({ key: 'chasse', label: 'La chasse' }),
  Object.freeze({ key: 'lecture', label: 'Lecture et pages tenues' }),
  Object.freeze({ key: 'perseverance', label: 'Persévérance' }),
  Object.freeze({ key: 'cooperation', label: 'Coopération' }),
  Object.freeze({ key: 'nature', label: 'Savoirs' }),
  Object.freeze({ key: 'trame', label: 'Défis de la Trame' }),
  Object.freeze({ key: 'veillee', label: 'Veillée' }),
  Object.freeze({ key: 'voyage', label: 'Voyage' }),
  Object.freeze({ key: 'manuel', label: 'Badges décernés' }),
]);

const GL_REWARD_CATALOGUE = Object.freeze(
  [
    {
      key: 'chasse.fouilles',
      family: 'chasse',
      emoji: '🔍',
      title: 'Fouilleuse / Fouilleur',
      description:
        'Fouille le plateau avec ton équipe : chaque fouille compte, quel que soit le verdict.',
      tiers: [5, 20, 50],
      unit: 'fouille',
      source: 'auto',
      metric: 'fouilles',
    },
    {
      key: 'chasse.pages',
      family: 'chasse',
      emoji: '📜',
      title: 'Trouveuse / Trouveur',
      description: 'Trouve, révèle ou répare des pages avec ton équipe, quand tu es là.',
      tiers: [1, 4, 10],
      unit: 'page trouvée',
      source: 'auto',
      metric: 'pages_equipe',
    },
    {
      key: 'lecture.pages',
      family: 'lecture',
      emoji: '📖',
      title: 'Lectrice / Lecteur',
      description: 'Lis des pages jusqu’au bout, pendant la séance ou en veillée.',
      tiers: [3, 10, 25],
      unit: 'page lue',
      source: 'auto',
      metric: 'pages_lues',
    },
    {
      key: 'lecture.tenues',
      family: 'lecture',
      emoji: '🤲',
      title: 'Porte-page',
      description: 'Tiens des pages pour l’autre peuple en répondant à la question de lecture.',
      tiers: [1, 4, 10],
      unit: 'page tenue',
      source: 'auto',
      metric: 'pages_tenues',
    },
    {
      key: 'perseverance.pas_encore',
      family: 'perseverance',
      emoji: '🧗',
      title: 'Pas encore',
      description:
        'Reviens après un « pas encore » et réussis la même zone, la même question ou la même case.',
      tiers: [1, 5, 15],
      unit: 'réussite après un « pas encore »',
      source: 'auto',
      metric: 'pas_encore',
    },
    {
      key: 'cooperation.dons',
      family: 'cooperation',
      emoji: '🤝',
      title: 'Mains tendues',
      description: 'Fais des dons au Marché à d’autres joueurs de ta classe.',
      tiers: [1, 3, 8],
      unit: 'don',
      source: 'auto',
      metric: 'dons',
    },
    {
      key: 'cooperation.aide',
      family: 'cooperation',
      emoji: '🫂',
      title: 'Épaule',
      description:
        'Participe aux sorts d’aide de ton équipe : Abri, Relais, Cordée, Bourrasque offerte.',
      tiers: [1, 3, 8],
      unit: 'sort d’aide',
      source: 'auto',
      metric: 'aide',
    },
    {
      key: 'cooperation.reparation',
      family: 'cooperation',
      emoji: '🪡',
      title: 'Mains de la Trame',
      description: 'Répare des pages pâlies avec ton équipe gnome, quand tu es là.',
      tiers: [1, 3, 6],
      unit: 'page réparée',
      source: 'auto',
      metric: 'reparations',
    },
    {
      key: 'nature.especes',
      family: 'nature',
      emoji: '🐾',
      title: 'Nommeuse / Nommeur',
      description: 'Étudie des fiches d’espèces jusqu’au bout.',
      tiers: [3, 10, 25],
      unit: 'espèce étudiée',
      source: 'auto',
      metric: 'especes',
    },
    {
      key: 'nature.biomes',
      family: 'nature',
      emoji: '🗺️',
      title: 'Cartographe',
      description: 'Étudie des pages de biome jusqu’au bout.',
      tiers: [1, 3, 6],
      unit: 'page biome étudiée',
      source: 'auto',
      metric: 'biomes',
    },
    // Défis de la Trame (lot 3) : une unité réussie compte une fois, seul ou avec son équipe.
    {
      key: 'trame.retisser',
      family: 'trame',
      emoji: '🕸️',
      title: 'Tisserande / Tisserand',
      description: 'Retisse des réseaux : chaque niveau réussi compte, seul ou avec ton équipe.',
      tiers: [3, 8, 16],
      unit: 'niveau retissé',
      source: 'auto',
      metric: 'trame_retisser',
    },
    {
      key: 'trame.alteree',
      family: 'trame',
      emoji: '🔮',
      title: 'Voyante / Voyant des fils',
      description: 'Prévois ce que devient un milieu quand un être vivant en disparaît.',
      tiers: [3, 6, 12],
      unit: 'trame altérée prévue',
      source: 'auto',
      metric: 'trame_alteree',
    },
    {
      key: 'trame.fils',
      family: 'trame',
      emoji: '🪡',
      title: 'Gardienne / Gardien des fils',
      description:
        'Retrouve les fils cachés qui relient les causes à leurs effets, et les fils de l’adaptation.',
      tiers: [2, 4, 8],
      unit: 'jeu de fils démêlé',
      source: 'auto',
      metric: 'trame_fils',
    },
    {
      key: 'trame.reparer',
      family: 'trame',
      emoji: '🩹',
      title: 'Réparatrice / Réparateur',
      description: 'Répare la trame : range les espèces et choisis ce qui les protège.',
      tiers: [2, 3, 4],
      unit: 'plateau réparé',
      source: 'auto',
      metric: 'trame_reparer',
    },
    // Ensemble unifié (M21) : « Le bon rôle » et « Le bon pays ».
    {
      key: 'trame.ranger',
      family: 'trame',
      emoji: '🗂️',
      title: 'Bonne rangeuse / Bon rangeur',
      description: 'Range chaque être vivant à sa place : son rôle dans la Trame, son pays.',
      tiers: [2, 5, 9],
      unit: 'jeu réussi',
      source: 'auto',
      metric: 'trame_ranger',
    },
    {
      key: 'veillee.semaines',
      family: 'veillee',
      emoji: '🌙',
      title: 'Veilleuse / Veilleur',
      description: 'Reviens à la veillée plusieurs semaines de suite.',
      tiers: [2, 4, 8],
      unit: 'semaine de suite',
      source: 'auto',
      metric: 'veillee',
    },
    {
      key: 'voyage.chapitres',
      family: 'voyage',
      emoji: '🚪',
      title: 'Grande voyageuse / Grand voyageur',
      description: 'Traverse des chapitres jusqu’à leur clôture.',
      tiers: [1, 2, 4],
      unit: 'chapitre traversé',
      source: 'auto',
      metric: 'chapitres',
    },
    {
      key: 'voyage.deux_peuples',
      family: 'voyage',
      emoji: '🔀',
      title: 'Deux peuples',
      description: 'Joue un jour chez les Gnomes et un jour chez les Licornes.',
      unit: 'second peuple',
      source: 'auto',
      metric: 'deux_peuples',
    },
    // Badges décernés par le prof (`POST /api/gl/rewards/games/:id/award`), avec un mot.
    {
      key: 'manuel.chuchoteur',
      family: 'manuel',
      emoji: '🤫',
      title: 'Chuchoteuse / Chuchoteur',
      description: 'Décerné quand ton équipe réussit une mission secrète.',
      source: 'manual',
    },
    {
      key: 'manuel.renard',
      family: 'manuel',
      emoji: '🦊',
      title: 'Correctrice / Correcteur du renard',
      description: 'Décerné quand ton équipe corrige Olu au bon moment.',
      source: 'manual',
    },
    {
      key: 'manuel.esprit_equipe',
      family: 'manuel',
      emoji: '🃏',
      title: 'Esprit d’équipe',
      description: 'Décerné par le prof, avec un mot, pour l’esprit d’équipe (cartes Team Spirit).',
      source: 'manual',
    },
  ].map((entry) =>
    Object.freeze({ ...entry, tiers: entry.tiers ? Object.freeze(entry.tiers) : undefined }),
  ),
);

/**
 * Badges réservés : jamais attribués, jamais affichés. Vide depuis le lot 3 — Tisserand et
 * Voyant des fils sont les badges des défis de la Trame (`trame.retisser`, `trame.alteree`).
 */
const RESERVED_REWARDS = Object.freeze([]);

/** Types de badge décerné (`manuel.<type>`). */
const GL_MANUAL_REWARD_TYPES = Object.freeze(
  GL_REWARD_CATALOGUE.filter((e) => e.source === 'manual').map((e) =>
    e.key.slice('manuel.'.length),
  ),
);

module.exports = {
  GL_REWARD_TIERS,
  GL_REWARD_FAMILIES,
  GL_REWARD_CATALOGUE,
  GL_MANUAL_REWARD_TYPES,
  RESERVED_REWARDS,
};
