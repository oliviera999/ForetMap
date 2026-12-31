import { useEffect, useRef, useState } from 'react';
import { useGlParchemin, useMiseEnScene } from '../../hooks/useGlParchemin.js';
import { GLButton } from '../ui/GLButton.jsx';
import { useGlTrameDefi } from '../../hooks/useGlTrameDefi.js';
import { GLTrameBoard } from './GLTrameBoard.jsx';
import { resteDeDebat } from '../../../shared/glMainCore.js';
import { GLPageGagnee } from './GLPageGagnee.jsx';
import { adresseDuMode, consigneDuDefi, texteDeReussite, textesVeillee } from './veilleeTextes.js';
import { typographieInsecable } from '../../utils/glGuillemets.js';
import { GLPicto, GL_PICTOS } from '../GLPicto.jsx';

const PREDICTIONS = Object.freeze([
  ['augmente', '↑', 'il y en a plus'],
  ['diminue', '↓', 'il y en a moins'],
  ['disparait', '✕', 'il n’y en a plus'],
  ['rien', '=', 'pas de changement'],
]);

const CATEGORIES_REPARER = Object.freeze([
  { code: 'en_danger', nom: 'En danger' },
  { code: 'fragile', nom: 'Fragile' },
  { code: 'pas_menace', nom: 'Pas menacée' },
]);

/** Libellé d'une flèche posée, lu par un lecteur d'écran : « A provoque B ». */
const FLECHE_LABELS = Object.freeze({ fils: 'provoque', adaptation: 'mène à' });

/** Petits textes de Réparer qui suivent l'adresse de l'écran. */
const REPARER_TEXTES = Object.freeze({
  vous: Object.freeze({
    mesures: (n) => `Choisissez au moins une mesure qui répond à la menace, pour ${n} espèces.`,
    pourquoi: 'Dites pourquoi (facultatif)',
  }),
  tu: Object.freeze({
    mesures: (n) => `Choisis au moins une mesure qui répond à la menace, pour ${n} espèces.`,
    pourquoi: 'Dis pourquoi (facultatif)',
  }),
});

/** Nombre de vérifications sans réussite après lequel l'indice passe au premier plan. */
export const VERIFICATIONS_AVANT_COUP_DE_POUCE = 3;

/**
 * Une tuile (DEC-135) : la photo de l'espèce quand la fiche en a une, sinon le nom seul — jamais
 * une icône inventée —, et l'indice quand le défi en porte un. Elle se touche entière.
 */
function Tuile({ carte, choisie = false, fixee = false, verdict = null, onToucher, disabled }) {
  const [photoKo, setPhotoKo] = useState(false);
  return (
    <div
      className={`gl-veillee-tuile${fixee ? ' is-fixee' : ''}${verdict && !verdict.juste ? ' is-pas-encore' : ''}`}
      data-testid={`gl-trame-tuile-${carte.code}`}
    >
      <button
        type="button"
        className={`gl-veillee-tuile__bouton${choisie ? ' is-choisie' : ''}`}
        aria-pressed={choisie}
        disabled={disabled || fixee}
        onClick={() => onToucher?.(carte.code)}
        data-testid={`gl-trame-tuile-bouton-${carte.code}`}
      >
        {carte.photoUrl && !photoKo ? (
          <img
            className="gl-veillee-tuile__photo"
            src={carte.photoUrl}
            alt=""
            loading="lazy"
            onError={() => setPhotoKo(true)}
          />
        ) : null}
        <span className="gl-veillee-tuile__nom">
          {fixee ? <span aria-hidden="true">✓ </span> : null}
          {carte.nom}
        </span>
        {carte.indice ? (
          <span className="gl-veillee-tuile__indice" data-testid={`gl-trame-indice-${carte.code}`}>
            {typographieInsecable(carte.indice)}
          </span>
        ) : null}
      </button>
      {verdict?.message ? (
        <p
          className={`gl-trame-prediction__retour${verdict.juste ? ' is-juste' : ''}`}
          data-testid={`gl-trame-retour-${carte.code}`}
        >
          {typographieInsecable(verdict.message)}
        </p>
      ) : null}
    </div>
  );
}

