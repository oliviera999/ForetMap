import { useIconePeinte } from './GLIconePeinte.jsx';

/**
 * Les pictos peints d'un écran d'élève (`DEC-164`, lot icones-1) : une clé de la médiathèque
 * (`GL_icone_…`) et l'émoji de repli, celui qui s'affichait avant. Tant que l'image n'est pas
 * dans la médiathèque, l'émoji reste (décision 38 : le code ne dépend d'aucune image).
 *
 * La liste des images à peindre est `data/gl/medias-table/ICONES_A_FAIRE.md` : une clé ajoutée
 * ici s'y ajoute (un test le vérifie).
 */
export const GL_PICTOS = Object.freeze({
  coeur: Object.freeze({ cle: 'GL_icone_coeur', repli: '❤️' }),
  page: Object.freeze({ cle: 'GL_icone_page', repli: '📜' }),
  sort: Object.freeze({ cle: 'GL_icone_grimoire', repli: '✨' }),
  de: Object.freeze({ cle: 'GL_icone_de', repli: '🎲' }),
  regard: Object.freeze({ cle: 'GL_icone_regard', repli: '👀' }),
  camp: Object.freeze({ cle: 'GL_icone_camp', repli: '⛺' }),
  lune: Object.freeze({ cle: 'GL_icone_lune', repli: '🌙' }),
  sablier: Object.freeze({ cle: 'GL_icone_sablier', repli: '⏳' }),
  voile: Object.freeze({ cle: 'GL_icone_voile', repli: '🌫️' }),
  plume: Object.freeze({ cle: 'GL_icone_plume', repli: '🪶' }),
  loupe: Object.freeze({ cle: 'GL_icone_loupe', repli: '🔍' }),
  cloche: Object.freeze({ cle: 'GL_icone_cloche', repli: '🔔' }),
  piste: Object.freeze({ cle: 'GL_icone_piste', repli: '💡' }),
  discuter: Object.freeze({ cle: 'GL_icone_discuter', repli: '💬' }),
  espece: Object.freeze({ cle: 'GL_icone_nature', repli: '🦋' }),
  glossaire: Object.freeze({ cle: 'GL_icone_glossaire', repli: '📚' }),
  carnet: Object.freeze({ cle: 'GL_icone_carnet', repli: '📒' }),
  journal: Object.freeze({ cle: 'GL_icone_journal', repli: '📔' }),
  lexique: Object.freeze({ cle: 'GL_icone_lexique', repli: '📜' }),
  chemin: Object.freeze({ cle: 'GL_icone_chemin', repli: '🗺️' }),
  tutoriel: Object.freeze({ cle: 'GL_icone_tutoriel', repli: '🎓' }),
  regardProche: Object.freeze({ cle: 'GL_icone_regard_proche', repli: '🍄' }),
  regardLoin: Object.freeze({ cle: 'GL_icone_regard_loin', repli: '🦄' }),
  son: Object.freeze({ cle: 'GL_icone_son', repli: '🔊' }),
  sonCoupe: Object.freeze({ cle: 'GL_icone_son_coupe', repli: '🔇' }),
});

/** Préfixe des icônes des sorts : `GL_icone_sort_<code du sort>` (`GL_icone_sort_SL037`). */
export const GL_PICTO_SORT_PREFIXE = 'GL_icone_sort_';

/** Clé de médiathèque de l'icône d'un sort, ou `null` sans code. */
export function cleIconeSort(code) {
  const c = String(code ?? '').trim();
  return c ? `${GL_PICTO_SORT_PREFIXE}${c}` : null;
}

/**
 * Un picto d'élève : l'image peinte si la clé se résout dans la médiathèque, sinon l'émoji de
 * repli, sinon rien.
 *
 * `nom` : à donner seulement quand aucun texte ne suit le picto (il devient alors son nom
 * lisible, `alt` de l'image) ; sans `nom`, le picto est décoratif (`alt=""`, `aria-hidden`).
 *
 * La taille suit le texte (`1.2em` par défaut, variable `--gl-picto-cote`, style dans
 * `gl-theme.css` près de la gemme).
 *
 * @param {object} props
 * @param {string|null} props.cle clé de médiathèque (`GL_icone_…`)
 * @param {string} [props.repli] émoji montré tant que l'image manque
 * @param {string} [props.nom] nom lisible, quand aucun texte ne suit
 * @param {string|number} [props.taille='1.2em'] côté de l'image (un nombre vaut des pixels)
 * @param {string} [props.className]
 * @param {string} [props.testId]
 */
export function GLPicto({
  cle,
  repli = '',
  nom = '',
  taille = '1.2em',
  className = '',
  testId = undefined,
}) {
  const url = useIconePeinte(cle);
  const libelle = String(nom || '').trim();
  const classes = `gl-picto${className ? ` ${className}` : ''}`;
  if (url) {
    const cote = typeof taille === 'number' ? `${taille}px` : taille;
    return (
      <img
        src={url}
        alt={libelle}
        aria-hidden={libelle ? undefined : 'true'}
        decoding="async"
        draggable={false}
        className={`${classes} gl-picto--peint`}
        data-picto={cle || undefined}
        data-testid={testId}
        style={{ '--gl-picto-cote': cote }}
      />
    );
  }
  if (!repli) return null;
  return (
    <span
      className={`${classes} gl-picto--repli foretmap-emoji-text-mixed`}
      aria-hidden={libelle ? undefined : 'true'}
      role={libelle ? 'img' : undefined}
      aria-label={libelle || undefined}
      data-picto={cle || undefined}
      data-testid={testId}
    >
      {repli}
    </span>
  );
}

/**
 * L'icône d'un sort (`GL_icone_sort_<code>`) : son image peinte si elle existe, sinon l'émoji
 * du sort (catalogue `gl_spells.emoji`), sinon `repli` (✨ ; 🏅 pour le but de l'année).
 *
 * @param {object} props
 * @param {{ code?: string, spell_code?: string, emoji?: string }|null} props.sort
 */
export function GLPictoSort({ sort, repli = GL_PICTOS.sort.repli, ...rest }) {
  const code = sort?.code ?? sort?.spell_code ?? sort?.spellCode ?? null;
  return <GLPicto cle={cleIconeSort(code)} repli={sort?.emoji || repli} {...rest} />;
}
