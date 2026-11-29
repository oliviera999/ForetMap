import { GLButton } from '../ui/GLButton.jsx';

export const FENETRE_LABELS = Object.freeze({
  avant_jet: 'avant le jet',
  apres_jet: 'après le jet',
  jeu: 'phase jeu',
  jeu_avant_fouille: 'phase jeu, avant une fouille',
  activite: 'pendant l’activité (file du prof)',
  // L2 : la fin de chapitre s'appelle le camp (les clés de fenêtre gardent leur nom).
  seuil: 'au camp',
  seuil_veillee: 'au camp ou en veillée',
  fin_seance: 'fin de séance',
  trimestre_3: 'troisième trimestre',
});

export function limiteLabel(limite) {
  if (!limite) return '';
  const par =
    {
      tour: 'tour',
      seance: 'séance',
      chapitre: 'chapitre',
      trimestre: 'trimestre',
      annee: 'année',
    }[limite.par] || limite.par;
  const portee =
    { equipe: 'équipe', partie: 'partie', eleve: 'élève' }[limite.portee] || limite.portee;
  return `${limite.n}/${par}/${portee}`;
}

/**
 * Paramètres que l'assistant doit demander pour ce sort v2 (déduits de `cible` et `peuple`).
 * Ensemble unifié (M1) : une seule monnaie — plus de ressource à choisir.
 */
/** Part publique de l'effet servie par le serveur (`effet_public` / `effetPublic`). */
function effetPublicDe(spell) {
  const e = spell?.effet_public ?? spell?.effetPublic ?? null;
  return e && typeof e === 'object' ? e : null;
}

/**
 * Valeurs proposées pour un déplacement au choix (`move_delta`) : `[-1, 1]` par défaut.
 * Une seule valeur → rien à demander (le serveur applique celle-là).
 */
export function deltaChoix(spell) {
  const e = effetPublicDe(spell);
  const choix = Array.isArray(e?.choix) ? e.choix.map(Number).filter(Number.isInteger) : [];
  return choix.length ? choix : [-1, 1];
}

/**
 * Paramètres que l'assistant doit demander pour ce sort v2, déduits du **type d'effet** (part
 * publique servie par le serveur), de `cible` et de `peuple` — plus du code du sort : un sort
 * créé de toute pièce sur un type connu se lance tel quel. Repli sur les codes historiques
 * (Progression SL002, Héritage SL033) quand la part publique manque.
 * Ensemble unifié (M1) : une seule monnaie — plus de ressource à choisir.
 */
export function neededParams(spell) {
  if (!spell?.tenir_v2 && !spell?.tenirV2) return [];
  const out = [];
  const cible = String(spell.cible || '');
  const code = String(spell.spell_code || spell.spellCode || '');
  const effet = effetPublicDe(spell);
  const type = effet ? String(effet.type || '') : '';
  if (String(spell.peuple) === 'pacte') out.push('partenaire');
  if (cible === 'autre_equipe') out.push('cible');
  if (effet ? type === 'move_delta' && deltaChoix(spell).length > 1 : code === 'SL002') {
    out.push('delta');
  }
  if (cible === 'zone_palie') out.push('zoneKey');
  if (cible === 'eleve' && (effet ? type === 'heritage' : code === 'SL033')) out.push('heritage');
  return out;
}

function deltaLabel(n) {
  const abs = Math.abs(n);
  return `${n > 0 ? '+' : '−'}${abs} case${abs > 1 ? 's' : ''}`;
}

/**
 * Formulaire des paramètres d'un sort v2 : sens de Progression, équipe cible, partenaire du
 * pacte, page pâlie (Nommer), bénéficiaire (Héritage).
 */
