import { useCallback, useEffect, useRef, useState } from 'react';
import { apiGL } from '../../services/apiGL.js';
import { useAppDialogs } from '../../../shared/components/AppDialogsProvider.jsx';
import { useEditConflictConfirm } from '../../../shared/hooks/useEditConflictConfirm.js';
import { createEditRevisionSession, withExpectedRevision } from '../../../shared/editRevision.js';
import { copyTextToClipboard } from '../../../shared/platform/clipboardText.js';
import {
  EFFECT_TEMPLATES,
  EFFECT_TYPE_LABELS,
  EXECUTION_LABELS,
  FAMILLE_LABELS,
  FENETRE_LABELS,
  LIMITE_PAR_LABELS,
  LIMITE_PORTEE_LABELS,
  PAS_LIBRE_LABELS,
  PEUPLE_LABELS,
  STATUT_LABELS,
  effectTypeOf,
  pasLibreDuJson,
  prettyJson,
  reglerPasLibre,
  tenirFormToPayload,
  tenirSpellToForm,
} from '../../utils/glSpellTenirForm.js';
import { GLButton } from '../ui/GLButton.jsx';
import { GLField } from '../ui/GLField.jsx';
import { GLInput } from '../ui/GLInput.jsx';
import { GLSelect } from '../ui/GLSelect.jsx';
import { GLTextarea } from '../ui/GLTextarea.jsx';

function Options({ labels }) {
  return Object.entries(labels).map(([val, lab]) => (
    <option key={val} value={val}>
      {lab}
    </option>
  ));
}

function formatDate(value) {
  if (!value) return '';
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? String(value)
    : d.toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });
}

/**
 * Éditeur d'un sort du grimoire v2 « Tenir à deux » : texte, coût, peuple, moment de
 * lancement, limite, exécution, activation et effet automatique. Enregistrement explicite
 * (le serveur rejoue les règles du chargeur de `sorts.json`) ; un sort réglé ici est protégé de
 * la synchronisation du fichier jusqu'à « Revenir à la version du fichier ».
 *
 * Sans `code` : création d'un sort de toute pièce (`POST /api/gl/admin/spells/tenir`).
 *
 * @param {string|null} code code du sort (SL###), `null` pour en créer un
 * @param {() => void} [onSaved] rappel après enregistrement (recharger la liste)
 * @param {(spell: object) => void} [onCreated] rappel après création (sélectionner le sort)
 * @param {(dirty: boolean) => void} [onDirtyChange] réglages non enregistrés ou non (audit G&L
 *   du 02/12, E37 : le panneau demande confirmation avant de démonter l'éditeur)
 */
