import { useState } from 'react';
import { PlantnetIdentifyForm } from '../../../shared/biodiv/PlantnetIdentifyForm.jsx';
import { PrefillSourcesSelector } from '../../../shared/biodiv/PrefillSourcesSelector.jsx';
import {
  allPrefillSourcesChecked,
  buildAutofillQueryString,
  selectedPrefillSourceIds,
} from '../../../shared/biodiv/speciesPrefill.js';
import { usePlantnetIdentify } from '../../../shared/biodiv/usePlantnetIdentify.js';
import { apiGL } from '../../services/apiGL.js';
import { estPlanteGlSpecies } from '../../utils/glSpeciesFieldLabels.js';
import {
  glSpeciesPlantnetPropositions,
  glSpeciesPrefillAvertissements,
  glSpeciesPrefillPhotos,
  glSpeciesPrefillPropositions,
  reprendreDansLeFormulaire,
} from '../../utils/glSpeciesPrefill.js';
import { GLButton } from '../ui/GLButton.jsx';
import { GLSpeciesPrefillChoices } from './GLSpeciesPrefillChoices.jsx';

/** Habillage des boutons du formulaire Pl@ntNet partagé, dans G&L. */
const BOUTONS = {
  principal: 'shared-btn shared-btn--secondary gl-btn gl-btn--secondary',
  secondaire: 'shared-btn shared-btn--secondary gl-btn gl-btn--secondary',
  discret: 'shared-btn shared-btn--ghost gl-btn gl-btn--ghost',
};

const identifierPlante = (body) => apiGL('/api/gl/species/plantnet-identify', 'POST', body);

/**
 * Pré-saisie d'une fiche espèce de G&L (T23) : interroger les sources publiques, ou reconnaître
 * une plante sur des photos (Pl@ntNet, pour les plantes seulement). Les réponses deviennent des
 * propositions à cocher ; rien ne s'écrit dans la fiche sans ce geste.
 *
 * @param {object} props
 * @param {object} props.form formulaire de l'éditeur
 * @param {(maj: (prev: object) => object) => void} props.setForm
 */
export function GLSpeciesPrefillPanel({ form, setForm }) {
  const [sources, setSources] = useState(allPrefillSourcesChecked);
  const [chargement, setChargement] = useState(false);
  const [message, setMessage] = useState('');
  const [erreur, setErreur] = useState('');
  const [resultat, setResultat] = useState(null);
  const [prediction, setPrediction] = useState(null);
  const identification = usePlantnetIdentify({ identify: identifierPlante, notify: setMessage });

  const recherche = String(form.nom_scientifique || form.nom_commun || '').trim();

  async function preSaisir() {
    setErreur('');
    if (recherche.length < 2) {
      setMessage('Écrire d’abord un nom, commun ou scientifique (2 caractères au moins).');
      return;
    }
    const sourceIds = selectedPrefillSourceIds(sources);
    if (sourceIds.length === 0) {
      setMessage('Cocher au moins une source.');
      return;
    }
    setMessage('');
    setResultat(null);
    setPrediction(null);
    setChargement(true);
    try {
      const parametres = buildAutofillQueryString({
        query: recherche.slice(0, 120),
        scientificName: form.nom_scientifique,
        commonName: form.nom_commun,
        sourceIds,
      });
      setResultat((await apiGL(`/api/gl/species/autofill?${parametres}`)) || null);
    } catch (e) {
      setErreur(e?.message || 'Pré-saisie indisponible');
    } finally {
      setChargement(false);
    }
  }

  function reprendre(choisies) {
    setForm((prev) => reprendreDansLeFormulaire(prev, choisies));
    setResultat(null);
    setPrediction(null);
    const n = choisies.length;
    setMessage(
      `${n} ${n > 1 ? 'propositions reprises' : 'proposition reprise'} dans la fiche. ` +
        'Relire avant de quitter : la fiche s’enregistre toute seule.',
    );
  }

  const avertissements = glSpeciesPrefillAvertissements(resultat);

  return (
    <section className="gl-species-prefill" aria-label="Pré-saisie de la fiche">
      <h4>Pré-saisie</h4>
      <p className="gl-hint">
        Cherche l’espèce dans des sources publiques, puis coche ce que la fiche reprend. Rien ne
        s’écrit sans ce choix.
      </p>
      <PrefillSourcesSelector
        sources={sources}
        onToggle={(id) => setSources((prev) => ({ ...prev, [id]: !prev[id] }))}
      />
      <GLButton
        type="button"
        variant="secondary"
        onClick={preSaisir}
        loading={chargement}
        loadingLabel="Pré-saisie…"
      >
        Pré-saisir depuis des sources externes
      </GLButton>
      {erreur ? (
        <p className="gl-error" role="alert">
          {erreur}
        </p>
      ) : null}
      <p className="gl-hint" role="status">
        {message}
      </p>
      {avertissements.length > 0 ? (
        <ul className="gl-hint">
          {avertissements.map((texte) => (
            <li key={texte}>{texte}</li>
          ))}
        </ul>
      ) : null}
      {resultat ? (
        <GLSpeciesPrefillChoices
          propositions={glSpeciesPrefillPropositions(resultat, form)}
          photos={glSpeciesPrefillPhotos(resultat, form)}
          onApply={reprendre}
          onClose={() => setResultat(null)}
        />
      ) : null}

      {estPlanteGlSpecies(form) ? (
        <PlantnetIdentifyForm
          identification={identification}
          boutons={BOUTONS}
          applyLabel="Voir ce que la fiche peut reprendre"
          onApply={(pred) => {
            setResultat(null);
            setMessage('');
            setPrediction(pred);
          }}
          intro="Une à cinq photos d’une même plante. Pl@ntNet propose des espèces ; les photos ne sont pas gardées dans la fiche."
        />
      ) : null}
      {prediction ? (
        <GLSpeciesPrefillChoices
          key={prediction.scientificName || prediction.scientificNameWithoutAuthor}
          propositions={glSpeciesPlantnetPropositions(prediction, form)}
          onApply={reprendre}
          onClose={() => setPrediction(null)}
        />
      ) : null}
    </section>
  );
}