export function GLSpellCastEffectParams({
  spell,
  teams = [],
  teamId,
  teamType = null,
  roster = [],
  pagesPalies = [],
  value,
  onChange,
  onSubmit,
  busy = false,
}) {
  const needs = neededParams(spell);
  const choixDelta = deltaChoix(spell);
  const others = teams.filter((t) => Number(t.id) !== Number(teamId));
  const otherPeople = others.filter((t) => (teamType ? t.type !== teamType : true));
  const set = (k, v) => onChange?.({ ...(value || {}), [k]: v });
  const v = value || {};
  const ready =
    (!needs.includes('partenaire') || v.partnerTeamId) &&
    (!needs.includes('cible') || v.targetTeamId) &&
    (!needs.includes('delta') || choixDelta.includes(v.delta)) &&
    (!needs.includes('zoneKey') || v.zoneKey) &&
    (!needs.includes('heritage') || v.beneficiairePlayerId);
  return (
    <div className="gl-spell-cast-panel__body" data-testid="gl-spell-cast-params">
      {spell?.fenetre ? (
        <p className="gl-hint">Fenêtre : {FENETRE_LABELS[spell.fenetre] || spell.fenetre}</p>
      ) : null}
      {spell?.limite ? <p className="gl-hint">Limite : {limiteLabel(spell.limite)}</p> : null}
      {needs.includes('delta') ? (
        <fieldset className="gl-field">
          <legend>Sens</legend>
          {choixDelta.map((n) => (
            <label key={n}>
              <input
                type="radio"
                name="delta"
                checked={v.delta === n}
                onChange={() => set('delta', n)}
              />{' '}
              {deltaLabel(n)}{' '}
            </label>
          ))}
        </fieldset>
      ) : null}
      {needs.includes('cible') ? (
        <label className="gl-field">
          Équipe visée
          <select
            value={v.targetTeamId || ''}
            onChange={(e) => set('targetTeamId', Number(e.target.value) || null)}
          >
            <option value="">—</option>
            {others.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {needs.includes('partenaire') ? (
        <label className="gl-field">
          Équipe partenaire (l’autre peuple)
          <select
            value={v.partnerTeamId || ''}
            onChange={(e) => set('partnerTeamId', Number(e.target.value) || null)}
          >
            <option value="">—</option>
            {otherPeople.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {needs.includes('zoneKey') ? (
        <label className="gl-field">
          Page pâlie à nommer
          <select value={v.zoneKey || ''} onChange={(e) => set('zoneKey', e.target.value)}>
            <option value="">—</option>
            {pagesPalies.map((p) => (
              <option key={p.zoneKey} value={p.zoneKey}>
                {p.titre || p.indice}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {needs.includes('heritage') ? (
        <>
          <label className="gl-field">
            Lègue à
            <select
              value={v.beneficiairePlayerId || ''}
              onChange={(e) => set('beneficiairePlayerId', Number(e.target.value) || null)}
            >
              <option value="">—</option>
              {roster.map((r) => (
                <option key={r.playerId} value={r.playerId}>
                  {r.pseudo || `${r.firstName || ''} ${r.lastName || ''}`.trim()}
                </option>
              ))}
            </select>
          </label>
        </>
      ) : null}
      <GLButton
        type="button"
        variant="primary"
        disabled={!ready || busy}
        onClick={() => onSubmit?.(v)}
      >
        Continuer
      </GLButton>
    </div>
  );
}

/** Corps de brouillon (`startDraft`) à partir des paramètres saisis. */
export function buildDraftOptions(params = {}) {
  const effectParams = {};
  if (params.delta === 1 || params.delta === -1) effectParams.delta = params.delta;
  if (params.targetTeamId) effectParams.targetTeamId = Number(params.targetTeamId);
  if (params.zoneKey) effectParams.zoneKey = String(params.zoneKey);
  if (params.beneficiairePlayerId) {
    effectParams.beneficiairePlayerId = Number(params.beneficiairePlayerId);
    effectParams.ressource = 'gemmes';
  }
  return {
    partnerTeamId: params.partnerTeamId || undefined,
    effectParams: Object.keys(effectParams).length ? effectParams : undefined,
  };
}
