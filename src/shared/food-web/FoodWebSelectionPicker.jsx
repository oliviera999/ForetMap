import { useId } from 'react';
import { IconClose } from '../icons.jsx';
import { joinClassNames } from '../utils/classNames.js';
import { SELECTION_DEPTH_LABELS, selectionDepthChoices } from './foodWebSelectionModel.js';
import { SELECTION_CLASSES, SELECTION_TEXTS } from './foodWebSelectionLook.js';
import './foodWebView.css';

/*
 * Choix d'espèces du réseau trophique, commun à ForetMap et à G&L. Chaque produit donne ses
 * classes (`classes`) et ses phrases (`texts`) ; sans elles, celles de ForetMap.
 */

/** Puce à bascule d'une espèce candidate : un clic ajoute ou retire. */
function CandidateChip({ species, selected, onToggle, classes, texts }) {
  const notes = [
    species.outOfScope ? texts.outside : '',
    species.links === 0 ? texts.noRelation : '',
  ].filter(Boolean);
  return (
    <li>
      <button
        type="button"
        className={joinClassNames(
          classes.chip,
          species.featured && classes.chipFeatured,
          species.outOfScope && classes.chipOutside,
          selected && classes.active,
        )}
        aria-pressed={selected}
        onClick={() => onToggle(species.id)}
      >
        {species.emoji ? <span aria-hidden="true">{species.emoji} </span> : null}
        {species.name}
        {notes.length ? <span className={classes.chipNote}> — {notes.join(', ')}</span> : null}
      </button>
    </li>
  );
}

function CandidateList({ list, sel, label, classes, texts }) {
  if (!list.length) return null;
  return (
    <ul className={classes.list} aria-label={label}>
      {list.map((s) => (
        <CandidateChip
          key={s.id}
          species={s}
          selected={sel.has(s.id)}
          onToggle={sel.toggle}
          classes={classes}
          texts={texts}
        />
      ))}
    </ul>
  );
}

/** Champ de recherche partagé par le choix initial et la barre (« Ajouter une espèce »). */
function SelectionSearch({ sel, label, classes }) {
  const id = useId();
  return (
    <label className={classes.search} htmlFor={id}>
      <span>{label}</span>
      <input
        id={id}
        type="search"
        className={classes.input}
        value={sel.query}
        onChange={(e) => sel.setQuery(e.target.value)}
        placeholder="Nom de l’espèce"
        autoComplete="off"
      />
    </label>
  );
}

/**
 * Choix initial du réseau « collège » (chantier collège du 22/11/2026, lot 2 ; remplace
 * l'espèce de départ unique) : puces à bascule — un clic ajoute ou retire —, espèces phares
 * d'abord, puis recherche. Rendu tant que la sélection est vide.
 *
 * @param {{ sel: ReturnType<typeof import('./useFoodWebSelection.js').useFoodWebSelection>,
 *   notice?: import('react').ReactNode, classes?: typeof SELECTION_CLASSES,
 *   texts?: typeof SELECTION_TEXTS }} props
 */
export function FoodWebSelectionPicker({
  sel,
  notice = null,
  classes = SELECTION_CLASSES,
  texts = SELECTION_TEXTS,
}) {
  const look = { classes, texts };
  const titleId = useId();
  const { featured, others, query, candidates } = sel;
  return (
    <section className={classes.picker} aria-labelledby={titleId}>
      <h3 id={titleId} className={classes.title}>
        {texts.title}
      </h3>
      <p className={classes.hint}>{texts.intro}</p>
      {notice}
      {candidates.length === 0 ? (
        <p className={classes.hint}>{texts.empty}</p>
      ) : (
        <>
          {featured.length > 0 ? (
            <>
              <h4 className={classes.subtitle}>{texts.featured}</h4>
              <CandidateList list={featured} sel={sel} label={texts.featured} {...look} />
            </>
          ) : null}
          <SelectionSearch sel={sel} label="Chercher une espèce" classes={classes} />
          {others.length > 0 ? (
            <CandidateList list={others} sel={sel} label="Autres espèces" {...look} />
          ) : query ? (
            <p className={classes.hint}>Aucune espèce ne correspond à cette recherche.</p>
          ) : null}
        </>
      )}
    </section>
  );
}

