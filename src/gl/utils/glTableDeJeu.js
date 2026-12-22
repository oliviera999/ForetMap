import { useEffect, useMemo } from 'react';
import { img, GL_ASSET_PLACEHOLDER_URL } from '../assets/index.js';
import { useGlAssetsReady } from '../components/GLFeuilletIllustration.jsx';

/**
 * La table de jeu (chantier G&L « décisions », lot ecrans-7, décisions 34, 38 et 40) : l'écran
 * d'un élève devient une table — bois sous le paysage, parchemin, plaques de laiton, cadre du
 * peuple de l'équipe. Doc : `docs/GL_TABLE_DE_JEU.md`.
 *
 * **Seul endroit qui pose la table** : `useGlTableDeJeu` rend, pour une racine, la classe
 * `.gl-table` et le style des variables d'image (`--gl-table-bois-img`…). Une feuille CSS ne
 * peut pas appeler `img()` : l'adresse d'une image trouvée dans la médiathèque se pose ici, en
 * variable CSS, et `src/gl/styles/gl-table.css` la lit, avec son repli CSS quand elle manque.
 * Aucun autre composant n'appelle la médiathèque pour une matière (décision 38 : le code ne
 * dépend d'aucune image).
 *
 * Interrupteur `modules.table_de_jeu_enabled` (clé client `tableDeJeuEnabled`, défaut vrai) :
 * éteint, la classe n'est posée nulle part et tout rend l'affichage d'avant.
 */

/** Classe racine de la table : tout l'habillage vit sous elle. */
export const GL_TABLE_CLASSE = 'gl-table';

/**
 * Matières dont l'image vient de la médiathèque : variable CSS → clé. La clé réelle n'a pas le
 * préfixe `GL_` (`table_bois`) ; `img('GL_table_bois')` la retrouve par normalisation.
 */
export const GL_TABLE_IMAGES = Object.freeze({
  '--gl-table-bois-img': 'GL_table_bois',
  '--gl-cadre-gnome-img': 'GL_cadre_gnome',
  '--gl-cadre-licorne-img': 'GL_cadre_licorne',
  // « Mon sac » à la veillée (lot ecrans-8) : la toile près du feu, claire depuis le lot fonds-1
  // (`DEC-173`) ; l'ancienne, brune (`GL_veillee_toile`), n'est plus demandée.
  '--gl-veillee-toile-img': 'GL_veillee_toile_claire',
  // La veillée des défis de la Trame (chantier « recette », DEC-135) : le titre sur sa plaque.
  '--gl-plaque-laiton-img': 'GL_plaque_laiton',
});

/** Variable de la table en hauteur, lue par `gl-table.css` quand l'écran est tenu debout. */
export const GL_TABLE_BOIS_PORTRAIT = '--gl-table-bois-portrait-img';

/** Pictogramme fixe du voile (« on garde l'image de voile », 24/11) : jamais une matière. */
export const GL_ICONE_VOILE = 'GL_icone_voile';

/**
 * Couleurs des jetons de la table, recopiées des jetons de `.gl-table` (à la fin de `gl-theme.css`
 * depuis le lot css-1 ; le test de contraste les lit ici et vérifie qu'elles sont bien celles de
 * la feuille). Tout texte posé sur une matière est
 * AA : jamais sur le bois, toujours sur parchemin, plaque ou carte.
 */
export const GL_TABLE_COULEURS = Object.freeze({
  parchemin: '#f2e8d5',
  encre: '#2a2018',
  /** Encre douce (aides, conseils) sur parchemin. */
  encreDouce: '#5a4a3a',
  /** Arrêts du dégradé de laiton **sous le texte** (haut, milieu, bas). */
  laiton: Object.freeze(['#e8cc8a', '#d2ad5c', '#b8933f']),
  /** Ombre du laiton : son bord bas, jamais sous un texte. */
  laitonBord: '#8a6a26',
  grave: '#3a2a10',
  cuir: '#5a3b25',
  chene: Object.freeze({ bord: '#6b4a2b', lumiere: '#8b6440', ombre: '#3f2a17' }),
  argent: Object.freeze({ bord: '#c9d3dc', lumiere: '#eef2f6', lisere: '#16324f' }),
  /**
   * Toile de la veillée (« Mon sac » ouvert, `gl-seuil.css`) : le parchemin mêlé de cuir par
   * `color-mix` (`veilleeToilePart` de parchemin). L'encre et l'encre douce y sont AA, sous la
   * lueur du feu comme hors d'elle.
   */
  veilleeToilePart: 0.78,
  /** Le feu de la veillée : une lueur chaude (40 % au plus fort), jamais une nuit. */
  veilleeFeu: '#ffb45c',
  /** Crayon des marges du copiste, sur papier clair. */
  graphite: '#4a4a4a',
});

/** La table est-elle allumée ? `modules` absent (`null`) : oui, comme les autres modules. */
export function tableDeJeuActive(modules) {
  if (!modules || typeof modules !== 'object') return true;
  return modules.tableDeJeuEnabled !== false;
}

/** Peuple d'une équipe d'après le type de sa mascotte : `gnome`, `licorne`, sinon `neutre`. */
export function peupleDeLEquipe(team) {
  const type = String(team?.type || '')
    .trim()
    .toLowerCase();
  if (type === 'gnome') return 'gnome';
  if (type === 'unicorn' || type === 'licorne') return 'licorne';
  return 'neutre';
}

