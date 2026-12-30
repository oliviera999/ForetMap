import { useCallback, useEffect, useState } from 'react';
import { apiGL } from '../../services/apiGL.js';
import { GLButton } from '../ui/GLButton.jsx';
import { GLDefiPlayer } from './GLDefiPlayer.jsx';
import { GLOluBulle } from '../tenir/GLOluBulle.jsx';
import { loadOlu } from '../../hooks/useGlTenirOlu.js';
import { encorePagesDeVeillee } from '../../constants/tenirTextes.js';
import { adresseDuMode, textesVeillee } from './veilleeTextes.js';
import { typographieInsecable } from '../../utils/glGuillemets.js';
import '../../styles/gl-veillee.css';

const STATUTS = Object.freeze({
  reussi: { picto: '✓', label: 'réussi' },
  en_cours: { picto: '…', label: 'en cours' },
});

/** Lignes d'Olu de la veillée (DEC-133) : l'ouverture, puis le premier défi. */
const OLU_VEILLEE = Object.freeze({ ouverture: 'olu-105', defi: 'olu-106' });

function libelleUnite(d) {
  if (d.type === 'retisser') return `${d.biomeNom} · ${d.niveau}\u00a0cartes`;
  if (d.type === 'alteree') return `${d.biomeNom} · sans «\u00a0${d.retireeNom}\u00a0»`;
  // Ranger, fils de l'adaptation : le titre du catalogue porte le pays (« … · Savane »).
  if (d.type === 'ranger' || d.type === 'adaptation') {
    const pays = String(d.titre || '')
      .split(' · ')
      .slice(1)
      .join(' · ');
    if (pays) return pays;
  }
  return `Monde ${d.plateau}`;
}

/** Nom complet d'un défi, pour « Le défi du soir » : sa famille, puis son unité. */
function nomDuDefi(d, types) {
  const famille =
    types.find((t) => t.type === d.type && (!t.famille || t.famille === d.famille))?.libelle ||
    d.libelle;
  return `${famille} · ${libelleUnite(d)}`;
}

/**
 * La ligne d'Olu de la veillée : par son identifiant, sinon la première (ouverture) ou la
 * seconde (premier défi) du moment `veillee` ; rien si le catalogue n'en a pas.
 */
export function ligneOluVeillee(lignes, quand) {
  const duMoment = (Array.isArray(lignes) ? lignes : []).filter((l) => l?.moment === 'veillee');
  const id = OLU_VEILLEE[quand] || OLU_VEILLEE.ouverture;
  const ligne = duMoment.find((l) => l.id === id) || duMoment[quand === 'defi' ? 1 : 0] || null;
  if (!ligne?.texte) return null;
  return {
    id: ligne.id,
    texte: ligne.texte,
    expression: ligne.expression || 'neutre',
    moment: 'veillee',
  };
}

/**
 * Les défis à montrer dans le tiroir « Autres défis » (DEC-108, DEC-135) : ceux qui sont ouverts,
 * sauf le défi du soir ; d'une échelle de niveaux, aucun niveau fermé — seul le prochain niveau
 * de tout l'écran est dit (« Prochain niveau : {n} cartes »), une seule chose à la fois.
 * @returns {{ ouverts: Array, prochain: object|null }}
 */
export function defisDuTiroir(defis, soir) {
  const estSoir = (d) => soir && d.type === soir.type && d.unite === soir.unite;
  return {
    ouverts: (defis || []).filter((d) => d.disponible && !estSoir(d)),
    prochain: (defis || []).find((d) => !d.disponible && d.type === 'retisser') || null,
  };
}

/**
 * La veillée (chantier « recette », DEC-133, DEC-135) : les défis de la Trame ouverts à l'élève
 * ou à l'équipe. En haut, **un** défi — « Le défi du soir », choisi par le serveur — et
 * « Commencer » ; dessous, le tiroir « Autres défis ». Aucun niveau fermé n'est montré, seul le
 * prochain. Olu, dans sa bulle, ouvre la veillée (`olu-105`) puis accompagne le premier défi
 * (`olu-106`). Aucun classement, aucun total à atteindre.
 *
 * La console du prof garde ce composant (`veillee` coupé : ni Olu ni titre de veillée).
 *
 * @param {object} p
 * @param {number} p.gameId
 * @param {number|null} [p.teamId] équipe pour laquelle le prof lance un défi
 * @param {boolean} [p.veillee] écran de la veillée (Olu) ; coupé à la console
 * @param {boolean} [p.table] table de jeu allumée (Olu en médaillon)
 * @param {(reussite: object) => void} [p.onReussite] une réussite (la page révélée à faire scintiller)
 */
