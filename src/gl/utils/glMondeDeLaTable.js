import { useMemo } from 'react';
import { resolveBiome, normalizeSousBiomeSlug } from '../data/biomes.registry.js';
import { resolvePlateauMusicBiomeSlug } from './glPlateauMusicProgress.js';
import { inferSaisonFromBiomeSlug } from './resolvePlateauAudioSlug.js';
import { imageDeLaTable } from './glTableDeJeu.js';
import { useGlAssetsReady } from '../components/GLFeuilletIllustration.jsx';

/**
 * Le monde de la table (chantier G&L « décisions », lot ecrans-11, décisions 34 et 38) : la
 * scène, la teinte et la nuit du monde que la caravane traverse. Doc : `docs/GL_TABLE_DE_JEU.md`,
 * § 14.
 *
 * **Le monde en cours** est celui qui choisit déjà la musique (lot ecrans-5) : le sous-biome de
 * la case la plus avancée jamais atteinte par une équipe (`resolvePlateauMusicBiomeSlug`), le
 * biome du chapitre sinon. Il ne recule jamais : une fois la nuit polaire atteinte, la classe y
 * reste. La saison de la toundra se lit dans le sous-biome (`toundra_ete`, `toundra_hiver`),
 * jamais dans un numéro de chapitre.
 *
 * Rien ici ne dépend d'une image (décision 38) : une clé de scène qui ne résout rien laisse le
 * fond de parchemin.
 */

/**
 * Scène de chaque monde (camp et péripétie), par biome canonique. La toundra en a deux, selon
 * la saison. Celle de la forêt caducifoliée était gardée de côté ; elle sert depuis sa retouche
 * du 31/12/2026 (`data/gl/medias-mondes/`).
 */
export const GL_SCENES_PAR_BIOME = Object.freeze({
  jungle_afc: 'joie_jungle_lianes-chimpanzes',
  savane: 'joie_savane_balade-matriarche-suricates',
  sahara: 'joie_sahara_oasis-baignade-glissade',
  foret_mediterraneenne: 'recit_02-chap2_reconnaissance-pays-mediterraneen',
  foret_caducifoliee: 'joie_foret_pluie-de-feuilles_avec-licorne',
  landes: 'recit_03-chap3_landes-nommer-ensemble',
  taiga: 'recit_04-chap4_taiga-marche-neige',
  toundra: Object.freeze({
    ete: 'recit_05-chap5_toundra-ete-ouverture',
    hiver: 'recit_05-chap5_toundra-hiver-aurores',
  }),
});

/**
 * Teinte de chaque monde (`--gl-biome-ambient`, posée par `styleDuMonde` sur la racine, lue par
 * `gl-table.css` ; seule source, avec son test de contraste). Elle teinte les accents
 * (filet du bandeau, bords des cartes, halo de la carte du moment), jamais le bois. Chacune est
 * AA sur le parchemin (4,5:1 au moins) : elle pourrait porter un texte.
 *
 * Un biome hors de cette table (`mangrove`, `prairie_steppe`, `desert_froid`, case
 * `transition`) n'a pas de teinte : les accents gardent leur couleur de base.
 */
export const GL_TEINTES_PAR_BIOME = Object.freeze({
  jungle_afc: '#1e5a3c', // vert profond
  savane: '#8a5a12', // ocre
  sahara: '#7d5a2a', // sable
  foret_mediterraneenne: '#56662a', // olive
  foret_caducifoliee: '#8e3b17', // rousse
  landes: '#743a6c', // bruyère
  taiga: '#1e5f5f', // bleu-vert
  toundra: '#6b5e14', // lichen doré (été polaire)
});

/**
 * La nuit polaire : le thème sombre des écrans de la table (sous-biome `toundra_hiver`).
 * `accent` remplace la teinte du monde (une teinte sombre ne se lirait pas sur la nuit) ;
 * `encreDouce` et `filet` gardent leur rôle sur le fond de nuit. Le plateau s'assombrit de 15 %
 * (`luminosite`) : le voile, une perte de couleur, s'y lit encore.
 */
export const GL_NUIT_POLAIRE = Object.freeze({
  fond: '#0f1d2e',
  texte: '#eef2f6',
  encreDouce: '#b8c6d4',
  filet: '#6f88a3',
  accent: '#8fd4c4',
  luminosite: 0.85,
});

/** Le sous-biome de la nuit polaire : seul critère de la nuit (jamais un chapitre). */
export const SOUS_BIOME_NUIT_POLAIRE = 'toundra_hiver';

/**
 * Le monde en cours d'une partie (pur).
 * @param {{ markers?: object[], teams?: object[], events?: object[] }} gameState
 * @param {string|null} [biomeDuChapitre] biome du chapitre (repli sans case atteinte)
 * @returns {{ biome: string|null, sousBiome: string|null, saison: 'ete'|'hiver'|null,
 *   nuit: boolean }}
 */
