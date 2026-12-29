import { GLLoreGlossaryMarkdown } from '../GLLoreGlossaryMarkdown.jsx';
import { GLGlossaryMarkdown } from '../GLGlossaryMarkdown.jsx';
import { GLFeuilletIllustration } from '../GLFeuilletIllustration.jsx';
import { GLSignatureDeSelene, classeDuTitreDeSelene } from '../GLMainDeSelene.jsx';

/**
 * Aperçu « comme le joueur le verra » d'un feuillet, en lecture seule, à afficher
 * à côté du formulaire d'édition admin. Miroir du reader joueur (GLSeleneCarnetView)
 * sans progression ni boutons : illustration, titre, incipit, corps, signature, ancrage
 * scientifique. Titre et signature de la main de Sélène, comme sur la feuille (`DEC-202`).
 *
 * @param {{ form: {
 *   feuillet_code?: string, titre?: string, incipit?: string, idee_cle?: string,
 *   texte_accessible?: string, texte?: string, ancrage_scientifique?: string,
 *   image_url?: string, image_coupe_url?: string, signature?: string,
 * } }} props
 */
export function GLFeuilletReaderPreview({ form }) {
  // Aucun contenu exploitable : on invite simplement à remplir le formulaire.
  if (!form || (!form.titre && !form.texte && !form.texte_accessible)) {
    return <p className="gl-hint">Aperçu vide — renseignez le contenu.</p>;
  }

  // Corps : l'élève lit le texte de Sélène (DEC-172) ; le résumé ne sert que s'il manque.
  const body = form.texte || form.texte_accessible;
  // Le résumé n'est pas d'elle : ni écriture, ni signature.
  const page = form.texte
    ? { feuilletCode: form.feuillet_code, titre: form.titre, signature: form.signature }
    : null;

  return (
    <div className="gl-selene-carnet__reader gl-feuillet-preview">
      <GLFeuilletIllustration
        feuilletCode={form.feuillet_code || null}
        fallbackUrl={form.image_url}
        figureClassName="gl-selene-carnet__illu"
      />
      <h3 className={classeDuTitreDeSelene(page) || undefined}>{form.titre}</h3>
      {form.incipit ? <p className="gl-selene-carnet__incipit">{form.incipit}</p> : null}
      {body ? (
        <GLLoreGlossaryMarkdown
          markdown={body}
          loreGlossaryItems={[]}
          onOpenLoreTerm={undefined}
          className="gl-selene-carnet__text"
        />
      ) : null}
      {body ? <GLSignatureDeSelene page={page} /> : null}
      {form.ancrage_scientifique ? (
        <aside className="gl-selene-carnet__science">
          <h4>Ancrage scientifique</h4>
          <GLGlossaryMarkdown markdown={form.ancrage_scientifique} glossaryItems={[]} />
        </aside>
      ) : null}
    </div>
  );
}
