import { DialogShell } from '../../shared/components/DialogShell.jsx';
import { MascotSpeaker } from '../../shared/components/MascotSpeaker.jsx';
import { GL_COMPRENDRE_LABEL } from '../constants/app-runtime.js';
import { GLButton } from './ui/GLButton.jsx';
import { GLWorldView } from './GLWorldView.jsx';
import { GLRulesView } from './GLRulesView.jsx';
import { GLLoreGlossaryView } from './GLLoreGlossaryView.jsx';
import { GLSousOnglets, panneauDeSousOnglet } from './GLSousOnglets.jsx';

/** Identifiant de regroupement des pages de « Comprendre le jeu » (ancres, identifiants DOM). */
export const GL_COMPRENDRE_GROUPE = 'comprendre';

/**
 * « Comprendre le jeu » (lot ecrans-8) — ce qu'ouvre le bouton du dock, à la place du « ? » :
 * l'aide de l'écran affiché quand il en a une, puis cinq entrées — « Le monde », « Les règles »,
 * « Le lexique du voyage », « Revoir l'intro », « Refaire la visite d'Olu ».
 *
 * Une entrée fermée est **absente**, jamais grisée : un module éteint retire sa page de
 * `pages` ; `onRevoirIntro` et `onRefaireVisite` valent `null` quand il n'y a rien à rejouer.
 */
export function GLComprendrePanel({
  open,
  onClose,
  aide = null,
  pages = [],
  onOuvrirPage,
  onRevoirIntro = null,
  onRefaireVisite = null,
  narrator = null,
}) {
  if (!open) return null;
  const fermerPuis = (geste) => () => {
    onClose?.();
    geste?.();
  };
  return (
    <DialogShell
      open={open}
      onClose={onClose}
      overlayClassName="fm-modal-overlay gl-help-dialog-overlay"
      dialogClassName="fm-help-dock-dialog gl-help-dialog gl-comprendre fade-in"
      ariaLabel={GL_COMPRENDRE_LABEL}
      showCloseButton
      closeButtonLabel="Fermer"
    >
      <h3 className="fm-help-dialog__title gl-help-dialog__title">
        {narrator ? (
          <MascotSpeaker
            className="fm-help-dialog__portrait gl-help-dialog__portrait"
            narrator={narrator}
            expression="neutre"
            size="face"
          />
        ) : null}
        <span>{GL_COMPRENDRE_LABEL}</span>
      </h3>
      {aide ? (
        <section className="gl-comprendre__aide" data-testid="gl-comprendre-aide">
          {aide.title ? <h4 className="gl-comprendre__aide-titre">{aide.title}</h4> : null}
          <div className="fm-help-dialog__body gl-help-dialog__body">{aide.body}</div>
        </section>
      ) : null}
      <ul className="gl-comprendre__entrees" data-testid="gl-comprendre-entrees">
        {pages.map((page) => (
          <li key={page.id}>
            <GLButton
              type="button"
              variant="secondary"
              className="gl-comprendre__entree"
              onClick={fermerPuis(() => onOuvrirPage?.(page.id))}
            >
              {page.label}
            </GLButton>
          </li>
        ))}
        {typeof onRevoirIntro === 'function' ? (
          <li>
            <GLButton
              type="button"
              variant="secondary"
              className="gl-comprendre__entree"
              onClick={fermerPuis(onRevoirIntro)}
            >
              Revoir l’intro
            </GLButton>
          </li>
        ) : null}
        {typeof onRefaireVisite === 'function' ? (
          <li>
            <GLButton
              type="button"
              variant="secondary"
              className="gl-comprendre__entree gl-help-dialog__tour-cta"
              onClick={fermerPuis(onRefaireVisite)}
            >
              Refaire la visite d’Olu
            </GLButton>
          </li>
        ) : null}
      </ul>
      <div className="fm-help-dialog__actions gl-help-dialog__actions">
        <GLButton type="button" variant="ghost" onClick={onClose}>
          Fermer
        </GLButton>
      </div>
    </DialogShell>
  );
}

/**
 * Les pages de « Comprendre le jeu » : le monde (l'introduction), les règles, le lexique du
 * voyage (filtré par monde côté serveur). Remplace l'onglet « Le monde G&L » : un élève y arrive
 * par le bouton du dock ; une session invitée garde son entrée « Le monde G&L », qui les montre.
 *
 * `subTabs` : les pages visibles pour cette session (`filterGlSubTabs`).
 */
export function GLComprendrePages({
  activeSubTab,
  onSubTabChange,
  subTabs = [],
  sansEmoji = false,
  auth,
  brandSlots,
  glossaryLinkItems = [],
  onNavigateTab,
  onOpenGlossaryTerm,
  loreGlossaryFocusCode,
  loreGlossaryPopoverCode,
  onOpenLoreGlossaryPopover,
  onLoreGlossaryFocusHandled,
}) {
  return (
    <div className="gl-comprendre-view fade-in">
      <GLSousOnglets
        groupe={GL_COMPRENDRE_GROUPE}
        data-gl-tour="subnav-comprendre"
        label={GL_COMPRENDRE_LABEL}
        subTabs={subTabs}
        activeSubTab={activeSubTab}
        onSubTabChange={onSubTabChange}
        sansEmoji={sansEmoji}
      />

      <div {...panneauDeSousOnglet(GL_COMPRENDRE_GROUPE, activeSubTab)}>
        {activeSubTab === 'world' ? (
          <GLWorldView
            auth={auth}
            brandSlots={brandSlots}
            onNavigateTab={onNavigateTab}
            glossaryLinkItems={glossaryLinkItems}
            onOpenGlossaryTerm={onOpenGlossaryTerm}
          />
        ) : null}
        {activeSubTab === 'rules' ? (
          <GLRulesView
            auth={auth}
            brandSlots={brandSlots}
            onNavigateTab={onNavigateTab}
            glossaryLinkItems={glossaryLinkItems}
            onOpenGlossaryTerm={onOpenGlossaryTerm}
          />
        ) : null}
        {activeSubTab === 'lore-glossary' ? (
          <GLLoreGlossaryView
            focusCode={loreGlossaryFocusCode}
            activeTermCode={loreGlossaryPopoverCode}
            onOpenPopover={onOpenLoreGlossaryPopover}
            onFocusHandled={onLoreGlossaryFocusHandled}
          />
        ) : null}
      </div>
    </div>
  );
}
