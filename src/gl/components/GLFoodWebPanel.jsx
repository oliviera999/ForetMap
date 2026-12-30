import { useCallback, useEffect, useMemo, useState } from 'react';
import { FoodWebGraph } from '../../shared/food-web/FoodWebGraph.jsx';
import {
  FoodWebSelectionBar,
  FoodWebSelectionNotice,
  FoodWebSelectionPicker,
} from '../../shared/food-web/FoodWebSelectionPicker.jsx';
import { itemsAroundSeeds, seedLinkStatus } from '../../shared/food-web/foodWebProfileModel.js';
import { useFoodWebSelection } from '../../shared/food-web/useFoodWebSelection.js';
// Les 15 types communs, et non la liste ForetMap : l'ENUM de `gl_species_interactions`
// ignore les cinq types de la migration 272, et l'API GL les refuse (isolement des produits).
import { INTERACTION_TYPES_CORE, interactionTypeLabel } from '../../shared/foodWebTypes.js';
import { interactionTypeLabelSimple } from '../../shared/enums/biodivEnums.js';
import { useAppDialogs } from '../../shared/components/AppDialogsProvider.jsx';
import { emojiDuGroupe } from '../../shared/glGroupeEmoji.js';
import { apiGL } from '../services/apiGL.js';
import {
  CLASSES_SELECTION,
  CLE_SELECTION,
  TEXTES_SELECTION,
  relationsVisibles,
} from '../utils/glFoodWebSelection.js';
import { GLFoodWebListe, phraseDuLien } from './GLFoodWebListe.jsx';
import { GLButton } from './ui/GLButton.jsx';
import { GLField } from './ui/GLField.jsx';
import { GLSelect } from './ui/GLSelect.jsx';
import { GLInput } from './ui/GLInput.jsx';
// Le graphe ne sert qu'ici : ses styles se chargent avec le panneau, pas dès la connexion.
import '../../shared/styles/food-web-graph.css';
import '../styles/gl-food-web.css';

function speciesLabel(row) {
  const name = String(row?.nom_commun || '').trim() || `Espèce ${row?.id}`;
  const scientific = String(row?.nom_scientifique || '').trim();
  return scientific ? `${name} (${scientific})` : name;
}

/** Un nœud G&L sans photo se reconnaît à l'emoji de son groupe. */
function avecEmojis(row) {
  return {
    ...row,
    from_emoji: row.from_emoji || emojiDuGroupe(row.from_groupe),
    to_emoji: row.to_emoji || emojiDuGroupe(row.to_groupe),
  };
}

/** Un verbe que l'élève de 6e comprend, le mot savant en second : « mange des animaux (prédation) ». */
function libelleRelation(type) {
  return interactionTypeLabelSimple(type, { fallback: interactionTypeLabel(type) });
}

const VUES = [
  ['graphe', 'Graphe'],
  ['liste', 'Liste'],
];

const HABILLAGE = { classes: CLASSES_SELECTION, texts: TEXTES_SELECTION };

const FORMULAIRE_VIDE = Object.freeze({
  from_id: '',
  to_id: '',
  interaction_type: 'predation',
  description: '',
  source_ref: '',
});

/**
 * Réseau trophique d'un biome. `canManage` : écran du prof (MJ, admin) — toutes les relations, et
 * leur saisie ; un joueur ne voit que celles de son niveau.
 */