/** Adresse d'une image de la médiathèque, ou `null` tant qu'elle n'y est pas (le substitut). */
export function imageDeLaTable(cle, resoudre = img) {
  const url = resoudre(cle);
  return url && url !== GL_ASSET_PLACEHOLDER_URL ? url : null;
}

/**
 * Plateau dont l'écran prend la table, d'après la partie lue : son numéro, `0` pour un chapitre
 * qui n'en a pas, `null` tant que la partie n'est pas lue (`variablesDeLaTable` attend alors
 * pour demander une image : un écran n'en télécharge qu'une).
 */
export function plateauDeLaTable(game) {
  return game ? Number(game.chapter_plateau_number) || 0 : null;
}

/**
 * Variables d'image de la table : une entrée par image trouvée, aucune sinon (la feuille prend
 * alors son repli). Fonction pure, pour les tests.
 * @param {(cle: string) => string} [resoudre] `img` par défaut
 * @param {number|null} [plateau] 1 à 4 : la table de ce monde, `GL_table_bois` si son image
 *   manque. Omis, ou hors de 1 à 4 : `GL_table_bois`. `null` : pas encore connu, aucune image de
 *   table (le bois peint en CSS en attendant).
 * @returns {Record<string, string>}
 */
export function variablesDeLaTable(resoudre = img, plateau = undefined) {
  const style = {};
  const poser = (variable, cle) => {
    const url = imageDeLaTable(cle, resoudre);
    if (url) style[variable] = `url(${JSON.stringify(url)})`;
  };
  for (const [variable, cle] of Object.entries(GL_TABLE_IMAGES)) poser(variable, cle);
  if (plateau === null) delete style['--gl-table-bois-img'];
  // Une table par monde (lot fonds-1, `DEC-173`) : en largeur, et en hauteur.
  if (plateau >= 1 && plateau <= 4) {
    poser('--gl-table-bois-img', `GL_table_p${plateau}`);
    poser(GL_TABLE_BOIS_PORTRAIT, `GL_table_p${plateau}_portrait`);
  }
  return style;
}

/**
 * Pose la table sur une racine. Le repli s'affiche d'abord ; quand l'index de la médiathèque a
 * fini de charger (`loadGlAssetRuntime`, déjà demandé par l'application : aucun appel réseau de
 * plus), les images trouvées prennent sa place.
 * @param {boolean} active
 * @param {number|null} [plateau] voir `variablesDeLaTable` ; omis : `GL_table_bois` (la connexion
 *   et le choix d'équipe : le vrai monde n'a pas encore de pays)
 * @returns {{ active: boolean, className: string, style: Record<string, string>|undefined }}
 */
export function useGlTableDeJeu(active, plateau = undefined) {
  const pret = useGlAssetsReady();
  return useMemo(() => {
    if (!active) return { active: false, className: '', style: undefined };
    const style = variablesDeLaTable(img, plateau);
    return {
      active: true,
      className: GL_TABLE_CLASSE,
      style: Object.keys(style).length ? style : undefined,
    };
    // `pret` relit la médiathèque une fois l'index chargé.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, plateau, pret]);
}

/** Classe de `body` quand un écran d'élève est sur la table (lot charte-1, `DEC-161`). */
export const GL_TABLE_CLASSE_CORPS = 'gl-body--table';
let ecransSurLaTable = 0;

/**
 * Les feuilles d'un élève (fiche, mot, aide, « Comprendre le jeu »…) s'ouvrent hors de la racine
 * de la table, en portail sur `body` : tant qu'un écran d'élève est sur la table (compte, écran
 * d'équipe), `body` porte `gl-body--table` et elles en lisent la matière. Compté : deux écrans
 * montés ensemble (le compte et son écran d'équipe) ne se l'ôtent pas l'un à l'autre.
 * @param {boolean} active
 */
export function useGlTableSurLeCorps(active) {
  useEffect(() => {
    if (!active || typeof document === 'undefined') return undefined;
    ecransSurLaTable += 1;
    document.body.classList.add(GL_TABLE_CLASSE_CORPS);
    return () => {
      ecransSurLaTable = Math.max(0, ecransSurLaTable - 1);
      if (!ecransSurLaTable) document.body.classList.remove(GL_TABLE_CLASSE_CORPS);
    };
  }, [active]);
}

/** Plaque de rôle sans rôle appelé : toute l'équipe peut jouer (texte d'avant, inchangé). */
export const PLAQUE_TOUTE_L_EQUIPE = 'Toute l’équipe';

/**
 * Texte de la plaque de rôle de la carte du moment. Table allumée : « Opératrice ou Opérateur,
 * à toi » (le rôle nommé est tutoyé, même sur un écran d'équipe qui dit « vous ») ; éteinte : le
 * rôle seul, comme avant. Sans rôle : « Toute l'équipe », dans les deux cas.
 */
export function plaqueDeRole(role, table = true) {
  const nom = String(role || '').trim();
  if (!nom) return PLAQUE_TOUTE_L_EQUIPE;
  return table ? `${nom}, à toi` : nom;
}