/**
 * Ranger des tuiles dans des colonnes (Ranger, Réparer), toucher-toucher (DEC-135) : toucher une
 * tuile de la pile, puis sa colonne ; une tuile posée se reprend d'un toucher ; une tuile jugée
 * juste à une vérification est fixée, avec son « pourquoi ». Une seule liste de tuiles.
 */
function Colonnes({ cartes, categories, valeurs, verdicts, fini, onPoser, onReprendre }) {
  const [choisie, setChoisie] = useState(null);
  const pile = cartes.filter((c) => !valeurs[c.code]);
  const verdictDe = (code) => verdicts.get(code) || null;
  const poser = (cat) => {
    if (!choisie || fini) return;
    onPoser(choisie, cat);
    setChoisie(null);
  };
  return (
    <div className="gl-veillee-ranger">
      {pile.length && !fini ? (
        <ul className="gl-veillee-pile" aria-label="Cartes à placer" data-testid="gl-trame-pile">
          {pile.map((c) => (
            <li key={c.code}>
              <Tuile
                carte={c}
                choisie={choisie === c.code}
                verdict={verdictDe(c.code)}
                onToucher={(code) => setChoisie(choisie === code ? null : code)}
                disabled={fini}
              />
            </li>
          ))}
        </ul>
      ) : null}
      <div className="gl-veillee-colonnes">
        {categories.map((cat) => (
          <section
            key={cat.code}
            className="gl-veillee-colonne"
            aria-label={cat.nom}
            data-testid={`gl-trame-colonne-${cat.code}`}
          >
            <button
              type="button"
              className={`gl-veillee-colonne__cible${choisie ? ' is-attendue' : ''}`}
              onClick={() => poser(cat.code)}
              disabled={fini}
              data-testid={`gl-trame-ranger-vers-${cat.code}`}
            >
              {cat.nom}
            </button>
            {cat.aide ? <p className="gl-hint">{cat.aide}</p> : null}
            <ul>
              {cartes
                .filter((c) => valeurs[c.code] === cat.code)
                .map((c) => {
                  const v = verdictDe(c.code);
                  return (
                    <li key={c.code} data-testid={`gl-trame-range-${c.code}`}>
                      <Tuile
                        carte={c}
                        fixee={v?.juste === true}
                        verdict={v?.juste ? v : null}
                        onToucher={onReprendre}
                        disabled={fini}
                      />
                    </li>
                  );
                })}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}

/** Le bouton « Vérifier ensemble » : présent quand tout est placé, allumé après le délai. */
function Verification({ t, pret, compteur, toutPlacer, delaiSecondes, dernierGeste, onVerifier }) {
  const calcul = () => resteDeDebat({ delaiSecondes, ecouleMs: Date.now() - dernierGeste });
  const [reste, setReste] = useState(calcul);
  useEffect(() => {
    if (!pret) return undefined;
    const r = calcul();
    setReste(r);
    if (r <= 0) return undefined;
    const timer = setInterval(() => {
      const n = calcul();
      setReste(n);
      if (n <= 0) clearInterval(timer);
    }, 250);
    return () => clearInterval(timer);
    // `calcul` lit les deux valeurs du tableau : elles suffisent.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pret, delaiSecondes, dernierGeste]);
  return (
    <div className="gl-veillee-verifier" data-testid="gl-trame-verification">
      {compteur ? (
        <p className="gl-veillee-verifier__compteur" data-testid="gl-trame-compteur">
          {compteur}
        </p>
      ) : null}
      {pret ? (
        <>
          <GLButton
            type="button"
            variant="primary"
            className="gl-veillee-verifier__bouton"
            disabled={reste > 0}
            onClick={onVerifier}
            data-testid="gl-trame-verifier"
          >
            {t.verifier}
          </GLButton>
          {reste > 0 ? (
            <p className="gl-hint" role="status" data-testid="gl-trame-attente">
              {typographieInsecable(t.attente(reste))}
            </p>
          ) : null}
        </>
      ) : toutPlacer ? (
        <p className="gl-hint" data-testid="gl-trame-tout-placer">
          {t.toutPlacer}
        </p>
      ) : null}
    </div>
  );
}

/** Retisser, Les fils cachés et Les fils de l'adaptation : poser et retirer des flèches. */
function Tisser({ defi, vue, jouer, indice, adresse }) {
  const fleches = vue.fleches || [];
  const brutes = fleches.map((f) => ({ de: f.de, vers: f.vers }));
  const base = { fleches: brutes, positions: vue.positions || {} };
  return (
    <GLTrameBoard
      cartes={defi.cartes}
      fleches={fleches}
      flecheLabel={FLECHE_LABELS[defi.type] || 'sert de nourriture à'}
      suggestion={indice?.lien || null}
      disabled={defi.statut === 'reussi'}
      adresse={adresse}
      onAjouter={(de, vers) =>
        jouer({
          ...base,
          fleches: [...brutes.filter((f) => !(f.de === de && f.vers === vers)), { de, vers }],
        })
      }
      onRetirer={(de, vers) =>
        jouer({ ...base, fleches: brutes.filter((f) => !(f.de === de && f.vers === vers)) })
      }
    />
  );
}

/** La trame altérée : une prédiction par carte ; une prédiction juste est fixée. */
function Alteree({ defi, vue, jouer }) {
  const predictions = vue.predictions || {};
  const verifiee = new Map((defi.verification || []).map((c) => [c.code, c]));
  const fini = defi.statut === 'reussi';
  const choisir = (code, valeur) => jouer({ predictions: { ...predictions, [code]: valeur } });
  return (
    <>
      {/* Le sens des quatre boutons est écrit : un `title` ne se lit pas au doigt. */}
      <p className="gl-trame-prediction__legende" data-testid="gl-trame-prediction-legende">
        {PREDICTIONS.map(([valeur, picto, label]) => (
          <span key={valeur}>
            <strong aria-hidden="true">{picto}</strong> {label}
          </span>
        ))}
      </p>
      <GLTrameBoard
        cartes={defi.cartes}
        liensFixes={defi.liens}
        grisee={defi.retiree}
        sousCarte={(carte) => {
          if (carte.code === defi.retiree) return <span className="gl-hint">carte retirée</span>;
          const v = verifiee.get(carte.code);
          // Le verdict ne vaut que pour la prédiction qu'il a vue (un geste en cours l'efface).
          const vu = v && (v.juste ? predictions[carte.code] : !predictions[carte.code]) ? v : null;
          const fixee = vu?.juste === true;
          return (
            <div className="gl-trame-prediction">
              <div
                className="gl-trame-prediction__choix"
                role="radiogroup"
                aria-label={`Que devient ${carte.nom} ?`}
              >
                {PREDICTIONS.map(([valeur, picto, label]) => (
                  <button
                    key={valeur}
                    type="button"
                    role="radio"
                    aria-checked={predictions[carte.code] === valeur}
                    aria-label={`${carte.nom} : ${label}`}
                    title={label}
                    className={`gl-trame-prediction__bouton${
                      predictions[carte.code] === valeur ? ' is-choisi' : ''
                    }`}
                    disabled={fini || fixee}
                    onClick={() => choisir(carte.code, valeur)}
                    data-testid={`gl-trame-prediction-${carte.code}-${valeur}`}
                  >
                    {picto}
                  </button>
                ))}
              </div>
              {vu ? (
                <p
                  className={`gl-trame-prediction__retour${vu.juste ? ' is-juste' : ''}`}
                  data-testid={`gl-trame-retour-${carte.code}`}
                >
                  <span aria-hidden="true">{vu.juste ? '✓ ' : '… '}</span>
                  {typographieInsecable(vu.message)}
                </p>
              ) : null}
            </div>
          );
        }}
      />
      {defi.message ? <p role="status">{typographieInsecable(defi.message)}</p> : null}
      {defi.pourAllerPlusLoin ? (
        <p className="gl-trame-plus-loin" data-testid="gl-trame-plus-loin">
          <strong>Pour aller plus loin :</strong> {typographieInsecable(defi.pourAllerPlusLoin)}
        </p>
      ) : null}
    </>
  );
}

/** Verdicts d'un défi à colonnes, valables pour la place qu'ils ont vue. */
function verdictsValables(liste, valeurs) {
  return new Map(
    (liste || [])
      .filter((c) => (c.juste ? !!valeurs[c.code] : !valeurs[c.code]))
      .map((c) => [c.code, c]),
  );
}

/** Réparer : ranger les six espèces, la leçon, puis les mesures. */
function Reparer({ defi, vue, jouer, adresse }) {
  const mots = REPARER_TEXTES[adresse === 'vous' ? 'vous' : 'tu'];
  const rangement = vue.rangement || {};
  const choix = vue.choix || {};
  const fini = defi.statut === 'reussi';
  const base = {
    rangement,
    mesures: choix,
    leconLue: vue.leconLue === true,
    pourquoi: vue.pourquoi || '',
  };
  const verdicts = verdictsValables(defi.rangementVerifie, rangement);
  const mesuresVerifiees = new Map((defi.mesuresVerifiees || []).map((e) => [e.code, e]));
  const basculer = (code, mesure) => {
    const actuelles = choix[code] || [];
    const suivantes = actuelles.includes(mesure)
      ? actuelles.filter((m) => m !== mesure)
      : [...actuelles, mesure];
    jouer({ ...base, mesures: { ...choix, [code]: suivantes } });
  };
  return (
    <div className="gl-trame-reparer">
      {!defi.rangementComplet ? (
        <Colonnes
          cartes={defi.aClasser}
          categories={CATEGORIES_REPARER}
          valeurs={rangement}
          verdicts={verdicts}
          fini={fini}
          onPoser={(code, cat) => jouer({ ...base, rangement: { ...rangement, [code]: cat } })}
          onReprendre={(code) => {
            const { [code]: _retiree, ...reste } = rangement;
            jouer({ ...base, rangement: reste });
          }}
        />
      ) : (
        <ul className="gl-trame-reparer__ranges" data-testid="gl-trame-reparer-ranges">
          {defi.aClasser.map((e) => (
            <li key={e.code}>
              <strong>
                <span aria-hidden="true">✓ </span>
                {e.nom}
              </strong>{' '}
              · {CATEGORIES_REPARER.find((c) => c.code === rangement[e.code])?.nom || ''}
            </li>
          ))}
        </ul>
      )}

      {defi.lecon ? (
        <section className="gl-trame-reparer__lecon" data-testid="gl-trame-lecon">
          <h5>La leçon de ce monde</h5>
          <p>{typographieInsecable(defi.lecon)}</p>
          {!vue.leconLue ? (
            <GLButton
              type="button"
              onClick={() => jouer({ ...base, leconLue: true })}
              data-testid="gl-trame-lecon-lue"
            >
              J’ai lu
            </GLButton>
          ) : null}
        </section>
      ) : null}

      {defi.lecon && vue.leconLue ? (
        <section className="gl-trame-reparer__mesures" data-testid="gl-trame-mesures">
          <h5>Que faire pour elles ?</h5>
          <p className="gl-hint">{mots.mesures(defi.requises)}</p>
          {defi.especes.map((e) => {
            const v = mesuresVerifiees.get(e.code);
            const fixee = v?.juste === true;
            return (
              <fieldset key={e.code} className="gl-trame-reparer__espece">
                <legend>
                  {e.nom}
                  {e.signalee ? <span className="gl-hint"> · signalée par une Licorne</span> : null}
                </legend>
                <p>{typographieInsecable(e.menace)}</p>
                <div className="gl-trame-reparer__choix">
                  {defi.mesures.map((m) => (
                    <label key={m.code}>
                      <input
                        type="checkbox"
                        checked={(choix[e.code] || []).includes(m.code)}
                        disabled={fini || fixee}
                        onChange={() => basculer(e.code, m.code)}
                        data-testid={`gl-trame-mesure-${e.code}-${m.code}`}
                      />{' '}
                      {typographieInsecable(m.texte)}
                    </label>
                  ))}
                </div>
                {v?.message && (v.juste || !(choix[e.code] || []).length) ? (
                  <p className="gl-hint" role="status">
                    {typographieInsecable(v.message)}
                  </p>
                ) : null}
              </fieldset>
            );
          })}
          <label className="gl-trame-reparer__pourquoi">
            <span>{mots.pourquoi}</span>
            <textarea
              maxLength={280}
              rows={2}
              value={vue.pourquoi || ''}
              disabled={fini}
              onChange={(event) => jouer({ ...base, pourquoi: event.target.value })}
            />
          </label>
        </section>
      ) : null}
    </div>
  );
}

/**
 * Ranger (« Le bon rôle », « Le bon pays », ensemble unifié M21) : des tuiles, des colonnes — le
 * plateau de Réparer, sans leçon ni mesures. À la vérification, une tuile juste est fixée avec
 * son « pourquoi » ; une autre revient à la pile avec « Pas encore. », jamais la réponse. Le
 * bilan arrive à la réussite.
 */
function Ranger({ defi, vue, jouer }) {
  const rangement = vue.rangement || {};
  const fini = defi.statut === 'reussi';
  return (
    <div className="gl-trame-ranger">
      <Colonnes
        cartes={defi.cartes}
        categories={defi.categories || []}
        valeurs={rangement}
        verdicts={verdictsValables(defi.rangementVerifie, rangement)}
        fini={fini}
        onPoser={(code, cat) => jouer({ rangement: { ...rangement, [code]: cat } })}
        onReprendre={(code) => {
          const { [code]: _retiree, ...reste } = rangement;
          jouer({ rangement: reste });
        }}
      />
      {defi.bilan ? (
        <p className="gl-trame-plus-loin" data-testid="gl-trame-bilan">
          {typographieInsecable(defi.bilan)}
        </p>
      ) : null}
    </div>
  );
}

/**
 * Ce que la vérification attend, selon le défi : l'état à envoyer, est-ce prêt, le compteur.
 * Pur (DEC-132) : les mêmes règles que le serveur (`peutVerifier`), lues dans la vue.
 */
export function etatDeVerification(defi, vue, t) {
  const type = defi.type;
  if (type === 'retisser' || type === 'fils' || type === 'adaptation') {
    const fleches = (vue.fleches || []).map((f) => ({ de: f.de, vers: f.vers }));
    return {
      etat: { fleches, positions: vue.positions || {} },
      pret: fleches.length > 0,
      compteur: t.compteurFleches(fleches.length),
      toutPlacer: false,
    };
  }
  if (type === 'alteree') {
    const predictions = vue.predictions || {};
    const aPrevoir = (defi.cartes || []).filter((c) => c.code !== defi.retiree);
    const n = aPrevoir.filter((c) => predictions[c.code]).length;
    return {
      etat: { predictions },
      pret: aPrevoir.length > 0 && n === aPrevoir.length,
      compteur: t.compteurCartes(n, aPrevoir.length),
      toutPlacer: true,
    };
  }
  if (type === 'ranger') {
    const rangement = vue.rangement || {};
    const cartes = defi.cartes || [];
    const n = cartes.filter((c) => rangement[c.code]).length;
    return {
      etat: { rangement },
      pret: cartes.length > 0 && n === cartes.length,
      compteur: t.compteurCartes(n, cartes.length),
      toutPlacer: true,
    };
  }
  const rangement = vue.rangement || {};
  const etat = {
    rangement,
    mesures: vue.choix || {},
    leconLue: vue.leconLue === true,
    pourquoi: vue.pourquoi || '',
  };
  if (!defi.rangementComplet) {
    const a = defi.aClasser || [];
    const n = a.filter((e) => rangement[e.code]).length;
    return {
      etat,
      pret: a.length > 0 && n === a.length,
      compteur: t.compteurCartes(n, a.length),
      toutPlacer: true,
    };
  }
  const choisies = (defi.especes || []).filter((e) => (etat.mesures[e.code] || []).length).length;
  return {
    etat,
    pret: etat.leconLue && choisies >= (Number(defi.requises) || 0),
    compteur: null,
    toutPlacer: false,
  };
}

/** Les cartes d'un défi se posent une à une, puis ses flèches se tracent (ms) : `gl-veillee.css`. */
const POSE_DES_CARTES_MS = 1400;

/**
 * La réussite, avec la page gagnée. Elle se déroule quand elle vient d'arriver ; un défi déjà
 * réussi qu'on rouvre la montre tout de suite.
 */
function Reussite({ vientDArriver, children }) {
  const ref = useRef(null);
  const enScene = useMiseEnScene(vientDArriver);
  useGlParchemin(ref, { cle: 'reussite', ouvre: enScene });
  useEffect(() => {
    ref.current?.scrollIntoView?.({ block: 'nearest' });
  }, []);
  return (
    <div className="gl-defi__reussi" role="status" data-testid="gl-defi-reussi" ref={ref}>
      {children}
    </div>
  );
}

/**
 * Un défi de la Trame à l'écran (« Tenir à deux », lot 3 ; « Vérifier ensemble », DEC-132) :
 * consigne, plateau du défi, indices gratuits, puis la vérification demandée par l'équipe ou
 * l'élève. Le placement suit le geste tout de suite ; aucun verdict n'arrive avant « Vérifier
 * ensemble » (« Vérifier » sur le compte d'un élève). Après trois vérifications sans réussite,
 * l'indice passe au premier plan. L'adresse suit le mode du défi (équipe : « vous »).
 *
 * @param {object} p
 * @param {number} p.gameId
 * @param {{ type: string, unite: string, teamId?: number|null }} p.cible
 * @param {number} [p.delaiDebatSecondes] délai avant que le bouton s'allume (réglage)
 * @param {() => void} [p.onRetour]
 * @param {(reussite: object) => void} [p.onReussi]
 */
export function GLDefiPlayer({
  gameId,
  cible,
  delaiDebatSecondes = 0,
  onRetour = null,
  onReussi = null,
}) {
  const { defi, etat, error, busy, reussite, indice, enregistrer, demanderIndice } = useGlTrameDefi(
    { gameId, cible, onReussi },
  );
  const [indiceOuvert, setIndiceOuvert] = useState(false);
  const [dernierGeste, setDernierGeste] = useState(() => Date.now());
  const fini = defi?.statut === 'reussi';
  // Le défi vient de s'ouvrir : ses cartes se posent. Un toucher les pose toutes.
  const defiId = defi?.id ?? null;
  const [poses, setPoses] = useState(null);
  const posees = poses === defiId;
  const toutPoser = () => setPoses(defiId);
  // Déjà réussi avant de l'ouvrir : tout est en place d'un coup.
  const pose = fini ? (reussite ? '' : ' est-rouvert') : posees ? '' : ' is-pose';
  useEffect(() => {
    if (defiId == null) return undefined;
    const timer = setTimeout(() => setPoses(defiId), POSE_DES_CARTES_MS);
    return () => clearTimeout(timer);
  }, [defiId]);
  if (!defi) {
    return (
      <section className="gl-defi gl-gameplay-block" data-testid="gl-defi">
        {error ? <p className="gl-error-banner">{error}</p> : null}
        {busy ? (
          <p className="gl-hint" role="status">
            Chargement du défi…
          </p>
        ) : null}
        {onRetour ? (
          <GLButton type="button" variant="ghost" onClick={onRetour}>
            Retour aux défis
          </GLButton>
        ) : null}
      </section>
    );
  }
  const adresse = adresseDuMode(defi.mode);
  const t = textesVeillee(adresse);
  // L'état local (geste en cours d'envoi) prime sur celui du serveur, sans verdict.
  const vue = {
    ...defi,
    ...(etat || {}),
    ...(etat?.fleches
      ? {
          fleches: etat.fleches.map(
            (f) =>
              (defi.fleches || []).find((s) => s.de === f.de && s.vers === f.vers) || {
                ...f,
                classement: 'posee',
                message: '',
              },
          ),
        }
      : {}),
    ...(etat?.mesures ? { choix: etat.mesures } : {}),
  };
  /** Un geste : l'écran suit, l'envoi part, et le délai de débat repart. */
  const jouer = (prochain) => {
    setDernierGeste(Date.now());
    enregistrer(prochain);
  };
  const verification = etatDeVerification(defi, vue, t);
  const verifier = () =>
    enregistrer({ ...verification.etat, verifie: true }, { toutDeSuite: true });
  const Jeu =
    defi.type === 'alteree'
      ? Alteree
      : defi.type === 'reparer'
        ? Reparer
        : defi.type === 'ranger'
          ? Ranger
          : Tisser;
  // Ranger et les fils de l'adaptation portent un titre complet (« Le bon rôle · Savane »).
  const titreSeul = defi.type === 'ranger' || defi.type === 'adaptation';
  const coupDePouce =
    !fini && (Number(defi.verifications) || 0) >= VERIFICATIONS_AVANT_COUP_DE_POUCE;
  const ouvrirIndice = async () => {
    await demanderIndice();
    setIndiceOuvert(true);
  };
  const manquent = Number(defi.manquent) || 0;
  return (
    <section
      className={`gl-defi gl-gameplay-block${pose}`}
      onPointerDownCapture={posees ? undefined : toutPoser}
      data-testid="gl-defi"
      data-type={defi.type}
      data-adresse={adresse}
    >
      <header className="gl-defi__tete">
        <div>
          <h4>
            {titreSeul && defi.titre ? defi.titre : defi.libelle}
            {!titreSeul && defi.titre && defi.titre !== defi.libelle ? ` · ${defi.titre}` : ''}
            {defi.niveau ? ` · ${defi.niveau} cartes` : ''}
          </h4>
          <p className="gl-defi__consigne" data-testid="gl-defi-consigne">
            {typographieInsecable(consigneDuDefi(defi, adresse))}
          </p>
          {defi.critere && (defi.type === 'retisser' || defi.type === 'adaptation') ? (
            <p className="gl-hint" data-testid="gl-defi-critere">
              {typographieInsecable(t.critere(defi.critere))}
            </p>
          ) : null}
        </div>
        <div className="gl-inline-actions">
          {!fini && !coupDePouce ? (
            <GLButton
              type="button"
              variant="ghost"
              size="sm"
              onClick={ouvrirIndice}
              data-testid="gl-defi-indice"
            >
              Un indice
            </GLButton>
          ) : null}
          {onRetour ? (
            <GLButton type="button" variant="ghost" size="sm" onClick={onRetour}>
              Retour aux défis
            </GLButton>
          ) : null}
        </div>
      </header>
      {error ? <p className="gl-error-banner">{error}</p> : null}
      {coupDePouce ? (
        <div className="gl-defi__pouce" data-testid="gl-defi-coup-de-pouce">
          <p>{typographieInsecable(t.coupDePouce)}</p>
          <GLButton
            type="button"
            variant="primary"
            onClick={ouvrirIndice}
            data-testid="gl-defi-indice"
          >
            Un indice
          </GLButton>
        </div>
      ) : null}
      {indiceOuvert && indice ? (
        <p className="gl-defi__indice" role="status" data-testid="gl-defi-indice-texte">
          <GLPicto {...GL_PICTOS.piste} /> {typographieInsecable(indice.message)}
        </p>
      ) : null}
      {/* Au-dessus du plateau : la réussite se voit sans avoir à défiler. */}
      {fini ? (
        <Reussite vientDArriver={!!reussite}>
          <p>{texteDeReussite(reussite, adresse)}</p>
          {reussite?.pageGagnee?.feuilletCode ? (
            <GLPageGagnee
              gameId={gameId}
              feuilletCode={reussite.pageGagnee.feuilletCode}
              libelle={t.lireLaPage}
            />
          ) : null}
        </Reussite>
      ) : null}
      {!fini && manquent > 0 ? (
        <p className="gl-defi__manquent" role="status" data-testid="gl-trame-manquent">
          {t.manquent(manquent)}
        </p>
      ) : null}
      <Jeu
        defi={defi}
        vue={vue}
        jouer={jouer}
        adresse={adresse}
        indice={indiceOuvert ? indice : null}
      />
      {!fini ? (
        <Verification
          t={t}
          pret={verification.pret}
          compteur={verification.compteur}
          toutPlacer={verification.toutPlacer}
          delaiSecondes={delaiDebatSecondes}
          dernierGeste={dernierGeste}
          onVerifier={verifier}
        />
      ) : null}
    </section>
  );
}
