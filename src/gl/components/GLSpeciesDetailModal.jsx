import '../styles/gl-charte.css';
import { useCallback, useMemo, useState } from 'react';
import { FallbackImage } from '../../shared/components/FallbackImage.jsx';
import { GLGlossaryInlineText } from './GLGlossaryMarkdown.jsx';
import { DialogShell } from '../../shared/components/DialogShell.jsx';
import { GLDepart } from './GLDepart.jsx';
import {
  sectionsDeLaFicheGl,
  GL_SPECIES_TYPE_LABELS,
  GL_TAXON_RANK_LABELS,
  formatGlSpeciesFieldValue,
  getGlSpeciesFieldLabel,
  hasGlSpeciesFieldValue,
  isGlSpeciesUrlField,
  texteDuLienGlSpecies,
} from '../utils/glSpeciesFieldLabels.js';
import { mergeGlossaryLinkItems } from '../utils/glGlossaryAutolink.js';
import { glGlossaryDepthMax } from '../utils/glGlossaryDepth.js';
import { filterGlossaryItemsByDepth } from '../../shared/glossary/glossaryDepthCore.js';
import { GLButton } from './ui/GLButton.jsx';
import { GLLearningAcknowledgeButton } from './GLLearningAcknowledgeButton.jsx';
import { GLJournalImportButton } from './GLJournalImportButton.jsx';
import { GLFeuilletDiscoveryPopover } from './GLFeuilletDiscoveryPopover.jsx';
import { GLTracePassage } from './GLTracePassage.jsx';
import { GLSpeciesClades } from './GLSpeciesClades.jsx';
import { apiGL } from '../services/apiGL.js';
import { readGlDemoModeFromUrl } from '../utils/glDemoMode.js';

function SpeciesFieldValue({
  fieldKey,
  value,
  biomeNom,
  species,
  glossaryLinkItems,
  onOpenGlossaryTerm,
}) {
  const formatted = formatGlSpeciesFieldValue(fieldKey, value, { biomeNom });
  if (!formatted) return null;

  if (fieldKey === 'wikipedia_url') {
    const wikiTitle = formatGlSpeciesFieldValue('wikipedia_title', species?.wikipedia_title);
    const linkLabel = wikiTitle || 'Article Wikipedia';
    return (
      <a href={formatted} target="_blank" rel="noopener noreferrer">
        {linkLabel}
      </a>
    );
  }

  if (isGlSpeciesUrlField(fieldKey)) {
    return (
      <a href={formatted} target="_blank" rel="noopener noreferrer">
        {texteDuLienGlSpecies(fieldKey)}
      </a>
    );
  }

  return (
    <GLGlossaryInlineText
      text={formatted}
      glossaryItems={glossaryLinkItems}
      onOpenGlossaryTerm={onOpenGlossaryTerm}
    />
  );
}

function buildSpeciesDetailRows(
  species,
  fields,
  biomeNom,
  glossaryLinkItems,
  onOpenGlossaryTerm,
  lectureSeule = false,
  eleve = false,
) {
  return fields
    .map((key) => {
      if (key === 'wikipedia_title' && hasGlSpeciesFieldValue(species.wikipedia_url)) {
        return null;
      }
      // Lecture seule : aucun lien qui ferait quitter la feuille (Wikipédia, sources, licences).
      if (lectureSeule && (key === 'wikipedia_url' || isGlSpeciesUrlField(key))) return null;
      const value = species[key];
      if (!hasGlSpeciesFieldValue(value)) return null;
      return (
        <div key={key} className="gl-species-detail-modal__row">
          <dt>{getGlSpeciesFieldLabel(key, { eleve })}</dt>
          <dd>
            <SpeciesFieldValue
              fieldKey={key}
              value={value}
              biomeNom={biomeNom}
              species={species}
              glossaryLinkItems={glossaryLinkItems}
              onOpenGlossaryTerm={onOpenGlossaryTerm}
            />
          </dd>
        </div>
      );
    })
    .filter(Boolean);
}