export function mondeEnCours(gameState, biomeDuChapitre = null) {
  const slug = resolvePlateauMusicBiomeSlug(gameState || {}, biomeDuChapitre);
  return mondeDuSlug(slug);
}

/** Le monde d'un slug de biome ou de sous-biome (pur). */
export function mondeDuSlug(slug) {
  const sousBiome = normalizeSousBiomeSlug(slug);
  const biome = resolveBiome(slug)?.slugCanonique || null;
  const saison = biome === 'toundra' ? inferSaisonFromBiomeSlug(sousBiome) : null;
  return {
    biome,
    sousBiome: sousBiome || null,
    saison,
    nuit: sousBiome === SOUS_BIOME_NUIT_POLAIRE,
  };
}

/** Clé de la scène d'un monde, ou `null` (biome hors table, toundra sans saison). */
export function sceneDuMonde(monde) {
  const entree = GL_SCENES_PAR_BIOME[monde?.biome || ''];
  if (!entree) return null;
  if (typeof entree === 'string') return entree;
  return entree[monde?.saison || ''] || null;
}

/** Teinte d'un monde, ou `null`. La nuit polaire a son propre accent (`GL_NUIT_POLAIRE`). */
export function teinteDuMonde(monde) {
  if (monde?.nuit) return GL_NUIT_POLAIRE.accent;
  return GL_TEINTES_PAR_BIOME[monde?.biome || ''] || null;
}

/**
 * Attributs de la racine d'un écran de la table : le biome (`data-biome`, que la feuille lit
 * pour la teinte) et la nuit (`data-nuit`). Table éteinte : rien.
 */
export function attributsDuMonde(monde, active = true) {
  if (!active || !monde?.biome) return {};
  return {
    'data-biome': monde.biome,
    'data-sous-biome': monde.sousBiome || undefined,
    'data-nuit': monde.nuit ? 'true' : undefined,
  };
}

/**
 * Variables CSS du monde, posées sur la racine (style) : la teinte (`--gl-biome-ambient`) et, la
 * nuit, les couleurs du thème sombre (`--gl-nuit-*`), que `gl-table.css` lit. Les valeurs vivent
 * ici, une seule fois, avec leur test de contraste : la feuille n'écrit aucune couleur en dur
 * (cliquet de `tests/color-tokens-guard.test.js`). Table éteinte, ou monde sans teinte : rien.
 * @returns {Record<string, string>}
 */
export function styleDuMonde(monde, active = true) {
  if (!active || !monde?.biome) return {};
  const style = {};
  const teinte = teinteDuMonde(monde);
  if (teinte) style['--gl-biome-ambient'] = teinte;
  if (monde.nuit) {
    style['--gl-nuit-fond'] = GL_NUIT_POLAIRE.fond;
    style['--gl-nuit-texte'] = GL_NUIT_POLAIRE.texte;
    style['--gl-nuit-encre-douce'] = GL_NUIT_POLAIRE.encreDouce;
    style['--gl-nuit-filet'] = GL_NUIT_POLAIRE.filet;
    style['--gl-nuit-luminosite'] = String(GL_NUIT_POLAIRE.luminosite);
  }
  return style;
}

/**
 * Biome du chapitre d'une partie (repli du monde en cours quand aucune case n'est atteinte) :
 * le premier biome rattaché au chapitre, sinon le biome de la partie.
 */
export function biomeDuChapitre(game) {
  return (
    (Array.isArray(game?.chapter_biomes) ? game.chapter_biomes : [])
      .map((b) => b?.slug)
      .find(Boolean) ||
    game?.biome ||
    null
  );
}

/**
 * Ce qu'une racine d'écran de la table reçoit du monde (attributs et style), fusionné avec le
 * style de la table. Rien quand la table est éteinte.
 * @param {{ active: boolean, style?: Record<string, string> }} table `useGlTableDeJeu`
 * @param {object|null} monde `mondeEnCours`
 */
export function racineDuMonde(table, monde) {
  const actif = !!table?.active;
  const style = { ...(table?.style || {}), ...styleDuMonde(monde, actif) };
  return {
    attributs: attributsDuMonde(monde, actif),
    style: Object.keys(style).length ? style : undefined,
  };
}

/**
 * Adresse de la scène d'un monde dans la médiathèque, ou `null` (le parchemin). Relue quand
 * l'index de la médiathèque a fini de charger.
 */
export function useSceneDuMonde(monde, active = true) {
  const pret = useGlAssetsReady();
  const cle = active ? sceneDuMonde(monde) : null;
  // `pret` relit la médiathèque une fois l'index chargé.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => (cle ? imageDeLaTable(cle) : null), [cle, pret]);
}
