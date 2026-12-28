import { useMemo } from 'react';
import { elsewhereText } from '../../shared/food-web/foodWebGraphModel.js';
import { describeRow, groupRowsByType } from '../../shared/food-web/foodWebRows.js';
import { interactionTypeLabelSimple } from '../../shared/enums/biodivEnums.js';
import { edgeStyleForType } from '../../shared/foodWebEdgeStyle.js';
import '../styles/gl-food-web.css';

/** « vit ailleurs : Landes » d'une espèce d'un autre biome, sinon chaîne vide. */
export function mentionAilleurs(bout) {
  if (!bout?.outOfScope) return '';
  return elsewhereText(bout.elsewhere) ?? 'hors de ce biome';
}

/** Un lien vers le milieu, sans espèce en face : « Vautour fauve mange des animaux morts ». */
function phraseDuMilieu(row) {
  const { tail, head } = describeRow(row);
  const espece = tail.id == null ? head : tail;
  const verbe = interactionTypeLabelSimple(row.interaction_type, { withScientific: false });
  return { espece, verbe };
}

/** Phrase d'un lien, dans le sens de la flèche : « Zèbre est mangée par Lion ». */
export function phraseDuLien(row) {
  if (row.to_id == null) {
    const { espece, verbe } = phraseDuMilieu(row);
    return `${espece.name} ${verbe}`;
  }
  const { tail, head, relation } = describeRow(row);
  return `${tail.name} ${relation} ${head.name}`;
}

function Espece({ bout, onOpen, ouvrables }) {
  const ailleurs = mentionAilleurs(bout);
  const nom = `${bout.emoji ? `${bout.emoji} ` : ''}${bout.name}`;
  return (
    <span className={`gl-food-web-liste__espece${ailleurs ? ' est-ailleurs' : ''}`}>
      {bout.id == null || (ouvrables && !ouvrables.has(Number(bout.id))) ? (
        <span className="gl-food-web-liste__nom">{nom}</span>
      ) : (
        <button type="button" onClick={() => onOpen?.(bout.id)}>
          {nom}
        </button>
      )}
      {ailleurs ? <small>{ailleurs}</small> : null}
    </span>
  );
}

/**
 * Le réseau en liste, un groupe par relation : la même chose que le graphe, à lire.
 * `ouvrables` : identifiants des espèces dont la fiche s'ouvre ici ; les autres restent du texte.
 */
export function GLFoodWebListe({
  items,
  typeLabel,
  onOpenPlant,
  ouvrables,
  onSelectEdge,
  selectedEdgeId,
}) {
  const groupes = useMemo(() => groupRowsByType(items), [items]);
  if (groupes.length === 0) return <p className="gl-hint">Aucune relation à montrer.</p>;
  return (
    <div className="gl-food-web-liste">
      {groupes.map(([type, rows]) => (
        <section key={type} style={{ '--relation': edgeStyleForType(type).color }}>
          <h3>{typeLabel(type)}</h3>
          <ul>
            {rows.map((row) => {
              const { tail, head, relation, symmetric } = describeRow(row);
              const milieu = row.to_id == null ? phraseDuMilieu(row) : null;
              const choisi = Number(selectedEdgeId) === Number(row.id);
              return (
                <li key={row.id} className={choisi ? 'est-choisi' : undefined}>
                  <div className="gl-food-web-liste__lien">
                    <Espece
                      bout={milieu ? milieu.espece : tail}
                      onOpen={onOpenPlant}
                      ouvrables={ouvrables}
                    />
                    <button
                      type="button"
                      className="gl-food-web-liste__relation"
                      aria-pressed={choisi}
                      onClick={() => onSelectEdge?.(choisi ? null : row.id)}
                    >
                      <span>{milieu ? milieu.verbe : relation}</span>{' '}
                      {milieu ? null : <span aria-hidden="true">{symmetric ? '↔' : '→'}</span>}
                    </button>
                    {milieu ? null : (
                      <Espece bout={head} onOpen={onOpenPlant} ouvrables={ouvrables} />
                    )}
                  </div>
                  {row.description ? <p className="gl-hint">{row.description}</p> : null}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