export function GLSpellTenirEditor({ code = null, onSaved, onCreated, onDirtyChange }) {
  const creation = !code;
  const { confirm } = useAppDialogs();
  const [spell, setSpell] = useState(null);
  const [entreeFichier, setEntreeFichier] = useState(null);
  const [dansFichier, setDansFichier] = useState(false);
  // Sort qu'un réglage éteint (Relance) : le serveur le dit, l'éditeur prévient.
  const [eteintParReglage, setEteintParReglage] = useState(false);
  const [form, setForm] = useState(() => tenirSpellToForm(null));
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState([]);
  const [info, setInfo] = useState('');
  // Révision du sort à l'ouverture (`src/shared/editRevision.js`) : modifié ailleurs entre-temps,
  // l'enregistrement demande s'il faut écraser. Refusé, rien ne part avant un rechargement.
  const confirmOverwrite = useEditConflictConfirm();
  const confirmOverwriteRef = useRef(confirmOverwrite);
  confirmOverwriteRef.current = confirmOverwrite;
  const revisionSessionRef = useRef(null);
  const [conflitRefuse, setConflitRefuse] = useState(false);
  const [chargement, setChargement] = useState(0);

  // E37 : l'état « réglages non enregistrés » remonte au panneau ; démonté, l'éditeur n'en a plus.
  const onDirtyChangeRef = useRef(onDirtyChange);
  onDirtyChangeRef.current = onDirtyChange;
  useEffect(() => {
    onDirtyChangeRef.current?.(dirty);
  }, [dirty]);
  useEffect(() => () => onDirtyChangeRef.current?.(false), []);

  const applyServer = useCallback((res) => {
    setSpell(res?.spell || null);
    setEntreeFichier(res?.entreeFichier || null);
    setDansFichier(res?.dansFichier === true);
    setEteintParReglage(res?.eteintParReglage === true);
    setForm(tenirSpellToForm(res?.spell || null));
    setDirty(false);
    revisionSessionRef.current = createEditRevisionSession(res?.edit_revision, {
      confirmOverwrite: () => confirmOverwriteRef.current(),
    });
    setConflitRefuse(false);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setErrors([]);
    setInfo('');
    if (!code) return undefined;
    apiGL(`/api/gl/admin/spells/${encodeURIComponent(code)}/tenir`)
      .then((res) => {
        if (!cancelled) applyServer(res);
      })
      .catch((err) => {
        if (!cancelled) setErrors([err?.message || 'Chargement impossible']);
      });
    return () => {
      cancelled = true;
    };
  }, [code, applyServer, chargement]);

  function setField(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
    setDirty(true);
    setInfo('');
  }

  function applyTemplate(type) {
    if (!type || !EFFECT_TEMPLATES[type]) return;
    setField('effetJson', prettyJson(EFFECT_TEMPLATES[type]));
  }

  async function save() {
    const { payload, errors: localErrors } = tenirFormToPayload(form);
    if (localErrors.length) {
      setErrors(localErrors);
      return;
    }
    setBusy(true);
    setErrors([]);
    try {
      if (creation) {
        const res = await apiGL('/api/gl/admin/spells/tenir', 'POST', payload);
        onCreated?.(res?.spell || null);
        return;
      }
      const envoyer = (expected) =>
        apiGL(
          `/api/gl/admin/spells/${encodeURIComponent(code)}/tenir`,
          'PUT',
          withExpectedRevision(payload, expected),
        );
      const session = revisionSessionRef.current;
      const res = await (session ? session.save(envoyer) : envoyer(null));
      applyServer(res);
      setInfo('Sort enregistré. La synchronisation de sorts.json ne le réécrira plus.');
      onSaved?.();
    } catch (err) {
      const details = Array.isArray(err?.body?.details) ? err.body.details : [];
      setErrors([err?.message || 'Enregistrement impossible', ...details]);
      setConflitRefuse(revisionSessionRef.current?.declined === true);
    } finally {
      setBusy(false);
    }
  }

  async function revenirFichier() {
    if (
      !(await confirm({
        message:
          'Remettre ce sort à la version du fichier sorts.json ? Les réglages faits ici seront perdus.',
        danger: true,
        // E40 (audit 03/12) : sans libellé, le bouton rouge disait « Supprimer ».
        confirmLabel: 'Remettre la version du fichier',
      }))
    )
      return;
    setBusy(true);
    setErrors([]);
    try {
      const res = await apiGL(
        `/api/gl/admin/spells/${encodeURIComponent(code)}/tenir/revenir-fichier`,
        'POST',
        {},
      );
      applyServer(res);
      setInfo('Sort remis à la version du fichier.');
      onSaved?.();
    } catch (err) {
      const details = Array.isArray(err?.body?.details) ? err.body.details : [];
      setErrors([err?.message || 'Retour impossible', ...details]);
    } finally {
      setBusy(false);
    }
  }

  async function copierEntree() {
    if (!entreeFichier) return;
    setInfo('');
    setErrors([]);
    if (await copyTextToClipboard(JSON.stringify(entreeFichier, null, 2))) {
      setInfo('Entrée copiée : à recopier dans data/gl/tenir/sorts.json pour la rendre durable.');
    } else {
      setErrors(['Copie impossible : le navigateur refuse l’accès au presse-papier.']);
    }
  }

  let effetType = '';
  if (form.effetActif) {
    try {
      effetType = effectTypeOf(JSON.parse(form.effetJson || 'null'));
    } catch (_) {
      effetType = '';
    }
  }
  // Déplacement libre (Progression) : prix de la case et plafond se règlent en clair.
  const pasLibre = form.effetActif ? pasLibreDuJson(form.effetJson) : null;

  return (
    <div className="gl-form gl-spell-tenir-editor" data-testid="gl-spell-tenir-editor">
      <p className="gl-hint">
        <span className="gl-badge gl-badge--info">Grimoire « Tenir à deux »</span>{' '}
        {creation ? (
          <span>
            Nouveau sort : choisissez un type d’effet connu du jeu. Le code SL### est attribué à
            l’enregistrement ; le sort devient lançable une fois rattaché à un chapitre.
          </span>
        ) : spell?.modifie_interface_at ? (
          <span className="gl-badge">
            Réglé ici le {formatDate(spell.modifie_interface_at)} —{' '}
            {dansFichier ? 'protégé de sorts.json' : 'créé ici, absent de sorts.json'}
          </span>
        ) : (
          <span>Version du fichier sorts.json.</span>
        )}
      </p>
      <p className="gl-hint">
        Le chapitre où le sort s’ouvre se règle dans Contenus → Chapitres (grimoire du chapitre).
      </p>
      {eteintParReglage ? (
        <p className="gl-hint" data-testid="gl-spell-tenir-eteint">
          Éteint par le réglage « Sort Relance » (Réglages → Tenir).
        </p>
      ) : null}
      {errors.length ? (
        <div className="gl-error" role="alert">
          {errors.map((e) => (
            <p key={e}>{e}</p>
          ))}
        </div>
      ) : null}
      {info ? (
        <p className="gl-hint" role="status">
          {info}
        </p>
      ) : null}

      <fieldset className="gl-fieldset">
        <legend>Texte</legend>
        <GLField label="Nom">
          <GLInput value={form.nom} onChange={(e) => setField('nom', e.target.value)} required />
        </GLField>
        <GLField label="Emoji">
          <GLInput value={form.emoji} onChange={(e) => setField('emoji', e.target.value)} />
        </GLField>
        <GLField label="Cible (texte affiché)">
          <GLInput value={form.cible} onChange={(e) => setField('cible', e.target.value)} />
        </GLField>
        <GLField label="Effet (texte lu par les élèves)">
          <GLTextarea
            value={form.effet_court}
            onChange={(e) => setField('effet_court', e.target.value)}
            rows={3}
          />
        </GLField>
      </fieldset>

      <fieldset className="gl-fieldset">
        <legend>Coût et lanceurs</legend>
        <GLField label="Coût en gemmes">
          <GLInput
            type="number"
            min={0}
            value={form.cout}
            onChange={(e) => setField('cout', e.target.value)}
          />
        </GLField>
        <GLField label="Famille">
          <GLSelect value={form.famille} onChange={(e) => setField('famille', e.target.value)}>
            <Options labels={FAMILLE_LABELS} />
          </GLSelect>
        </GLField>
        <GLField label="Peuple qui peut lancer">
          <GLSelect value={form.peuple} onChange={(e) => setField('peuple', e.target.value)}>
            <Options labels={PEUPLE_LABELS} />
          </GLSelect>
        </GLField>
      </fieldset>

      <fieldset className="gl-fieldset">
        <legend>Activation</legend>
        <GLField label="État">
          <GLSelect value={form.statut} onChange={(e) => setField('statut', e.target.value)}>
            <Options labels={STATUT_LABELS} />
          </GLSelect>
        </GLField>
        <GLField label="Moment de lancement">
          <GLSelect value={form.fenetre} onChange={(e) => setField('fenetre', e.target.value)}>
            <Options labels={FENETRE_LABELS} />
          </GLSelect>
        </GLField>
        <label className="gl-gameplay-toggle-row">
          <input
            type="checkbox"
            checked={form.limiteActive}
            onChange={(e) => setField('limiteActive', e.target.checked)}
          />
          <span>Nombre de lancements limité</span>
        </label>
        {form.limiteActive ? (
          <div className="gl-inline-actions gl-inline-actions--wrap">
            <GLField label="Lancements">
              <GLInput
                type="number"
                min={1}
                value={form.limite_n}
                onChange={(e) => setField('limite_n', e.target.value)}
              />
            </GLField>
            <GLField label="Par">
              <GLSelect
                value={form.limite_par}
                onChange={(e) => setField('limite_par', e.target.value)}
              >
                <Options labels={LIMITE_PAR_LABELS} />
              </GLSelect>
            </GLField>
            <GLField label="Compté">
              <GLSelect
                value={form.limite_portee}
                onChange={(e) => setField('limite_portee', e.target.value)}
              >
                <Options labels={LIMITE_PORTEE_LABELS} />
              </GLSelect>
            </GLField>
          </div>
        ) : null}
      </fieldset>

      <fieldset className="gl-fieldset">
        <legend>Effet</legend>
        <GLField label="Exécution">
          <GLSelect value={form.execution} onChange={(e) => setField('execution', e.target.value)}>
            <Options labels={EXECUTION_LABELS} />
          </GLSelect>
        </GLField>
        <label className="gl-gameplay-toggle-row">
          <input
            type="checkbox"
            checked={form.effetActif}
            onChange={(e) => setField('effetActif', e.target.checked)}
          />
          <span>Effet automatique</span>
        </label>
        {form.effetActif ? (
          <>
            <GLField label="Partir d’un modèle">
              <GLSelect value="" onChange={(e) => applyTemplate(e.target.value)}>
                <option value="">— Choisir un type d’effet —</option>
                <Options labels={EFFECT_TYPE_LABELS} />
              </GLSelect>
            </GLField>
            {pasLibre ? (
              <div className="gl-inline-actions gl-inline-actions--wrap">
                <GLField label={PAS_LIBRE_LABELS.cout_par_case}>
                  <GLInput
                    type="number"
                    min={1}
                    value={pasLibre.cout_par_case ?? ''}
                    onChange={(e) =>
                      setField(
                        'effetJson',
                        reglerPasLibre(form.effetJson, 'cout_par_case', e.target.value),
                      )
                    }
                  />
                </GLField>
                <GLField label={PAS_LIBRE_LABELS.max_cases}>
                  <GLInput
                    type="number"
                    min={0}
                    max={20}
                    value={pasLibre.max_cases ?? 6}
                    onChange={(e) =>
                      setField(
                        'effetJson',
                        reglerPasLibre(form.effetJson, 'max_cases', e.target.value),
                      )
                    }
                  />
                </GLField>
              </div>
            ) : null}
            <GLField
              label="Réglages de l’effet (JSON)"
              hint={
                effetType
                  ? `Type : ${EFFECT_TYPE_LABELS[effetType] || effetType}`
                  : 'Le champ « type » choisit ce que fait le jeu.'
              }
            >
              <GLTextarea
                value={form.effetJson}
                onChange={(e) => setField('effetJson', e.target.value)}
                rows={8}
                spellCheck={false}
                className="gl-code-textarea"
              />
            </GLField>
          </>
        ) : (
          <p className="gl-hint">
            Sans effet automatique, le sort passe par le prof (un effet par défaut du moteur peut
            exister pour ce code).
          </p>
        )}
      </fieldset>

      <div className="gl-inline-actions gl-inline-actions--wrap">
        <GLButton type="button" onClick={save} disabled={busy || !dirty}>
          {busy ? 'Enregistrement…' : creation ? 'Créer le sort' : 'Enregistrer'}
        </GLButton>
        {conflitRefuse ? (
          <GLButton
            type="button"
            variant="secondary"
            onClick={() => setChargement((n) => n + 1)}
            disabled={busy}
          >
            Recharger la version à jour
          </GLButton>
        ) : null}
        {spell?.modifie_interface_at && dansFichier ? (
          <GLButton type="button" variant="secondary" onClick={revenirFichier} disabled={busy}>
            Revenir à la version du fichier
          </GLButton>
        ) : null}
        <GLButton
          type="button"
          variant="ghost"
          onClick={copierEntree}
          disabled={busy || !entreeFichier}
        >
          Copier l’entrée sorts.json
        </GLButton>
      </div>
    </div>
  );
}
