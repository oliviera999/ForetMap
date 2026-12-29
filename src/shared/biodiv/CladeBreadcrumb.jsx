import { useEffect, useId, useState } from 'react';

/**
 * Fil « Êtres vivants › … » d'une fiche, commun à ForetMap et G&L (T27) : les groupes emboîtés,
 * du plus large au plus précis, et le caractère que partagent les membres de chacun.
 *
 * Deux façons de lire ce caractère : `title` au survol (ForetMap), ou un bouton par groupe qui
 * l'écrit sous le fil (`avecBoutons`, G&L), utilisable au clavier et au toucher.
 *
 * @param {object} props
 * @param {string|null} props.cle ce que `loadPath` sait lire (groupe ou espèce) ; vide : rien
 * @param {(cle: string, reduit: boolean) => Promise<{ path: object[], collapsed?: boolean }>} props.loadPath
 *   transport du produit ; référence stable (définie hors du composant)
 * @param {boolean} [props.reduit] demande l'arbre réduit du collège
 * @param {boolean} [props.depliable] avec `reduit`, offre « Pour aller plus loin »
 * @param {boolean} [props.avecBoutons]
 * @param {string} props.classe préfixe des classes CSS du produit
 * @param {string} [props.classeBouton] classes du bouton « Pour aller plus loin »
 * @param {import('react').ReactNode} [props.entete] titre, rendu seulement si le fil existe
 * @param {string} [props.label] nom du fil pour les lecteurs d'écran
 */
export function CladeBreadcrumb({
  cle,
  loadPath,
  reduit = false,
  depliable = true,
  avecBoutons = false,
  classe,
  classeBouton = '',
  entete = null,
  label = 'Classification',
}) {
  const [complet, setComplet] = useState(false);
  const filReduit = reduit && !complet;
  const [path, setPath] = useState([]);
  const [collapsed, setCollapsed] = useState(false);
  const [ouvert, setOuvert] = useState(null);
  const idCaractere = useId();

  useEffect(() => {
    setOuvert(null);
    if (!cle) {
      setPath([]);
      setCollapsed(false);
      return undefined;
    }
    let cancelled = false;
    loadPath(cle, filReduit)
      .then((data) => {
        if (cancelled) return;
        setPath(Array.isArray(data?.path) ? data.path : []);
        setCollapsed(Boolean(data?.collapsed));
      })
      .catch(() => {
        if (cancelled) return;
        setPath([]);
        setCollapsed(false);
      });
    return () => {
      cancelled = true;
    };
  }, [cle, filReduit, loadPath]);

  // Le bouton reste offert dès que le fil a été réduit une fois (retour possible).
  const basculable = depliable && reduit && (collapsed || complet);

  if (!cle || (path.length === 0 && !basculable)) return null;

  const groupeOuvert = avecBoutons ? path.find((node) => node.id === ouvert) : null;

  return (
    <nav className={classe} aria-label={label}>
      {entete}
      {path.length > 0 ? (
        <ol className={`${classe}__list`}>
          {path.map((node, index) => (
            <li key={node.id} className={`${classe}__item`}>
              {index > 0 ? (
                <span className={`${classe}__sep`} aria-hidden="true">
                  ›
                </span>
              ) : null}
              {avecBoutons && node.shared_attribute ? (
                <button
                  type="button"
                  className={`${classe}__name`}
                  aria-expanded={ouvert === node.id}
                  aria-controls={idCaractere}
                  onClick={() => setOuvert((v) => (v === node.id ? null : node.id))}
                >
                  {node.name}
                </button>
              ) : (
                <span className={`${classe}__name`} title={node.shared_attribute || undefined}>
                  {node.name}
                </span>
              )}
            </li>
          ))}
        </ol>
      ) : null}
      {avecBoutons ? (
        <p id={idCaractere} className={`${classe}__caractere`} aria-live="polite">
          {groupeOuvert ? (
            <>
              <strong>{groupeOuvert.name}</strong> : {groupeOuvert.shared_attribute}
            </>
          ) : null}
        </p>
      ) : null}
      {basculable ? (
        <button
          type="button"
          className={classeBouton}
          aria-pressed={complet}
          onClick={() => setComplet((v) => !v)}
        >
          {complet ? 'Revenir aux grands groupes' : 'Pour aller plus loin'}
        </button>
      ) : null}
    </nav>
  );
}
