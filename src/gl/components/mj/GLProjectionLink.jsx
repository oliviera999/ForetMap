import { useState } from 'react';
import { GLButton } from '../ui/GLButton.jsx';
import { absoluteClassLinkUrl } from '../../utils/glTeamSession.js';
import { copyTextToClipboard } from '../../../shared/platform/clipboardText.js';

/**
 * Lien de projection (« Tenir à deux », écran du tour) : un vrai lien qui ouvre la projection
 * dans un nouvel onglet, l'adresse complète (tronquée à l'écran, entière au survol) et « Copier
 * le lien » pour l'ouvrir sur un autre poste.
 *
 * Le serveur sert une adresse relative (`gl.html?projection=<jeton>`) : le jeton, un JWT d'un
 * seul tenant, débordait du bandeau du tour quand l'adresse était affichée en texte brut.
 */
export function GLProjectionLink({ url }) {
  const absolu = absoluteClassLinkUrl(url);
  // Le retour de la copie vaut pour une adresse : un nouveau lien l'efface.
  const [copie, setCopie] = useState({ pour: '', texte: '' });

  if (!url) return null;

  const copier = async () => {
    const ok = await copyTextToClipboard(absolu);
    setCopie({
      pour: absolu,
      texte: ok ? 'Lien copié.' : 'Copie impossible : sélectionnez l’adresse.',
    });
  };

  return (
    <div className="gl-projection-link" data-testid="gl-projection-link">
      <span className="gl-projection-link__libelle">Projection (12 h) :</span>
      <a
        className="gl-btn gl-btn--secondary gl-projection-link__ouvrir"
        href={absolu}
        target="_blank"
        rel="noopener noreferrer"
        data-testid="gl-projection-link-ouvrir"
      >
        Ouvrir la projection
      </a>
      <GLButton
        type="button"
        variant="ghost"
        onClick={copier}
        data-testid="gl-projection-link-copier"
      >
        Copier le lien
      </GLButton>
      <code className="gl-projection-link__url" title={absolu} data-testid="gl-projection-link-url">
        {absolu}
      </code>
      {copie.pour === absolu && copie.texte ? (
        <span className="gl-hint gl-projection-link__retour" role="status">
          {copie.texte}
        </span>
      ) : null}
    </div>
  );
}
