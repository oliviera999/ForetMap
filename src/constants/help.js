import { resolveRoleTextFrom } from '../shared/help/roleText.js';
import { getBuildBrand } from '../shared/brand/brandNames.js';

/**
 * Texte d'une entrée d'aide selon le rôle. La règle vit dans le noyau partagé
 * (`src/shared/help/roleText.js`), que GL emploie avec ses propres noms de champs.
 */
function resolveRoleText(entry, isTeacher) {
  return resolveRoleTextFrom(entry, isTeacher);
}

const HELP_TOOLTIPS = {
  header: {
    userBadge: {
      text: 'Voir ta progression et tes stats — petit bilan perso.',
      textTeacher: 'Voir où en sont les n3beurs (stats collectives).',
    },
    profileEdit: { text: 'Ajuster ton profil (pseudo, avatar, etc.).' },
    preview: {
      textTeacher:
        'Aperçu : voir l’app comme un n3beur ou un n3boss, et choisir le niveau d’affichage biodiversité.',
    },
    teacherLogin: {
      text: 'Se connecter avec un compte n3boss (professeur).',
      textTeacher: 'Se connecter avec un compte n3boss (professeur).',
    },
    logout: { text: `Quitter ${getBuildBrand().appName || 'l’application'} proprement.` },
    notifications: { text: 'Nouvelles infos, rappels et petites alertes utiles.' },
    impersonationStop: {
      text: 'Fin de la prise de contrôle : tu retrouves ton compte admin et tes droits (diagnostic ou support terminé).',
      textTeacher:
        'Fin de la prise de contrôle : tu retrouves ton compte admin. À utiliser quand le diagnostic ou le support est terminé.',
    },
  },
  map: {
    toggleGestures: {
      text: 'Autoriser ou figer les gestes sur la carte (pratique si ça bouge trop).',
    },
    toggleLabels: { text: 'Afficher ou masquer les noms sur la carte.' },
    zoomIn: { text: 'Zoomer pour voir le détail.' },
    zoomOut: { text: 'Dézoomer pour voir plus large.' },
    zoomReset: { text: 'Revenir à la vue complète d’un coup.' },
  },
  tasks: {
    edit: { textTeacher: 'Modifier cette tâche.' },
    duplicate: { textTeacher: 'Dupliquer cette tâche (copie rapide).' },
    delete: { textTeacher: 'Supprimer définitivement cette tâche.' },
  },
  plants: {
    edit: { textTeacher: 'Modifier cette fiche biodiversité.' },
    delete: { textTeacher: 'Supprimer cette fiche biodiversité.' },
  },
  visit: {
    mediaDelete: { textTeacher: 'Retirer cette photo de la visite.' },
  },
  profiles: {
    impersonateUser: {
      textTeacher:
        'Ouvre une session réelle comme cet utilisateur (identité effective côté serveur). Un bandeau orange permet de revenir au compte admin. Réservé à la permission admin.impersonate.',
    },
  },
};

/**
 * Défauts client des panneaux d'aide — **miroir strict de `data/help.default.json`**
 * (bloc `panels`). Un test de non-régression compare les deux au caractère près :
 * toute retouche ici doit être reportée à l'identique dans le JSON, et inversement.
 * Voir `tests/help-corpus-olu.test.js`.
 */
