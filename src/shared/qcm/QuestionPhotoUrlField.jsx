import { useEffect, useRef, useState } from 'react';
import {
  AVIS_PHOTO_CHANGEE,
  ERREUR_ADRESSE_PHOTO,
  adressePhotoValide,
  appliquerChangementPhoto,
} from './questionPhotoCore.js';
import { questionFieldLabel } from './questionFieldLabels.js';

function pickPhotoOrigine(form) {
  return {
    photo_url: form.photo_url ?? '',
    photo_credit: form.photo_credit ?? '',
    photo_licence: form.photo_licence ?? '',
  };
}

/**
 * E13, photo changée (audit 01/12) — adresse de la photo : à chaque changement, crédit et
 * licence de l'ancienne photo sont vidés et un avis demande de les renseigner. L'origine est la
 * question telle qu'elle a été ouverte (relevée une fois par question sélectionnée).
 *
 * `savedQuestion` (facultatif) : question rendue par le serveur au dernier enregistrement. Elle
 * devient l'origine : le crédit enregistré avec une photo est vidé si on la remplace ensuite,
 * sans rouvrir la fiche. À donner par un éditeur à enregistrement manuel seulement.
 *
 * `ui` (stable, défini au niveau module) : `{ Field, Input, errorClassName, hintClassName }`.
 *
 * E36 (audit 02/12) — la frappe reste dans un brouillon local : l'adresse n'est appliquée au
 * formulaire (donc enregistrée) qu'à la sortie du champ ou sur Entrée, et seulement si elle est
 * valide. Une adresse vidée le temps d'une pause ne part plus seule, et le serveur ne vide plus
 * les métadonnées de la photo pour une adresse finalement remise. L'adresse d'origine, même hors
 * règle (question ancienne), peut toujours être remise.
 */
export function QuestionPhotoUrlField({ form, setField, selectedCode, savedQuestion = null, ui }) {
  const { Field, Input, errorClassName, hintClassName } = ui;
  const origineRef = useRef({ code: undefined, values: null });
  const [avis, setAvis] = useState(false);
  const [brouillon, setBrouillon] = useState(null);
  const [erreur, setErreur] = useState('');
  const inputRef = useRef(null);
  // Fiche et code du formulaire au rendu précédent (relus par les effets avant leur mise à jour,
  // en fin de liste) : E38.
  const precedentRef = useRef({ code: selectedCode, questionCode: form.question_code });

  /**
   * E38 (audit 03/12) — la réponse du POST de création fait passer `selectedCode` de rien au code
   * créé : ce n'est pas un changement de fiche quand le formulaire portait déjà ce code
   * (« Nouvelle question » y met le prochain code). Le brouillon d'adresse, l'origine et l'avis
   * sont alors gardés. Ouvrir une question existante depuis une fiche neuve change de code : le
   * brouillon est vidé comme avant.
   */
  function estFicheCreee() {
    const prec = precedentRef.current;
    return !prec.code && Boolean(selectedCode) && prec.questionCode === selectedCode;
  }

  useEffect(() => {
    if (estFicheCreee()) return;
    setBrouillon(null);
    setErreur('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCode]);

  useEffect(() => {
    if (origineRef.current.code === selectedCode) return;
    if (estFicheCreee()) {
      origineRef.current = { ...origineRef.current, code: selectedCode };
      return;
    }
    if (selectedCode && form.question_code !== selectedCode) return;
    origineRef.current = { code: selectedCode, values: pickPhotoOrigine(form) };
    setAvis(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCode, form]);

  useEffect(() => {
    if (!savedQuestion || savedQuestion.question_code !== selectedCode) return;
    origineRef.current = { code: selectedCode, values: pickPhotoOrigine(savedQuestion) };
    if (savedQuestion.photo_credit && savedQuestion.photo_licence) setAvis(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedQuestion]);

  useEffect(() => {
    precedentRef.current = { code: selectedCode, questionCode: form.question_code };
  });

  // Éditeur à enregistrement manuel : une adresse refusée retient le formulaire, au lieu
  // d'enregistrer l'ancienne adresse sans le dire.
  useEffect(() => {
    inputRef.current?.setCustomValidity(erreur);
  }, [erreur]);

  function valider() {
    if (brouillon === null) return;
    const origine = origineRef.current.values;
    const remise = brouillon.trim() === String(origine?.photo_url ?? '').trim();
    if (!remise && !adressePhotoValide(brouillon)) {
      setErreur(ERREUR_ADRESSE_PHOTO);
      return;
    }
    const { form: next, avis: nextAvis } = appliquerChangementPhoto(
      form,
      brouillon.trim(),
      origine,
    );
    for (const key of ['photo_url', 'photo_credit', 'photo_licence']) {
      if (next[key] !== form[key]) setField(key, next[key]);
    }
    setAvis(nextAvis);
    setErreur('');
    setBrouillon(null);
  }

  return (
    <Field label={questionFieldLabel('photo_url')}>
      <Input
        ref={inputRef}
        value={brouillon ?? form.photo_url ?? ''}
        aria-invalid={erreur ? 'true' : undefined}
        onChange={(e) => {
          setBrouillon(e.target.value);
          setErreur('');
        }}
        onBlur={valider}
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return;
          e.preventDefault();
          valider();
        }}
      />
      {erreur ? (
        <p className={errorClassName} role="alert">
          {erreur}
        </p>
      ) : null}
      {avis ? (
        <p className={hintClassName} role="status">
          {AVIS_PHOTO_CHANGEE}
        </p>
      ) : null}
    </Field>
  );
}
