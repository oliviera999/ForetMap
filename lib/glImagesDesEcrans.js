'use strict';

/**
 * Images de la médiathèque que les écrans de G&L demandent **par leur clé** (`img('GL_table_bois')`,
 * `useIconePeinte`, `imageDeLaTable`) : aucune ligne de la base ne les cite. Source unique du
 * contrôle de la médiathèque (`glMediaKeysAudit.js`) et des badges « Utilisée / Inutilisée »
 * (`mediaLibraryUsage.js`). `tests-ui/gl/glImagesDesEcrans.test.js` la compare aux écrans : une
 * image demandée et oubliée ici, ou l'inverse, fait échouer le test.
 */

const PEUPLES = ['gnome', 'licorne'];
const lignes = (category, slugs) => slugs.map((slug) => ({ category, slug }));

/**
 * Images de la table de jeu, de « Mon sac », des plumes, des pages et des cartes
 * (docs/GL_TABLE_DE_JEU.md). Toutes facultatives : chaque clé a un repli. Le contrôle les range donc
 * dans `optionalMissing`, jamais dans `missing`.
 */
const TABLE_DE_JEU_IMAGE_KEYS = [
  ...lignes('table-matiere', ['table_bois', 'cadre_gnome', 'cadre_licorne', 'plaque_laiton']),
  ...lignes(
    'table-matiere',
    [1, 2, 3, 4].flatMap((n) => [`table_p${n}`, `table_p${n}_portrait`]),
  ),
  ...lignes('table-icone', [
    ...['icone_voile', 'icone_sac', 'icone_chemin', 'icone_carnet', 'icone_nature'],
    ...['icone_caravane', 'icone_comprendre', 'icone_camp', 'icone_gemme', 'icone_grimoire'],
  ]),
  ...lignes('table-symbole', [
    ...['symbole_depart', 'symbole_question', 'symbole_peripetie', 'symbole_souffle'],
    ...['symbole_trame', 'symbole_defi', 'symbole_raccourci', 'symbole_frontiere'],
    ...['symbole_camp', 'symbole_recit', 'symbole_etape', 'socle'],
    // Le dessin sans sa pierre, posé sur les pierres peintes du plateau.
    ...['trait_question', 'trait_souffle', 'trait_trame', 'trait_defi'],
    ...['trait_peripetie', 'trait_raccourci', 'trait_frontiere'],
  ]),
  ...lignes('table-plume', ['plume_froid', 'plume_tiede', 'plume_chaud', 'plume_page']),
  ...lignes('table-olu', [
    ...['olu_portrait', 'olu_portrait_p1', 'olu_portrait_p2'],
    ...['olu_portrait_p3', 'olu_portrait_p4'],
  ]),
  ...lignes('mon-sac', [
    ...PEUPLES.flatMap((p) => [`sac_${p}_ferme`, `sac_${p}_ouvert`]),
    'veillee_toile_claire',
  ]),
  ...lignes('page', [
    ...['page_feuille', 'page_feuille_nue', 'page_marque_plume'],
    ...['page_rouleau', 'page_rouleau_ouvert'],
  ]),
  ...lignes(
    'carte',
    PEUPLES.flatMap((p) => [
      ...['assistant', 'eclaireur', 'gestionnaire', 'operateur', 'secretaire'].map(
        (role) => `carte_job_${p}_${role}`,
      ),
      ...['question', 'ecoute', 'orga', 'regles', 'equipe'].map((c) => `carte_ts_${p}_${c}`),
    ]),
  ),
  ...lignes('scene-monde', [
    'joie_jungle_lianes-chimpanzes',
    'joie_savane_balade-matriarche-suricates',
    'joie_sahara_oasis-baignade-glissade',
    'joie_foret_pluie-de-feuilles_avec-licorne',
  ]),
];

/**
 * Pictos qu'un écran sait déjà montrer mais qui restent à peindre
 * (`data/gl/medias-table/ICONES_A_FAIRE.md`) : le contrôle ne les réclame pas ; une fois
 * téléversés, ils sont « Utilisés ». S'y ajoutent les icônes des sorts, `icone_sort_<code>`.
 */
const PICTOS_A_PEINDRE = [
  ...['coeur', 'page', 'de', 'regard', 'lune', 'sablier', 'plume', 'loupe', 'cloche', 'piste'],
  ...['discuter', 'glossaire', 'journal', 'lexique', 'regard_proche', 'regard_loin'],
  ...['son', 'son_coupe'],
].map((nom) => `icone_${nom}`);

const CLES = new Set([...TABLE_DE_JEU_IMAGE_KEYS.map((row) => row.slug), ...PICTOS_A_PEINDRE]);

/** Un écran demande-t-il cette clé stable (sans le préfixe `GL_`) ? */
function estImageDesEcrans(stableKey) {
  const cle = String(stableKey || '');
  return CLES.has(cle) || cle.startsWith('icone_sort_');
}

module.exports = { TABLE_DE_JEU_IMAGE_KEYS, estImageDesEcrans };