export function GLFoodWebPanel({ biomes = [], canManage = false, onOpenSpecies }) {
  // E18 — `null` = pas encore choisi, `''` = « Tous les biomes ». On n'initialise qu'une fois :
  // avant, l'effet remettait le premier biome dès que la valeur redevenait vide.
  const [biomeSlug, setBiomeSlug] = useState(biomes[0]?.slug || null);
  const [items, setItems] = useState([]);
  const [species, setSpecies] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [selectedEdgeId, setSelectedEdgeId] = useState(null);
  const [vue, setVue] = useState('graphe');
  const [typeChoisi, setTypeChoisi] = useState('');
  const [form, setForm] = useState(FORMULAIRE_VIDE);
  const { confirm } = useAppDialogs();

  useEffect(() => {
    if (biomeSlug === null && biomes[0]?.slug) setBiomeSlug(biomes[0].slug);
  }, [biomeSlug, biomes]);

  const loadWeb = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = biomeSlug ? `?biomeSlug=${encodeURIComponent(biomeSlug)}` : '';
      const res = await apiGL(`/api/gl/food-web${params}`);
      setItems(Array.isArray(res?.items) ? res.items.map(avecEmojis) : []);
    } catch (err) {
      setError(err?.message || 'Réseau introuvable');
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [biomeSlug]);

  // E28 — la route des espèces exige un biome : on charge une fois les espèces de tous les
  // biomes, quel que soit le filtre. « Tous les biomes » et les liens qui sortent du biome
  // choisi trouvent ainsi leur fiche et leur entrée dans les menus.
  const biomeSlugsKey = biomes
    .map((biome) => biome?.slug)
    .filter(Boolean)
    .join('|');
  const loadSpecies = useCallback(async () => {
    const slugs = biomeSlugsKey ? biomeSlugsKey.split('|') : [];
    if (slugs.length === 0) {
      setSpecies([]);
      return;
    }
    const lists = await Promise.all(
      slugs.map((slug) =>
        apiGL(`/api/gl/species?biomeSlug=${encodeURIComponent(slug)}`)
          .then((res) => (Array.isArray(res?.items) ? res.items : []))
          .catch(() => []),
      ),
    );
    const seen = new Set();
    const merged = [];
    for (const row of lists.flat()) {
      const key = Number(row?.id);
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(row);
    }
    setSpecies(merged);
  }, [biomeSlugsKey]);

  useEffect(() => {
    loadWeb();
  }, [loadWeb]);

  useEffect(() => {
    loadSpecies();
  }, [loadSpecies]);

  // « Tous les biomes » = ceux du chapitre : la route, sans biome, rend aussi ceux qui ne se jouent
  // pas encore.
  const lignes = useMemo(() => {
    if (biomeSlug || !biomeSlugsKey) return items;
    const connus = new Set(biomeSlugsKey.split('|'));
    return items.filter(
      (row) =>
        row.from_biome === undefined || connus.has(row.from_biome) || connus.has(row.to_biome),
    );
  }, [items, biomeSlug, biomeSlugsKey]);

  const lignesPermises = useMemo(
    () => relationsVisibles(lignes, { voitTout: canManage }),
    [lignes, canManage],
  );
  const catalogue = useMemo(
    () =>
      species
        .filter((row) => !biomeSlug || row.biome_slug === biomeSlug)
        .map((row) => ({ id: row.id, name: row.nom_commun, emoji: emojiDuGroupe(row.groupe) })),
    [species, biomeSlug],
  );
  const sel = useFoodWebSelection({
    enabled: biomeSlug !== null,
    scopeId: biomeSlug,
    profileItems: lignesPermises,
    plants: catalogue,
    storagePrefix: CLE_SELECTION,
    keepOnScopeChange: false,
  });
  const { selection, depth, candidates } = sel;
  const choisies = selection.length > 0;
  /** Ce que montrent le graphe et la liste : tout le biome, ou le réseau des espèces choisies. */
  const lignesMontrees = useMemo(
    () => (choisies ? itemsAroundSeeds(lignesPermises, selection, depth) : lignesPermises),
    [choisies, lignesPermises, selection, depth],
  );
  const especeChoisie = (id) =>
    candidates.find((c) => c.id === Number(id)) || { name: '', emoji: '' };
  const sansLien =
    loading || error
      ? []
      : selection
          .map((id) => ({
            id,
            name: especeChoisie(id).name,
            status: seedLinkStatus(lignes, lignesPermises, id),
          }))
          .filter((s) => s.status !== 'visible');

  const types = useMemo(
    () =>
      [...new Set(lignesMontrees.map((row) => row.interaction_type).filter(Boolean))].sort((a, b) =>
        libelleRelation(a).localeCompare(libelleRelation(b), 'fr'),
      ),
    [lignesMontrees],
  );
  const typeActif = types.includes(typeChoisi) ? typeChoisi : '';
  const lignesListe = useMemo(
    () =>
      typeActif
        ? lignesMontrees.filter((row) => row.interaction_type === typeActif)
        : lignesMontrees,
    [lignesMontrees, typeActif],
  );

  const ouvrables = useMemo(() => new Set(species.map((item) => Number(item.id))), [species]);
  const ouvrirFiche = (speciesId) => {
    const row = species.find((item) => Number(item.id) === Number(speciesId));
    if (row) onOpenSpecies?.(row);
  };

  const selected = useMemo(
    () => lignesMontrees.find((row) => Number(row.id) === Number(selectedEdgeId)) || null,
    [lignesMontrees, selectedEdgeId],
  );

  useEffect(() => {
    if (!selected) {
      setForm(FORMULAIRE_VIDE);
      return;
    }
    setForm({
      from_id: selected.from_id != null ? String(selected.from_id) : '',
      to_id: selected.to_id != null ? String(selected.to_id) : '',
      interaction_type: selected.interaction_type || 'predation',
      description: selected.description || '',
      source_ref: selected.source_ref || '',
    });
  }, [selected]);

  const saveInteraction = async (event) => {
    event.preventDefault();
    const payload = {
      from_id: Number(form.from_id),
      to_id: form.to_id ? Number(form.to_id) : null,
      interaction_type: form.interaction_type,
      description: form.description,
      source_ref: form.source_ref,
    };
    try {
      if (selected) {
        await apiGL(`/api/gl/food-web/interactions/${selected.id}`, 'PUT', payload);
      } else {
        await apiGL('/api/gl/food-web/interactions', 'POST', payload);
      }
      setForm(FORMULAIRE_VIDE);
      setSelectedEdgeId(null);
      await loadWeb();
    } catch (err) {
      setError(err?.message || 'Enregistrement impossible');
    }
  };

  const removeInteraction = async () => {
    if (!selected) return;
    const ok = await confirm({
      message: `Supprimer le lien « ${phraseDuLien(selected)} » ?${
        selected.trame_biome
          ? ' Il vient de la Trame : il reviendra au prochain chargement du catalogue.'
          : ''
      }`,
      danger: true,
    });
    if (!ok) return;
    try {
      await apiGL(`/api/gl/food-web/interactions/${selected.id}`, 'DELETE');
      setSelectedEdgeId(null);
      setForm(FORMULAIRE_VIDE);
      await loadWeb();
    } catch (err) {
      setError(err?.message || 'Suppression impossible');
    }
  };

  return (
    <div className="gl-food-web-panel">
      <div className="gl-inline-actions">
        <GLField label="Biome">
          <GLSelect
            value={biomeSlug ?? ''}
            onChange={(e) => {
              setBiomeSlug(e.target.value);
              setSelectedEdgeId(null);
            }}
          >
            <option value="">Tous les biomes</option>
            {biomes.map((biome) => (
              <option key={biome.slug} value={biome.slug}>
                {biome.nom || biome.slug}
              </option>
            ))}
          </GLSelect>
        </GLField>
        <div className="gl-subtabs" role="group" aria-label="Affichage du réseau">
          {VUES.map(([cle, nom]) => (
            <button
              key={cle}
              type="button"
              className={vue === cle ? 'is-active' : ''}
              aria-pressed={vue === cle}
              onClick={() => setVue(cle)}
            >
              {nom}
            </button>
          ))}
        </div>
        {vue === 'liste' && types.length > 1 ? (
          <GLField label="Relation">
            <GLSelect
              value={typeActif}
              onChange={(e) => {
                setTypeChoisi(e.target.value);
                setSelectedEdgeId(null);
              }}
            >
              <option value="">Toutes les relations</option>
              {types.map((type) => (
                <option key={type} value={type}>
                  {libelleRelation(type)}
                </option>
              ))}
            </GLSelect>
          </GLField>
        ) : null}
      </div>
      {error ? <p className="gl-hint">{error}</p> : null}
      {loading ? <p className="gl-hint">Chargement du réseau…</p> : null}
      {choisies ? (
        <FoodWebSelectionBar sel={sel} speciesOf={especeChoisie} {...HABILLAGE} />
      ) : (
        <details className="gl-food-web-choix">
          <summary>Choisir des espèces</summary>
          <FoodWebSelectionPicker sel={sel} {...HABILLAGE} />
        </details>
      )}
      <FoodWebSelectionNotice statuses={sansLien} {...HABILLAGE} />
      {vue === 'graphe' ? (
        choisies && lignesMontrees.length === 0 ? null : (
          <FoodWebGraph
            items={lignesMontrees}
            variant="gl"
            selectedEdgeId={selectedEdgeId}
            onSelectEdge={setSelectedEdgeId}
            onOpenPlant={ouvrirFiche}
            typeLabel={libelleRelation}
            legendCompact
            // Autour des espèces choisies, toutes les relations ; sinon le cadrage au choix du graphe.
            preset={choisies ? 'all' : null}
            nodeClickMode="panel"
            highlightPlantIds={selection}
            selectedPlantIds={selection}
            onToggleSelection={sel.toggle}
          />
        )
      ) : (
        <GLFoodWebListe
          items={lignesListe}
          typeLabel={libelleRelation}
          selectedEdgeId={selectedEdgeId}
          onSelectEdge={setSelectedEdgeId}
          onOpenPlant={ouvrirFiche}
          ouvrables={ouvrables}
        />
      )}
      {selected ? (
        <div className="gl-hint" role="status">
          {phraseDuLien(selected)}.{selected.description ? ` ${selected.description}` : ''}
          {selected.source_ref ? <small> Source : {selected.source_ref}</small> : null}
        </div>
      ) : null}
      {canManage ? (
        <form className="gl-form" onSubmit={saveInteraction}>
          <h3>{selected ? 'Modifier la relation' : 'Ajouter une relation'}</h3>
          <GLField label="Espèce source">
            <GLSelect
              value={form.from_id}
              onChange={(e) => setForm((prev) => ({ ...prev, from_id: e.target.value }))}
              required
            >
              <option value="">— choisir —</option>
              {species.map((row) => (
                <option key={row.id} value={row.id}>
                  {speciesLabel(row)}
                </option>
              ))}
            </GLSelect>
          </GLField>
          <GLField label="Espèce cible (vide = milieu)">
            <GLSelect
              value={form.to_id}
              onChange={(e) => setForm((prev) => ({ ...prev, to_id: e.target.value }))}
            >
              <option value="">Milieu / pas de cible</option>
              {species.map((row) => (
                <option key={row.id} value={row.id}>
                  {speciesLabel(row)}
                </option>
              ))}
            </GLSelect>
          </GLField>
          <GLField label="Type de relation">
            <GLSelect
              value={form.interaction_type}
              onChange={(e) => setForm((prev) => ({ ...prev, interaction_type: e.target.value }))}
            >
              {INTERACTION_TYPES_CORE.map((type) => (
                <option key={type} value={type}>
                  {interactionTypeLabel(type)}
                </option>
              ))}
            </GLSelect>
          </GLField>
          <GLField label="Description">
            <GLInput
              value={form.description}
              onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
            />
          </GLField>
          <GLField label="Source (facultatif)">
            <GLInput
              value={form.source_ref}
              maxLength={255}
              onChange={(e) => setForm((prev) => ({ ...prev, source_ref: e.target.value }))}
            />
          </GLField>
          <div className="gl-inline-actions">
            <GLButton type="submit">{selected ? 'Enregistrer' : 'Ajouter'}</GLButton>
            {selected ? (
              <GLButton type="button" variant="secondary" onClick={removeInteraction}>
                Supprimer
              </GLButton>
            ) : null}
          </div>
        </form>
      ) : null}
    </div>
  );
}
