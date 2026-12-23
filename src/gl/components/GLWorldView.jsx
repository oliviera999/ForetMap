import { GLContentPage } from './GLContentPage.jsx';
import { brandText } from '../../shared/brand/brandText.js';

export function GLWorldView({
  auth,
  brandSlots,
  onNavigateTab,
  glossaryLinkItems = [],
  onOpenGlossaryTerm,
}) {
  return (
    <GLContentPage
      slug="world"
      fallbackTitle={brandText('Le monde de {gl}', 'Le monde du jeu')}
      auth={auth}
      brandSlots={brandSlots}
      onNavigateTab={onNavigateTab}
      glossaryLinkItems={glossaryLinkItems}
      onOpenGlossaryTerm={onOpenGlossaryTerm}
    />
  );
}
