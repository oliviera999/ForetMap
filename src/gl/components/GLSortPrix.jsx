import { GLGemme } from './GLGemme.jsx';
import { GLPicto, GL_PICTOS } from './GLPicto.jsx';

const entier = (v) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.trunc(n) : 0;
};

/**
 * Le prix d'un sort, tel que l'écran le dit (`DEC-115`, lot compte-2). Fonction pure.
 *
 * En « Tenir à deux » (`tenir_v2`), le prix vient de `cout`, **jamais** de `cout_total_eq` (texte
 * libre de l'ancien grimoire, resté faux pour Progression jusqu'au 08/12/2026). Un sort à pas
 * libre (`effet_public.type = 'move_delta'` et `pas_libre`) se paie **à la case**.
 *
 * Accepte les trois formes servies : une ligne de `game.chapter_spells` (`tenir_v2`, `cout`,
 * `effet_public`), un sort de `GET …/tenir/sorts` (`coutParCase`, `effetPublic`, `offerte`) et
 * une fiche de l'ancien grimoire (`cout_total_eq`, `cout_gemmes`, `cout_coeurs`).
 *
 * @param {object|null} sort
 * @param {{ tenir?: boolean }} [options] `tenir` : la liste est celle d'une partie « Tenir »
 * @returns {null|{ parCase: number }|{ gemmes: number, coeurs?: number }|{ texte: string }}
 */
export function prixDuSort(sort, { tenir = false } = {}) {
  if (!sort || typeof sort !== 'object') return null;
  const enTenir = tenir || sort.tenir_v2 === true || Number(sort.tenir_v2) === 1;
  if (enTenir) {
    if (sort.offerte) return null;
    const effet = sort.effet_public || sort.effetPublic || null;
    const libre = !!effet && String(effet.type || '') === 'move_delta' && effet.pas_libre === true;
    if (libre || sort.coutParCase != null) {
      return { parCase: entier(sort.coutParCase ?? effet?.cout_par_case) || 1 };
    }
    const cout = entier(sort.cout);
    return cout ? { gemmes: cout } : null;
  }
  const texte = String(sort.cout_total_eq || '').trim();
  if (texte) return { texte };
  const gemmes = entier(sort.cout_gemmes);
  const coeurs = entier(sort.cout_coeurs);
  return gemmes || coeurs ? { gemmes, coeurs } : null;
}

const mot = (n, singulier) => `${singulier}${n > 1 ? 's' : ''}`;

/**
 * Le prix d'un sort à l'écran : « 2 » + la gemme (`GLGemme`, `DEC-114`), ou « 2 » + la gemme +
 * « par case » pour un sort à pas libre. La gemme est décorative : le mot « gemmes » est dit aux
 * lecteurs d'écran par un texte masqué. Rien n'est rendu pour un sort sans prix.
 *
 * @param {object} props
 * @param {object|null} props.sort voir `prixDuSort`
 * @param {boolean} [props.tenir]
 * @param {string} [props.className]
 */
export function GLSortPrix({ sort, tenir = false, className = '' }) {
  const prix = prixDuSort(sort, { tenir });
  if (!prix) return null;
  const classes = `gl-sort-prix${className ? ` ${className}` : ''}`;
  if (prix.texte) {
    return (
      <span className={classes} data-testid="gl-sort-prix">
        {prix.texte}
      </span>
    );
  }
  const n = prix.parCase ?? prix.gemmes;
  return (
    <span className={classes} data-testid="gl-sort-prix">
      {n ? (
        <>
          {n} <GLGemme />
          <span className="gl-visually-hidden"> {mot(n, 'gemme')}</span>
        </>
      ) : null}
      {prix.parCase ? ' par case' : null}
      {prix.coeurs ? (
        <>
          {n ? ' ' : ''}
          {prix.coeurs} <GLPicto {...GL_PICTOS.coeur} />
          <span className="gl-visually-hidden"> {mot(prix.coeurs, 'cœur')}</span>
        </>
      ) : null}
    </span>
  );
}