/**
 * Barre de sélection au-dessus du graphe et de la liste : une puce par espèce (bouton
 * « Retirer » accessible), « Tout retirer », « Ajouter une espèce » (même recherche) et la
 * profondeur. Le graphe se recompose à chaque changement, sans bouton « Valider ».
 *
 * @param {{ sel: ReturnType<typeof import('./useFoodWebSelection.js').useFoodWebSelection>,
 *   speciesOf: (id: number) => { name: string, emoji: string }, extra?: import('react').ReactNode,
 *   classes?: typeof SELECTION_CLASSES, texts?: typeof SELECTION_TEXTS }} props
 */
export function FoodWebSelectionBar({
  sel,
  speciesOf,
  extra = null,
  classes = SELECTION_CLASSES,
  texts = SELECTION_TEXTS,
}) {
  const choices = selectionDepthChoices(sel.selection.length);
  const matches = sel.query ? [...sel.featured, ...sel.others].slice(0, 8) : [];
  return (
    <div className={classes.bar}>
      <div className={classes.barRow} role="group" aria-label="Ma sélection">
        <span className={classes.barLabel}>Ma sélection :</span>
        <ul className={classes.list}>
          {sel.selection.map((id) => {
            const sp = speciesOf(id);
            const name = sp.name || 'Espèce';
            return (
              <li key={id} className={classes.selected}>
                {sp.emoji ? <span aria-hidden="true">{sp.emoji} </span> : null}
                <span>{name}</span>
                <button
                  type="button"
                  className={classes.remove}
                  onClick={() => sel.remove(id)}
                  aria-label={`Retirer ${name} de la sélection`}
                  title={`Retirer ${name}`}
                >
                  <IconClose size={12} />
                </button>
              </li>
            );
          })}
        </ul>
        <button type="button" className={classes.button} onClick={sel.clear}>
          Tout retirer
        </button>
        {extra}
      </div>
      <div className={classes.barRow} role="group" aria-label="Étendue du réseau">
        {choices.map((d) => (
          <button
            key={d}
            type="button"
            className={joinClassNames(classes.chip, sel.depth === d && classes.active)}
            aria-pressed={sel.depth === d}
            onClick={() => sel.setDepth(d)}
          >
            {SELECTION_DEPTH_LABELS[d]}
          </button>
        ))}
      </div>
      <div className={classes.barRow}>
        <SelectionSearch sel={sel} label="Ajouter une espèce" classes={classes} />
        {sel.query ? (
          matches.length ? (
            <CandidateList
              list={matches}
              sel={sel}
              label="Espèces trouvées"
              classes={classes}
              texts={texts}
            />
          ) : (
            <p className={classes.hint}>Aucune espèce ne correspond à cette recherche.</p>
          )
        ) : null}
      </div>
    </div>
  );
}

/**
 * Espèces de la sélection sans lien montré : on le **dit** (jamais de graphe vide muet).
 * - `absent` : aucune relation enregistrée dans cette carte ou cette zone ;
 * - `hidden` : des relations existent, hors de ce cadrage ou réservées au cycle 4.
 *
 * @param {{ statuses: { id: number, name: string, status: string }[],
 *   extra?: import('react').ReactNode, classes?: typeof SELECTION_CLASSES,
 *   texts?: typeof SELECTION_TEXTS }} props
 */
export function FoodWebSelectionNotice({
  statuses,
  extra = null,
  classes = SELECTION_CLASSES,
  texts = SELECTION_TEXTS,
}) {
  if (!statuses.length) return null;
  const names = (list) => list.map((s) => (s.name ? `« ${s.name} »` : 'cette espèce')).join(', ');
  const hidden = statuses.filter((s) => s.status === 'hidden');
  const absent = statuses.filter((s) => s.status === 'absent');
  const alone = statuses.length === 1 && absent.length === 1;
  return (
    <p className={classes.notice} role="status">
      {alone ? <>{texts.absentAlone(absent[0].name)} </> : null}
      {!alone && absent.length ? <>{texts.absent(names(absent))} </> : null}
      {hidden.length ? <>{texts.hidden(names(hidden))} </> : null}
      {extra}
    </p>
  );
}