export function GLDefisView({
  gameId,
  teamId = null,
  veillee = false,
  table = false,
  onReussite = null,
}) {
  const [liste, setListe] = useState(null);
  const [error, setError] = useState('');
  const [cible, setCible] = useState(null);
  const [olu, setOlu] = useState([]);

  const charger = useCallback(async () => {
    if (!gameId) return;
    try {
      const data = await apiGL(`/api/gl/games/${gameId}/defis${teamId ? `?teamId=${teamId}` : ''}`);
      setListe(data);
      setError('');
    } catch (err) {
      // Partie hors de la mouture « Tenir à deux » : pas de défis, et rien d'inquiétant à dire.
      if (err?.body?.code === 'TENIR_DISABLED') setListe({ actifs: false });
      else setError(err.message || 'Défis indisponibles');
    }
  }, [gameId, teamId]);

  useEffect(() => {
    charger();
  }, [charger]);

  useEffect(() => {
    if (!veillee || !gameId) return undefined;
    let annule = false;
    loadOlu(gameId).then((lu) => {
      if (!annule) setOlu(lu?.lignes || []);
    });
    return () => {
      annule = true;
    };
  }, [veillee, gameId]);

  const ligneOlu = veillee ? ligneOluVeillee(olu, cible ? 'defi' : 'ouverture') : null;
  const bulle = ligneOlu ? (
    <div className="gl-veillee__olu">
      <GLOluBulle line={ligneOlu} table={table} />
    </div>
  ) : null;

  if (cible) {
    return (
      <>
        {bulle}
        <GLDefiPlayer
          gameId={gameId}
          cible={cible}
          delaiDebatSecondes={Number(liste?.delaiDebatSecondes) || 0}
          onReussi={(r) => {
            onReussite?.(r);
            charger();
          }}
          onRetour={() => {
            setCible(null);
            charger();
          }}
        />
      </>
    );
  }
  if (error) return <p className="gl-error-banner">{error}</p>;
  if (!liste) {
    return (
      <p className="gl-hint" role="status">
        Chargement des défis…
      </p>
    );
  }
  if (!liste.actifs) {
    return (
      <p className="gl-hint" role="status" data-testid="gl-defis-fermes">
        Les défis de la Trame ne sont pas ouverts pour cette séance.
      </p>
    );
  }
  const enEquipe = liste.mode === 'equipe';
  const t = textesVeillee(adresseDuMode(liste.mode));
  const attendre = enEquipe && liste.tourOuvert && !teamId;
  const defis = liste.defis || [];
  const soir = liste.defiDuSoir
    ? defis.find((d) => d.type === liste.defiDuSoir.type && d.unite === liste.defiDuSoir.unite)
    : null;
  const { ouverts, prochain } = defisDuTiroir(defis, soir);
  const ouvrir = (d) => setCible({ type: d.type, unite: d.unite, teamId });
  return (
    <section
      className={`gl-defis gl-veillee gl-gameplay-block${veillee ? ' gl-veillee--ecran' : ''}`}
      data-testid="gl-defis"
    >
      {veillee ? null : <h4>Défis de la Trame</h4>}
      {bulle}
      <p className="gl-hint">{typographieInsecable(t.rappel)}</p>
      {attendre ? (
        <p role="status" data-testid="gl-defis-attendre">
          Le tour est ouvert : les défis attendent la fin du tour.
        </p>
      ) : null}
      {/* Série du chapitre épuisée : aucune page n'est promise avant de vérifier. */}
      {liste.pages?.utilisees != null && !liste.pages.epuisees ? (
        <p className="gl-hint" data-testid="gl-defis-pages">
          {encorePagesDeVeillee(liste.pages)}
        </p>
      ) : null}
      {soir ? (
        <section className="gl-veillee-soir" data-testid="gl-veillee-soir">
          <h3>{t.defiDuSoir}</h3>
          <p className="gl-veillee-soir__nom" data-testid="gl-veillee-soir-nom">
            {nomDuDefi(soir, liste.types || [])}
          </p>
          <GLButton
            type="button"
            variant="primary"
            className="gl-veillee-soir__commencer"
            disabled={attendre}
            onClick={() => ouvrir(soir)}
            data-testid="gl-veillee-commencer"
          >
            {t.commencer}
          </GLButton>
        </section>
      ) : null}
      <details className="gl-veillee-tiroir" data-testid="gl-veillee-tiroir" open={!soir}>
        <summary>{t.tiroir}</summary>
        {(liste.types || []).map((famille) => {
          const miens = ouverts.filter(
            (d) => d.type === famille.type && (!famille.famille || d.famille === famille.famille),
          );
          const suivant = prochain && prochain.type === famille.type ? prochain : null;
          if (!miens.length && !suivant) return null;
          return (
            <section
              key={`${famille.type}:${famille.famille || ''}`}
              className="gl-defis__famille"
              data-type={famille.type}
              data-famille={famille.famille || undefined}
            >
              <h5>{famille.libelle}</h5>
              <ul className="gl-defis__liste">
                {miens.map((d) => {
                  const statut = STATUTS[d.statut] || null;
                  return (
                    <li key={d.unite}>
                      <GLButton
                        type="button"
                        variant={d.statut === 'reussi' ? 'ghost' : 'secondary'}
                        disabled={attendre}
                        onClick={() => ouvrir(d)}
                        data-testid={`gl-defi-ouvrir-${d.type}-${d.unite}`}
                      >
                        {statut ? <span aria-hidden="true">{statut.picto} </span> : null}
                        {libelleUnite(d)}
                        {statut ? (
                          <span className="gl-visually-hidden"> ({statut.label})</span>
                        ) : null}
                      </GLButton>
                    </li>
                  );
                })}
                {suivant ? (
                  <li className="gl-veillee-prochain" data-testid="gl-veillee-prochain">
                    {t.prochainNiveau(suivant.niveau)}
                  </li>
                ) : null}
              </ul>
            </section>
          );
        })}
      </details>
      {liste.aReparer?.length ? (
        <p className="gl-hint" data-testid="gl-defis-a-reparer">
          À réparer, signalé par une Licorne : {liste.aReparer.map((e) => e.nom).join(', ')}.
        </p>
      ) : null}
    </section>
  );
}