const HELP_PANELS = {
  map: {
    title: 'Aide carte',
    items: [
      {
        text: 'Commence par cliquer une zone ou un repère : la fiche te dit quoi observer et quoi y faire. Tout part de là.',
      },
      {
        text: 'Perdu ? + et − pour zoomer, ⊡ pour revenir à la vue complète. Ce dernier bouton rattrape à peu près toutes les situations.',
      },
      {
        text: 'Sur mobile, le cadenas 🔒 fige les gestes. Pratique quand la carte part en vadrouille dès qu’on la frôle.',
      },
      {
        textTeacher:
          'Mode Zone ou Repère pour construire le terrain, puis retour en mode Nav. Rester en mode Repère pendant qu’on navigue est le meilleur moyen de semer des points partout — j’ai déjà vu une carte finir en ciel étoilé.',
      },
    ],
  },
  tasks: {
    title: 'Aide tâches',
    items: [
      {
        text: 'Lis la consigne et regarde la carte liée avant de t’inscrire. Une tâche prise est une tâche que les autres ne prendront pas.',
      },
      {
        text: 'Une fois le travail terminé, envoie un retour : deux phrases et une photo suffisent. Sans retour, ce que tu as fait n’existe que pour toi et pour les vers de terre.',
      },
      {
        textTeacher:
          'Traite d’abord les tâches en attente de validation : quelqu’un attend de l’autre côté. Les statuts s’ajustent ensuite, à tête reposée.',
      },
      {
        textTeacher:
          'Duplique les missions répétitives plutôt que de les retaper. Garde ton énergie pour le terrain, il en réclame déjà pas mal.',
      },
    ],
  },
  plants: {
    title: 'Aide biodiversité',
    items: [
      {
        text: 'Cherche un être vivant par son nom ou par son groupe — les deux mènent au même endroit.',
      },
      {
        text: 'Ouvre une fiche avant de partir : elle dit ce qu’il faut regarder une fois sur place, pas ce qu’il faut réciter.',
      },
      {
        textTeacher:
          'C’est toi qui enrichis et corriges les fiches. Moi je m’en sers dehors, et je repère vite celles qui manquent.',
      },
    ],
  },
  visit: {
    title: 'Aide visite',
    items: [
      {
        text: 'Clique les zones et les repères pour ouvrir leurs fiches : la visite se parcourt dans l’ordre que tu veux.',
      },
      {
        text: 'Marque ce que tu as vu au fur et à mesure. Je tiens le compte pendant que tu marches — c’est ma contribution à l’effort.',
      },
      {
        textTeacher:
          '« Aperçu comme élève » montre le rendu réel côté n3beur. À regarder avant la sortie : sur le terrain, il est trop tard pour corriger un texte.',
      },
      {
        textTeacher:
          'Sélectionne les tutoriels utiles à la visite. Trois bien choisis valent mieux que douze qu’on survole.',
      },
    ],
  },
  profiles: {
    title: 'Aide profils et comptes',
    items: [
      {
        textTeacher:
          'Les profils RBAC règlent les permissions, le forum et les commentaires contextuels ; chaque compte porte un profil principal. C’est la page qui décide qui peut quoi — relis avant d’enregistrer.',
      },
      {
        textTeacher:
          '« Voir comme cet utilisateur », depuis « Modifier » un compte, ouvre l’application avec ses droits réels — pas une imitation. Le bandeau orange est ta porte de sortie ; tant qu’il est là, tu n’es pas chez toi.',
      },
    ],
  },
  groups: {
    title: 'Aide groupes et sous-groupes',
    items: [
      {
        textTeacher:
          'Un groupe, c’est une classe, une équipe ou une unité pédagogique. Un sous-groupe n’a rien de spécial : c’est un groupe à qui on a donné un parent.',
      },
      {
        textTeacher:
          '« Membres » désigne qui appartient au groupe — élèves comme enseignants. Le profil par défaut du groupe s’applique à ses membres élèves quand il est plus élevé que le leur ; « imposé » le fait toujours prévaloir.',
      },
      {
        textTeacher:
          'Le périmètre cartes et projets fixe la portée par défaut du groupe. Sans périmètre, il reste utilisable partout — ce n’est pas un oubli, c’est un choix.',
      },
      {
        textTeacher:
          'Ce découpage se retrouve dans Tâches, Stats et Forum : un groupe bien nommé se retrouve partout, un groupe mal nommé aussi.',
      },
      {
        textTeacher:
          'Désactiver un groupe le retire des sélecteurs sans effacer son histoire. Tout ce qui a été fait reste, même quand le groupe n’existe plus.',
      },
    ],
  },
  groupFilters: {
    title: 'Aide filtre groupe',
    items: [
      {
        textTeacher:
          'Ce filtre limite la vue au groupe choisi, et selon le contexte à ses sous-groupes. Rien n’est supprimé, seulement mis de côté.',
      },
      {
        textTeacher:
          'Dans les Tâches, une mission créée sans groupe reprend celui du filtre. Pratique — à condition de se rappeler quel filtre est actif.',
      },
      {
        textTeacher:
          'Dans les Stats, il cible les n3beurs du groupe. Comparer deux groupes est utile ; en conclure quelque chose sur les personnes, beaucoup moins.',
      },
    ],
  },
  journal: {
    title: 'Aide carnet',
    items: [
      {
        text: 'Un article, c’est ce que tu veux garder : du texte, des photos, ou les deux. Ça s’enregistre tout seul pendant que tu écris — je veille.',
      },
      {
        text: '« Ajouter à mon carnet » range dans le fil une zone de la carte, une de tes observations ou une clé d’identification, avec un lien pour la rouvrir. Une espèce, un terme du glossaire ou un tutoriel se marque d’abord comme appris.',
      },
      {
        text: 'Épingle ce qui compte, cherche et filtre le reste. Un carnet qu’on relit vaut mieux qu’un carnet qu’on remplit.',
      },
      {
        textTeacher:
          'Les carnets se lisent depuis les statistiques, selon ton périmètre, et s’exportent en texte. Lire n’est pas corriger : le carnet reste à celui qui l’écrit.',
      },
    ],
  },
  fresque: {
    title: 'Aide fresque',
    items: [
      {
        text: 'Glisse une carte de ta main sur la table, ou touche-la puis touche la table. Une carte touchée s’affiche en grand sous la table : c’est là qu’on lit le verso.',
      },
      {
        text: 'Pour relier deux cartes, touche « Relier à… » puis la carte où arrive la flèche. Une flèche se retire d’un toucher : rien n’est gravé tant que tu n’as pas comparé avec la correction.',
      },
      {
        text: '« Un indice » colle un post-it, gratuit et sans limite. « Point d’étape » fait le compte des flèches retrouvées — je compte, je ne note pas.',
      },
      {
        text: 'Ta fresque s’enregistre toute seule, et tu peux changer de niveau à tout moment sans rien perdre. Si la connexion saute, j’en garde une copie sur l’appareil.',
      },
      {
        text: 'Chaque jeu garde son crédit en bas du plateau. Les cartes de La Fresque du Climat, sous licence CC BY-NC-ND, sont montrées telles quelles.',
      },
      {
        textTeacher:
          '« Suivi des élèves » montre les plateaux d’un groupe en lecture seule, avec les flèches retrouvées et les indices demandés. Ton plateau d’essai n’y apparaît pas.',
      },
      {
        textTeacher:
          'Une séance peut ouvrir la fresque directement : choisis l’étape « Fresque », puis le jeu de cartes. Le module se coupe dans les paramètres, réglage « Fresques ».',
      },
    ],
  },
};

export { HELP_TOOLTIPS, HELP_PANELS, resolveRoleText };