function SpeciesDetailFieldsSection({
  title,
  species,
  fields,
  biomeNom,
  glossaryLinkItems,
  onOpenGlossaryTerm,
  lectureSeule = false,
  eleve = false,
}) {
  const rows = buildSpeciesDetailRows(
    species,
    fields,
    biomeNom,
    glossaryLinkItems,
    onOpenGlossaryTerm,
    lectureSeule,
    eleve,
  );
  if (rows.length === 0) return null;
  return (
    <section className="gl-species-detail-modal__section">
      <h3>{title}</h3>
      <dl className="gl-species-detail-modal__dl">{rows}</dl>
    </section>
  );
}

function SpeciesGlossarySection({ species, glossaryTerms, onOpenGlossaryTerm, glossaryLinkItems }) {
  const hasMotsCles = hasGlSpeciesFieldValue(species.mots_cles);
  if (glossaryTerms.length === 0 && !hasMotsCles) return null;
  return (
    <section className="gl-species-detail-modal__section">
      <h3>Les mots de la nature</h3>
      {glossaryTerms.length > 0 ? (
        <div className="gl-species-detail-modal__glossary">
          <p className="gl-species-detail-modal__glossary-label">Termes liés</p>
          <div className="gl-glossary-chips">
            {glossaryTerms.map((term) => (
              <button
                key={term.glossary_code}
                type="button"
                className="gl-glossary-chip"
                onClick={() => onOpenGlossaryTerm?.(term.glossary_code)}
              >
                {term.terme}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      {hasMotsCles ? (
        <dl className="gl-species-detail-modal__dl">
          <div className="gl-species-detail-modal__row">
            <dt>{getGlSpeciesFieldLabel('mots_cles')}</dt>
            <dd>
              <GLGlossaryInlineText
                text={String(species.mots_cles).trim()}
                glossaryItems={glossaryLinkItems}
                onOpenGlossaryTerm={onOpenGlossaryTerm}
              />
            </dd>
          </div>
        </dl>
      ) : null}
    </section>
  );
}

/**
 * @param {{
 *   species: Record<string, unknown> | null,
 *   biomeNom?: string,
 *   gameId?: number | null,
 *   loreCarnetEnabled?: boolean,
 *   onClose: () => void,
 *   onOpenGlossaryTerm?: (code: string) => void,
 *   glossaryLinkItems?: Array<{ glossary_code?: string, terme?: string, variantes?: string }>,
 *   lectureSeule?: boolean,
 *   staff?: boolean,
 * }} props
 *
 * `staff` : l'enseignant (MJ, admin) garde les sections « Jeu » et « Référence catalogue ».
 * Faux par défaut : un élève, une tablette d'équipe et la projection ne les voient pas
 * (DEC-128) ; un producteur ne montre pas de « Régime alimentaire ».
 *
 * `lectureSeule` : la fiche ouverte comme **piste** depuis l'écran d'équipe (« Tenir à deux »,
 * décision I2) — une feuille à lire, puis on revient au jeu. Ni bouton d'accusé (« J'ai lu »,
 * `DEC-118`), ni import au journal, ni terme cliquable, ni lien qui ferait quitter la feuille ;
 * un seul bouton, « Revenir au jeu ».
 */
export function GLSpeciesDetailModal({
  species,
  biomeNom = '',
  gameId = null,
  loreCarnetEnabled = false,
  onClose,
  onOpenGlossaryTerm,
  glossaryLinkItems = [],
  learningProgress,
  lectureSeule = false,
  staff = false,
}) {
  const [feuilletDiscovery, setFeuilletDiscovery] = useState(null);

  const acknowledgeBody = useMemo(() => {
    if (!loreCarnetEnabled || !gameId) return undefined;
    return { gameId: Number(gameId) };
  }, [gameId, loreCarnetEnabled]);

  const handleAcknowledged = useCallback(
    (data) => {
      const code = String(species?.species_code || '').trim();
      if (code) learningProgress?.markLocal?.('species', code);
      if (data?.feuilletRevealed) {
        setFeuilletDiscovery(data.feuilletRevealed);
      }
    },
    [learningProgress, species?.species_code],
  );

  const closeFeuilletDiscovery = useCallback(() => {
    setFeuilletDiscovery(null);
  }, []);

  const markFeuilletRead = useCallback(async () => {
    const code = feuilletDiscovery?.feuilletCode;
    if (!gameId || !code) return;
    try {
      await apiGL(
        `/api/gl/lore/games/${Number(gameId)}/feuillets/${encodeURIComponent(code)}/read`,
        'POST',
        {},
      );
    } catch (_) {
      /* lecture best-effort */
    }
  }, [feuilletDiscovery?.feuilletCode, gameId]);

  const glossaryTerms = Array.isArray(species?.glossaryTerms) ? species.glossaryTerms : [];
  // Lecture seule : aucun mot ne s'ouvre depuis la feuille (pas de terme cliquable). Un terme trop
  // difficile pour l'élève n'est pas souligné ; il reste ouvert par les « Termes liés ».
  const mergedGlossaryLinkItems = useMemo(
    () =>
      lectureSeule
        ? []
        : mergeGlossaryLinkItems(
            glossaryLinkItems,
            filterGlossaryItemsByDepth(glossaryTerms, glGlossaryDepthMax(staff)),
          ),
    [glossaryLinkItems, glossaryTerms, lectureSeule, staff],
  );

  if (!species) return null;

  const nomCommun = String(species.nom_commun || '').trim() || 'Espèce';
  const typeLabel = GL_SPECIES_TYPE_LABELS[species.type === 'flore' ? 'flore' : 'faune'] || '';
  const speciesCode = String(species.species_code || '').trim();
  // Borne : aucun lien vers l'extérieur, comme sur la tablette d'équipe (audit du 28/12/2026, D5).
  const surUneBorne = readGlDemoModeFromUrl().kiosk;
  const isLearned = learningProgress?.isSpeciesLearned?.(speciesCode) || !!species.learned;

  return (
    <>
      <DialogShell
        open={!!species}
        onClose={onClose}
        overlayClassName="fm-modal-overlay gl-species-detail-modal"
        dialogClassName={`fm-modal-panel animate-pop gl-species-detail-modal__body${
          hasGlSpeciesFieldValue(species.photo_url)
            ? ' gl-species-detail-modal__body--has-photo'
            : ''
        }`}
        ariaLabelledBy="gl-species-detail-title"
      >
        <div className="gl-species-detail-modal__fermer">
          {lectureSeule ? (
            <GLButton type="button" onClick={onClose} data-testid="gl-piste-revenir">
              Revenir au jeu
            </GLButton>
          ) : (
            <GLButton type="button" variant="secondary" onClick={onClose}>
              Revenir au jeu
            </GLButton>
          )}
        </div>
        <div className="gl-species-detail-modal__head">
          <div className="gl-species-detail-modal__head-text">
            <h2 id="gl-species-detail-title">{nomCommun}</h2>
            {hasGlSpeciesFieldValue(species.nom_scientifique) ? (
              <p className="gl-species-detail-modal__scientific">
                <em>{String(species.nom_scientifique).trim()}</em>
              </p>
            ) : null}
            <div className="gl-species-detail-modal__badges">
              {typeLabel ? (
                <span className="gl-species-detail-modal__badge">{typeLabel}</span>
              ) : null}
              {hasGlSpeciesFieldValue(species.groupe) ? (
                <span className="gl-species-detail-modal__badge">
                  {String(species.groupe).trim()}
                </span>
              ) : null}
              {hasGlSpeciesFieldValue(species.famille) ? (
                <span className="gl-species-detail-modal__badge">
                  {String(species.famille).trim()}
                </span>
              ) : null}
              {hasGlSpeciesFieldValue(species.taxon_rank) ? (
                <span className="gl-species-detail-modal__badge">
                  Rang :{' '}
                  {GL_TAXON_RANK_LABELS[String(species.taxon_rank).trim()] ||
                    String(species.taxon_rank).trim()}
                </span>
              ) : null}
            </div>
          </div>
          <div className="gl-species-detail-modal__head-actions">
            {speciesCode && learningProgress && !lectureSeule ? (
              <GLLearningAcknowledgeButton
                acknowledgePath={`/api/gl/learning/species/${encodeURIComponent(speciesCode)}`}
                requestBody={acknowledgeBody}
                resourceType="species"
                resourceRef={speciesCode}
                itemTitle={nomCommun}
                labelAction="J'ai lu"
                labelDone="✓ Lu"
                titleDone="Tu as confirmé avoir étudié cette espèce"
                confirmIntro={
                  <>
                    En validant, tu confirmes avoir étudié la fiche de{' '}
                    <strong>« {nomCommun} »</strong>.
                  </>
                }
                confirmCheckboxLabel="Je confirme avoir lu et compris cette fiche espèce."
                isDone={isLearned}
                onAcknowledged={handleAcknowledged}
              />
            ) : null}
            {speciesCode && learningProgress && !lectureSeule ? (
              <GLTracePassage type="species" reference={speciesCode} />
            ) : null}
            {speciesCode && !lectureSeule ? (
              <GLJournalImportButton
                resourceType="species"
                resourceRef={speciesCode}
                title={nomCommun}
                learned={isLearned}
              />
            ) : null}
          </div>
        </div>

        {hasGlSpeciesFieldValue(species.photo_url) ? (
          <figure className="gl-species-detail-modal__hero">
            <FallbackImage
              src={String(species.photo_url).trim()}
              thumbSrc={species.photo_locale || undefined}
              alt={nomCommun}
              loading="eager"
              fallback={<p>La photo ne se charge pas pour le moment.</p>}
            />
            {hasGlSpeciesFieldValue(species.photo_credit) ||
            hasGlSpeciesFieldValue(species.photo_licence) ? (
              <figcaption>
                {[species.photo_credit, species.photo_licence]
                  .filter((v) => hasGlSpeciesFieldValue(v))
                  .join(' · ')}
              </figcaption>
            ) : null}
          </figure>
        ) : null}

        <div className="gl-species-detail-modal__scroll">
          <GLSpeciesClades key={speciesCode} species={species} staff={staff} />
          {sectionsDeLaFicheGl(species, { staff }).map((section) => (
            <SpeciesDetailFieldsSection
              key={section.id}
              title={section.title}
              species={species}
              fields={section.fields}
              biomeNom={biomeNom}
              glossaryLinkItems={mergedGlossaryLinkItems}
              onOpenGlossaryTerm={lectureSeule ? undefined : onOpenGlossaryTerm}
              lectureSeule={lectureSeule || surUneBorne}
              eleve={!staff}
            />
          ))}
          {/* Lecture seule : les termes liés sont des boutons vers le glossaire — pas ici. */}
          {lectureSeule ? null : (
            <SpeciesGlossarySection
              species={species}
              glossaryTerms={glossaryTerms}
              onOpenGlossaryTerm={onOpenGlossaryTerm}
              glossaryLinkItems={mergedGlossaryLinkItems}
            />
          )}
        </div>
        <GLDepart racine=".gl-species-detail-modal" />
      </DialogShell>
      {lectureSeule ? null : (
        <GLFeuilletDiscoveryPopover
          open={!!feuilletDiscovery}
          feuillet={feuilletDiscovery}
          gameId={gameId}
          onClose={closeFeuilletDiscovery}
          onMarkRead={markFeuilletRead}
          onOpenGlossaryTerm={onOpenGlossaryTerm}
          glossaryLinkItems={mergedGlossaryLinkItems}
        />
      )}
    </>
  );
}
