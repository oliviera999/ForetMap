'use strict';

/**
 * Textes des notifications G&L (`lib/glNotifications.js`), à part pour que les mots du voyage y
 * soient contrôlés (`tests/content/gl-mots-du-voyage.test.js`). Aucun nom d'élève, aucun montant.
 *
 * `cible` : l'écran qu'ouvre l'avis, « onglet » ou « onglet#endroit ». Absente : l'avis se lit
 * seulement (la chimère : le Bestiaire est dans le tiroir de l'équipe, qui n'a pas d'onglet). L'écran (`src/gl/utils/glNotificationCible.js`) tait une cible fermée pour l'élève.
 */

const { truncate } = require('./shared/notificationStore');

function guillemets(texte) {
  return `« ${truncate(texte, 80)} »`;
}

/** Page reçue au Marché ; `titre` absent : la page se tait. */
function donDePage(titre = null) {
  return {
    title: 'Un cadeau pour toi au Marché',
    body: `Quelqu’un de la caravane t’a offert une page${titre ? ` : ${guillemets(titre)}` : ''}. Elle est parmi tes pages.`,
    cible: 'selene-carnet',
  };
}

/** `quoi` : « des gemmes » (« des cœurs » au jeu classique). */
function donDeRessources(quoi) {
  return {
    title: 'Un cadeau pour toi au Marché',
    body: `Quelqu’un de la caravane t’a offert ${quoi}. Le cadeau est dans ton sac.`,
    cible: 'seuil',
  };
}

function pageOfferte({ titre = null, equipe = null } = {}) {
  return {
    title: 'Une page offerte à la caravane',
    body: `${titre ? `${guillemets(titre)}, offerte` : 'Offerte'} par ${equipe ? `l’équipe ${guillemets(equipe)}` : 'une équipe'}. Elle est parmi tes pages.`,
    cible: 'selene-carnet',
  };
}

function reponseForum(sujet) {
  return {
    title: 'Le prof a répondu à ton sujet',
    body: `Dans le forum : ${guillemets(sujet)}.`,
    cible: 'forum',
  };
}

/**
 * Réponses du prof à ce que l'élève a fait. La piste elle-même n'est pas recopiée : elle se lit
 * dans « Mon sac », où l'élève peut agir. Une page ou une chimère non retenue ne s'annonce pas.
 */
const REPONSES_DU_PROF = Object.freeze({
  'lettre:validee': {
    title: 'Ta Lettre a rejoint les pages de la caravane',
    body: 'Le prof l’a relue : toutes les équipes peuvent la lire.',
    cible: 'pages-caravane',
  },
  'lettre:pas_encore': {
    title: 'Le prof a relu ta Lettre : pas encore',
    body: 'Ouvre « Mon sac » : tu peux la réécrire, sans rien repayer.',
    cible: 'seuil#sorts',
  },
  'mentorat:valide': {
    title: 'Ton Mentorat est réussi',
    body: 'Le prof a écouté ton explication.',
  },
  'mentorat:pas_encore': {
    title: 'Le prof a écouté ton Mentorat : pas encore',
    body: 'Ouvre « Mon sac » : tu peux le retenter, sans rien repayer.',
    cible: 'seuil#sorts',
  },
  'chimere:validee': {
    title: 'Ta chimère entre au Bestiaire',
    body: 'Le prof l’a relue : toute la caravane peut la voir.',
  },
});

module.exports = { REPONSES_DU_PROF, donDePage, donDeRessources, pageOfferte, reponseForum };
