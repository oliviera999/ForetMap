import { useEffect, useMemo, useState } from 'react';
import '../styles/gl-seuil.css';
import { useGLVoyageur } from '../hooks/useGLVoyageur.js';
import { getGlSession } from '../services/apiGL.js';
import { isModuleEnabled } from '../constants/modules.js';
import { GLButton } from './ui/GLButton.jsx';
import { GLMascotAvatar } from './GLMascotAvatar.jsx';
import { GLRewardsPanel } from './GLRewardsPanel.jsx';
import { GLDefisCasePanel } from './tenir/GLDefisCasePanel.jsx';
import { GLDefisEntree } from './defis/GLDefisEntree.jsx';
import { GLCeQuiChange } from './tenir/GLCeQuiChange.jsx';
import { GLSeuilLettre, GLSeuilMentorat } from './GLSeuilPagesVoyageur.jsx';
import { GLSeuilGardeRobe } from './GLSeuilGardeRobe.jsx';
import { GLCopisteMarges, GLCopisteNouvelleNote, useCopisteMarges } from './GLCopisteMarges.jsx';
import { GLButDeLAnnee } from './tenir/GLButDeLAnnee.jsx';
import { GLVitalityCounts } from './GLVitalityDisplay.jsx';
import { GLIconePeinte } from './GLIconePeinte.jsx';
import { peupleDeLEquipe, tableDeJeuActive, useGlTableDeJeu } from '../utils/glTableDeJeu.js';
import {
  GL_VOYAGEUR_SFX_CHANGED_EVENT,
  isVoyageurSfxMuted,
  playVoyageurSound,
  setVoyageurSfxMuted,
} from '../utils/glVoyageurSounds.js';

const SEEN_LEVEL_KEY = 'gl_voyageur_seen_level';

const REGARD_META = {
  proche: { label: 'Regard du proche', emoji: '🍄', hint: 'observer, nommer, mesurer' },
  loin: { label: 'Regard du loin', emoji: '🦄', hint: 'raconter, relier, se souvenir' },
};

const EXPEDITION_STATUS = {
  live: 'Séance en cours : ton expédition est sur le chemin.',
  paused: 'Ton expédition campe entre deux séances. Ce que tu apprends ici te fait grandir.',
  draft: 'Ton expédition se prépare : la séance n’a pas encore commencé.',
  ended: 'Expédition terminée. La prochaine traversée se prépare.',
};

function formatTraverseeDate(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
}

// E19 — clé propre au compte (comme `GLCopisteMarges.jsx`) : sur une tablette partagée, le
// niveau déjà vu d'un élève ne doit pas masquer la montée de niveau d'un autre.
function seenLevelKey() {
  const id = getGlSession()?.auth?.userId;
  return id == null ? SEEN_LEVEL_KEY : `${SEEN_LEVEL_KEY}:${id}`;
}

function readSeenLevel() {
  try {
    const n = Number(localStorage.getItem(seenLevelKey()));
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch (_) {
    return null;
  }
}

function writeSeenLevel(level) {
  try {
    localStorage.setItem(seenLevelKey(), String(level));
  } catch (_) {
    // noop
  }
}

/**
 * Suggestions « Ce soir, tu peux… » : on pousse vers le regard le moins exercé, puis vers
 * l'autre, puis vers un sortilège prêt (ou le plateau si la séance est en cours).
 * Les onglets dont le module est éteint ne sont jamais proposés.
 */
export function buildSeuilSuggestions(data, modules) {
  if (!data) return [];
  const proche = data.regards?.proche?.points ?? 0;
  const loin = data.regards?.loin?.points ?? 0;
  const forProche = [
    { id: 'species', icon: '🦋', label: 'Étudie une espèce dans La nature', tab: 'biodiversite' },
    { id: 'glossary', icon: '📚', label: 'Apprends un mot du glossaire', tab: 'glossary' },
  ];
  const forLoin = [
    {
      id: 'carnet',
      icon: '📒',
      label: 'Relis tes pages',
      tab: 'selene-carnet',
      module: 'loreCarnetEnabled',
    },
    {
      id: 'journal',
      icon: '📔',
      label: 'Écris un article dans Mon journal',
      tab: 'my-journal',
      module: 'playerJournalEnabled',
    },
    {
      id: 'lore',
      icon: '📜',
      label: 'Découvre un mot du lexique du voyage',
      tab: 'lore-glossary',
      module: 'loreGlossaryEnabled',
    },
  ];
  const allowed = (s) => !s.module || isModuleEnabled(modules, s.module);
  const weakFirst = proche <= loin ? [forProche, forLoin] : [forLoin, forProche];
  const out = [];
  const first = weakFirst[0].find(allowed);
  const second = weakFirst[1].find(allowed);
  if (first) out.push(first);
  if (second) out.push(second);
  const readySpell = (data.grimoire || []).find((s) => s.unlocked && s.charged);
  if (readySpell) {
    out.push({
      id: 'spell',
      icon: readySpell.emoji,
      label: `Ton sortilège ${readySpell.name} est prêt`,
      anchor: 'gl-seuil-grimoire',
    });
  } else if (data.expedition?.gameStatus === 'live') {
    out.push({
      id: 'board',
      icon: '🗺️',
      label: 'Rejoins ton expédition sur le chemin',
      tab: 'maps',
    });
  }
  return out.slice(0, 3);
}

function LevelRing({ data }) {
  const span = Math.max(1, data.nextLevelAt - data.levelStart);
  const ratio = Math.min(1, Math.max(0, (data.points - data.levelStart) / span));
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  return (
    <div className="gl-seuil-ring" aria-hidden="true">
      <svg viewBox="0 0 120 120" width="132" height="132">
        <circle className="gl-seuil-ring__track" cx="60" cy="60" r={radius} />
        <circle
          className="gl-seuil-ring__fill"
          cx="60"
          cy="60"
          r={radius}
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - ratio)}
          transform="rotate(-90 60 60)"
        />
      </svg>
      <span className="gl-seuil-ring__center">
        <span className="gl-seuil-ring__emoji foretmap-emoji-text-mixed">{data.stage?.emoji}</span>
        <span className="gl-seuil-ring__level">Niveau {data.level}</span>
      </span>
    </div>
  );
}

function RegardBar({ regard, data }) {
  const meta = REGARD_META[regard];
  const value = data.regards?.[regard]?.points ?? 0;
  const total = Math.max(
    1,
    (data.regards?.proche?.points ?? 0) + (data.regards?.loin?.points ?? 0),
  );
  const sources = (data.regards?.[regard]?.sources || []).filter((s) => s.count > 0);
  return (
    <div className={`gl-seuil-regard gl-seuil-regard--${regard}`}>
      <div className="gl-seuil-regard__head">
        <span className="foretmap-emoji-text-mixed" aria-hidden>
          {meta.emoji}
        </span>{' '}
        <strong>{meta.label}</strong>
        <span className="gl-seuil-regard__value">{value} pt</span>
      </div>
      <div
        className="gl-seuil-regard__bar"
        role="progressbar"
        aria-label={`${meta.label} : ${value} points`}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={value}
      >
        <span style={{ width: `${Math.round((value / total) * 100)}%` }} />
      </div>
      {/* Jamais ce qu'on n'a pas fait : sans rien encore, la ligne dit ce qui fait grandir ici. */}
      <p className="gl-seuil-regard__hint">
        {sources.length
          ? sources.map((s) => `${s.label} : ${s.count}`).join(' · ')
          : `${meta.hint.charAt(0).toUpperCase()}${meta.hint.slice(1)}.`}
      </p>
    </div>
  );
}

function SpellCard({ spell, onCast, loadTargets }) {
  const [open, setOpen] = useState(false);
  const [targets, setTargets] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [justCast, setJustCast] = useState(false);

  const openPicker = async () => {
    setOpen(true);
    setMessage('');
    setTargets(null);
    try {
      setTargets(await loadTargets(spell.code));
    } catch (err) {
      setTargets({ items: [], emptyMessage: err?.message || 'Impossible de charger les cibles.' });
    }
  };

  const cast = async (target) => {
    setBusy(true);
    setMessage('');
    try {
      await onCast(spell.code, target.target);
      setOpen(false);
      setJustCast(true);
      playVoyageurSound('spell');
      setMessage(`${spell.emoji} ${spell.name} lancé sur « ${target.label} ».`);
    } catch (err) {
      setMessage(err?.message || 'Le sortilège a échoué.');
    } finally {
      setBusy(false);
    }
  };

  const horsPerimetre = spell.perimetre === 'hors_perimetre';
  let status;
  if (horsPerimetre) status = 'Réservé aux Deux Caravanes';
  else if (!spell.unlocked) status = `S’ouvre au niveau ${spell.levelRequired}`;
  else if (spell.charged && spell.targetKind === 'qcm')
    status = 'Prêt — se lance pendant une question';
  else if (spell.charged && spell.targetKind === 'fouille')
    status = 'Prêt — se lance depuis le plateau, en veillée (bouton Fouiller)';
  else if (spell.charged) status = 'Prêt';
  else if (spell.usedThisChapter)
    status = 'Déjà servi ce chapitre : revient à la prochaine traversée';
  else status = 'Se recharge à la prochaine traversée';

  return (
    <li
      className={`gl-seuil-spell${spell.unlocked && !horsPerimetre ? '' : ' is-locked'}${
        spell.unlocked && spell.charged ? ' is-ready' : ''
      }${justCast ? ' is-cast' : ''}`}
      data-spell={spell.code}
      onAnimationEnd={() => setJustCast(false)}
    >
      <div className="gl-seuil-spell__head">
        <span className="gl-seuil-spell__emoji foretmap-emoji-text-mixed" aria-hidden>
          {spell.unlocked ? spell.emoji : '🔒'}
        </span>
        <div>
          <strong>{spell.name}</strong>
          <span className={`gl-seuil-tag gl-seuil-tag--${spell.regard}`}>
            {REGARD_META[spell.regard]?.label}
          </span>
        </div>
      </div>
      <p className="gl-seuil-spell__desc">{spell.description}</p>
      <p className="gl-seuil-spell__status">{status}</p>
      {spell.unlocked &&
      spell.charged &&
      !['qcm', 'fouille', 'messager'].includes(spell.targetKind) &&
      !open ? (
        <GLButton type="button" variant="primary" size="sm" onClick={openPicker}>
          Lancer
        </GLButton>
      ) : null}
      {open ? (
        <div className="gl-seuil-spell__picker">
          {!targets ? (
            <p role="status">Recherche des cibles…</p>
          ) : targets.items?.length ? (
            <>
              <p className="gl-seuil-spell__pick-label">Sur quoi lancer {spell.name} ?</p>
              <ul className="gl-seuil-spell__targets">
                {targets.items.map((t) => (
                  <li key={t.target}>
                    <GLButton
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={busy}
                      onClick={() => cast(t)}
                    >
                      {t.label}
                      {t.effacementPct ? ` (effacé à ${t.effacementPct} %)` : ''}
                    </GLButton>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p>{targets.emptyMessage}</p>
          )}
          <GLButton type="button" variant="ghost" size="sm" onClick={() => setOpen(false)}>
            Fermer
          </GLButton>
        </div>
      ) : null}
      {message ? (
        <p className="gl-seuil-spell__message" role="status">
          {message}
        </p>
      ) : null}
    </li>
  );
}

/** Un sort du grimoire du voyageur prêt à servir. */
function estPret(spell) {
  return !!spell?.unlocked && !!spell?.charged && spell.perimetre !== 'hors_perimetre';
}

/** Prêt, et qui se lance d'ici (bouton « Lancer ») : ni pendant une question, ni du plateau. */
function seLanceDuSac(spell) {
  return estPret(spell) && !['qcm', 'fouille', 'messager'].includes(spell.targetKind);
}

/**
 * « Mon sac » — l'espace personnel de l'élève, en **deux états, un seul écran** (lot ecrans-8,
 * décision du 24/11 à 14 h 16).
 *
 * - **Fermé, pendant le tour** (`tour.ouvert`, pour la partie de l'élève) : posé sur la table de
 *   bois, dans la matière de son peuple. Seulement ce qui sert tout de suite : le sort du grimoire
 *   du voyageur qui se lance d'ici, sa bourse, « Rejoindre le chemin ». **Pendant une question**
 *   (`tour.question`), il se réduit à la Loupe : rien d'autre n'est consultable. Un geste fermé
 *   est absent, jamais grisé.
 * - **Ouvert, à la veillée** (aucun tour : entre deux séances, au camp, sans partie) : tout,
 *   étalé sur une toile près du feu — « Ce soir, tu peux… » en tête. Jamais de sac « vide » : la
 *   veillée montre ce qu'on peut faire, jamais ce qu'on n'a pas fait.
 *
 * L'interrupteur `modules.table_de_jeu_enabled` coupe l'habillage (sac, toile, lueur), pas le nom
 * ni les deux états de contenu.
 */
export function GLSeuilView({
  onNavigateTab,
  modules,
  /**
   * Les sortilèges du chapitre (catalogue et « Lancer un sortilège »), montés par `AppGL` :
   * depuis le lot ecrans-8, ils vivent ici, avec le grimoire du voyageur. `null` : le chapitre
   * n'en propose pas, le bloc est absent.
   */
  sortsDuChapitre = null,
  /**
   * Les pages à lire et à tenir : le carnet de la caravane, monté par `AppGL` quand une partie
   * « Tenir à deux » en cours le sert (le même qu'à « Le carnet › Pages de la caravane »).
   */
  pagesDeLaCaravane = null,
  /**
   * Le tour de la partie de l'élève, lu par `AppGL` dans l'état servi : `{ ouvert, question,
   * gameId }`. `null` ou sans tour ouvert : la veillée.
   */
  tour = null,
  /** La bourse de l'élève (celle de la barre) : `{ gemmes, coeurs, gemmesSeules }`, ou `null`. */
  bourse = null,
}) {
  const {
    data,
    loading,
    error,
    errorStatus,
    loadTargets,
    castSpell,
    ecrireLettre,
    retenterMentorat,
    gesteParure,
  } = useGLVoyageur();
  const exp = data?.expedition || null;
  // Fermé : un tour est ouvert pour **la partie de l'élève** (celle de son expédition).
  const ferme =
    !!tour?.ouvert &&
    !!exp?.gameId &&
    (tour.gameId == null || Number(tour.gameId) === Number(exp.gameId));
  const enQuestion = ferme && !!tour?.question;
  // Les marges du copiste (lot contenu-6) : lues à la veillée seulement.
  const copiste = useCopisteMarges({ actif: !!data && !ferme });
  const table = useGlTableDeJeu(tableDeJeuActive(modules));
  const [levelUp, setLevelUp] = useState(null);
  const [gesture, setGesture] = useState(null);
  const [sfxMuted, setSfxMuted] = useState(() => isVoyageurSfxMuted());
  const soundsAllowed = isModuleEnabled(modules, 'voyageurSoundsEnabled');

  useEffect(() => {
    const onChange = () => setSfxMuted(isVoyageurSfxMuted());
    window.addEventListener(GL_VOYAGEUR_SFX_CHANGED_EVENT, onChange);
    return () => window.removeEventListener(GL_VOYAGEUR_SFX_CHANGED_EVENT, onChange);
  }, []);

  // Le geste dure le temps de l'animation ; minuterie plutôt que `animationend`, qui ne
  // vient jamais quand l'élève a réduit les mouvements.
  useEffect(() => {
    if (!gesture) return undefined;
    const timer = setTimeout(() => setGesture(null), 1800);
    return () => clearTimeout(timer);
  }, [gesture]);

  // Le niveau atteint s'annonce à la veillée : pendant le tour, il attend (rien n'est perdu).
  useEffect(() => {
    if (!data?.level || ferme) return;
    const seen = readSeenLevel();
    if (seen != null && data.level > seen) {
      setLevelUp(data.level);
      playVoyageurSound('level-up');
    }
    if (seen == null || data.level > seen) writeSeenLevel(data.level);
  }, [data?.level, ferme]);

  const suggestions = useMemo(() => buildSeuilSuggestions(data, modules), [data, modules]);
  const nextSpell = useMemo(
    () => (data?.grimoire || []).find((s) => !s.unlocked) || null,
    [data?.grimoire],
  );

  if (loading && !data) {
    return (
      <div className="gl-seuil" role="status" aria-busy="true">
        <p className="gl-seuil__loading">Ton sac s’ouvre…</p>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="gl-seuil">
        <p className="gl-seuil__notice" role={errorStatus === 403 ? 'status' : 'alert'}>
          {errorStatus === 403
            ? 'Mon sac est l’espace personnel de l’élève : il montre son niveau et son expédition.'
            : error}
        </p>
      </div>
    );
  }

  const go = (s) => {
    if (s.tab) onNavigateTab?.(s.tab);
    else if (s.anchor) document.getElementById(s.anchor)?.scrollIntoView?.({ behavior: 'smooth' });
  };

  const peuple = exp ? peupleDeLEquipe({ type: exp.teamType }) : 'neutre';
  const aDesTraversees = !!data.traversees?.length || !!data.titres?.length;
  const racine = {
    className: `gl-seuil fade-in${table.active ? ` ${table.className}` : ''}`,
    style: table.style,
    'data-etat': ferme ? 'ferme' : 'ouvert',
    'data-peuple': peuple,
    'data-testid': 'gl-seuil',
  };
  const sorts = (liste) => (
    <ul className="gl-seuil-grimoire__list">
      {liste.map((spell) => (
        <SpellCard key={spell.code} spell={spell} onCast={castSpell} loadTargets={loadTargets} />
      ))}
    </ul>
  );

  if (ferme) {
    // Pendant une question : la Loupe seule (elle se lance sur la question, au-dessus des choix).
    const aMontrer = enQuestion
      ? (data.grimoire || []).filter((s) => s.code === 'loupe' && estPret(s))
      : (data.grimoire || []).filter(seLanceDuSac);
    return (
      <div {...racine}>
        <header className="gl-seuil__header">
          <div>
            <h2>Mon sac</h2>
          </div>
        </header>
        <section className="gl-seuil-sac" aria-label="Mon sac" data-testid="gl-seuil-sac">
          <GLIconePeinte
            cle={peuple === 'licorne' ? 'GL_sac_licorne_ferme' : 'GL_sac_gnome_ferme'}
            className="gl-seuil-sac__image"
          />
          {aMontrer.length ? sorts(aMontrer) : null}
          {enQuestion ? null : (
            <div className="gl-seuil-sac__gestes">
              {bourse ? (
                <span className="gl-seuil-sac__bourse" data-testid="gl-seuil-bourse">
                  <GLVitalityCounts
                    health={bourse.coeurs}
                    power={bourse.gemmes}
                    gemmesSeules={!!bourse.gemmesSeules}
                  />
                </span>
              ) : null}
              <GLButton type="button" variant="primary" onClick={() => onNavigateTab?.('maps')}>
                Rejoindre le chemin
              </GLButton>
            </div>
          )}
        </section>
      </div>
    );
  }

  return (
    <div {...racine}>
      <header className="gl-seuil__header">
        <div>
          <h2>Mon sac</h2>
          <p>Ton voyage avance à ton rythme, même entre deux séances.</p>
        </div>
        {soundsAllowed ? (
          <button
            type="button"
            className="gl-seuil__sfx"
            aria-pressed={!sfxMuted}
            onClick={() => setVoyageurSfxMuted(!sfxMuted)}
          >
            <span className="foretmap-emoji-text-mixed" aria-hidden>
              {sfxMuted ? '🔇' : '🔊'}
            </span>{' '}
            {sfxMuted ? 'Sons coupés' : 'Sons activés'}
          </button>
        ) : null}
      </header>

      {/* Sac ouvert : décor facultatif (aucune image versionnée : rien ne s'affiche sans elle). */}
      <GLIconePeinte
        cle={
          peuple === 'licorne'
            ? 'GL_sac_licorne_ouvert'
            : peuple === 'gnome'
              ? 'GL_sac_gnome_ouvert'
              : null
        }
        className="gl-seuil-sac__image gl-seuil-sac__image--ouvert"
      />

      {/* 1. « Ce soir, tu peux… » en tête. */}
      {suggestions.length ? (
        <section className="gl-seuil-tonight" aria-labelledby="gl-seuil-tonight">
          <h3 id="gl-seuil-tonight">Ce soir, tu peux…</h3>
          <ul>
            {suggestions.map((s) => (
              <li key={s.id}>
                <button type="button" className="gl-seuil-tonight__item" onClick={() => go(s)}>
                  <span className="foretmap-emoji-text-mixed" aria-hidden>
                    {s.icon}
                  </span>
                  <span>{s.label}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* Annonces du moment : une note au crayon reparue, un niveau atteint. */}
      <GLCopisteNouvelleNote marges={copiste.marges} tourOuvert={ferme} />

      {levelUp ? (
        <div className="gl-seuil-levelup" role="status">
          <span className="foretmap-emoji-text-mixed" aria-hidden>
            {data.stage?.emoji}
          </span>
          <div>
            <strong>Niveau {levelUp} atteint !</strong>
            <span> Tu es désormais {data.stage?.name}.</span>
          </div>
          <GLButton type="button" variant="ghost" size="sm" onClick={() => setLevelUp(null)}>
            Fermer
          </GLButton>
        </div>
      ) : null}

      {/* 2. Mon expédition (avec « Ce qui change » au camp). */}
      <section
        className="gl-seuil-face gl-seuil-face--expedition"
        aria-labelledby="gl-seuil-expedition"
      >
        <h3 id="gl-seuil-expedition">Mon expédition</h3>
        {exp ? (
          <div className="gl-seuil-expedition">
            <div className={`gl-seuil-mascot${gesture ? ` gl-seuil-mascot--${gesture.code}` : ''}`}>
              {gesture ? (
                <span className="gl-seuil-mascot__bubble" role="status">
                  {gesture.bubble?.[exp.teamType] || gesture.bubble?.gnome}
                </span>
              ) : null}
              <GLMascotAvatar
                mascotId={exp.mascotId}
                size={84}
                fallbackType={exp.teamType === 'unicorn' ? 'unicorn' : 'gnome'}
                fallbackLabel={exp.teamName}
              />
            </div>
            <div>
              <p className="gl-seuil-expedition__team">{exp.teamName}</p>
              <p className="gl-seuil-expedition__people">
                {exp.teamType === 'unicorn' ? 'Peuple des licornes' : 'Peuple des gnomes'}
                {exp.chapterTitle ? ` · ${exp.chapterTitle}` : ''}
              </p>
              <p className={`gl-seuil-expedition__status is-${exp.gameStatus}`}>
                {EXPEDITION_STATUS[exp.gameStatus] || EXPEDITION_STATUS.paused}
              </p>
              {exp.teammates?.length ? (
                <p className="gl-seuil-expedition__mates">Avec : {exp.teammates.join(', ')}</p>
              ) : null}
              {exp.gameStatus === 'live' ? (
                <GLButton type="button" variant="primary" onClick={() => onNavigateTab?.('maps')}>
                  Rejoindre le chemin
                </GLButton>
              ) : null}
              {/* Au camp (M8) : ce qui change au chapitre suivant — ton peuple, tes sorts, le plateau. */}
              {exp.gameId && exp.tenir && exp.gameStatus === 'ended' ? (
                <GLCeQuiChange gameId={exp.gameId} />
              ) : null}
              {data.gestures?.length ? (
                <div className="gl-seuil-gestures" aria-label="Gestes de la mascotte">
                  {data.gestures.map((g) =>
                    g.unlocked ? (
                      <button
                        key={g.code}
                        type="button"
                        className="gl-seuil-gesture"
                        onClick={() => {
                          setGesture(g);
                          playVoyageurSound(`gesture-${g.code}`, { people: exp.teamType });
                        }}
                      >
                        <span className="foretmap-emoji-text-mixed" aria-hidden>
                          {g.emoji}
                        </span>{' '}
                        {g.name}
                      </button>
                    ) : (
                      <span key={g.code} className="gl-seuil-gesture is-locked">
                        🔒 {g.name} · niveau {g.levelRequired}
                      </span>
                    ),
                  )}
                </div>
              ) : null}
            </div>
          </div>
        ) : (
          <p className="gl-seuil-expedition__none">
            Ton compagnon t’attend à la prochaine traversée : ton professeur formera les
            expéditions. En attendant, ton voyage continue ici.
          </p>
        )}
      </section>

      {/* 3. Les pages à lire et à tenir : le carnet de la caravane. */}
      {pagesDeLaCaravane}

      {/* 4. Mon grimoire : les sorts du chapitre, puis le grimoire du voyageur. */}
      {sortsDuChapitre}

      {data.grimoire?.length ? (
        <section
          className="gl-seuil-grimoire"
          id="gl-seuil-grimoire"
          aria-labelledby="gl-seuil-gri"
          data-gl-tour="seuil-grimoire"
        >
          <h3 id="gl-seuil-gri">Grimoire du voyageur</h3>
          <p className="gl-seuil-grimoire__intro">
            Tes sortilèges à toi, hors des chapitres. Ils s’ouvrent avec ton niveau et se rechargent
            quand tu apprends de nouvelles choses.
          </p>
          {sorts(data.grimoire)}
        </section>
      ) : null}

      {/* 5 et 6. Ensemble unifié (M23) : Lettre et Mentorat, payés une fois, rejoués sans repayer. */}
      <GLSeuilLettre
        key={`lettre-${data.lettre?.id}-${data.lettre?.statut}`}
        lettre={data.lettre}
        onEcrire={ecrireLettre}
      />
      <GLSeuilMentorat mentorat={data.mentorat} onRetenter={retenterMentorat} />

      {/* 7. Les marges du copiste : une note au crayon reparaît à chaque page tenue par la caravane. */}
      <GLCopisteMarges marges={copiste.marges} tourOuvert={ferme} />

      {/* 8. Mes défis : ceux de la Trame (à son rythme), puis le défi de case à préparer. */}
      {exp?.gameId && exp.tenir ? <GLDefisEntree gameId={exp.gameId} /> : null}
      {exp?.gameId ? <GLDefisCasePanel gameId={exp.gameId} /> : null}

      {/* 9. Moi, en voyage : le niveau et les deux regards. */}
      <section
        className="gl-seuil-face gl-seuil-face--moi"
        aria-labelledby="gl-seuil-moi"
        data-gl-tour="seuil-moi"
      >
        <h3 id="gl-seuil-moi">Moi, en voyage</h3>
        <div className="gl-seuil-face__identity">
          <LevelRing data={data} />
          <div>
            <p className="gl-seuil-face__stage">{data.stage?.name}</p>
            <p className="gl-seuil-face__affinity">
              <span className="foretmap-emoji-text-mixed" aria-hidden>
                {data.affinity?.emoji}
              </span>{' '}
              {data.affinity?.label}
            </p>
            <p className="gl-seuil-face__next">
              Encore <strong>{data.pointsToNextLevel}</strong> point(s) avant le niveau{' '}
              {data.level + 1}.
            </p>
            {nextSpell ? (
              <p className="gl-seuil-face__unlock">
                Au niveau {nextSpell.levelRequired} : le sortilège {nextSpell.emoji}{' '}
                {nextSpell.name}.
              </p>
            ) : null}
          </div>
        </div>
        <RegardBar regard="proche" data={data} />
        <RegardBar regard="loin" data={data} />
      </section>

      {/* 10. Mes traversées et mes badges. Sans traversée ni titre, la liste est absente (jamais
          de bloc vide) : les badges restent. */}
      <section
        className="gl-seuil-traversees"
        aria-labelledby={aDesTraversees ? 'gl-seuil-trav' : undefined}
      >
        {aDesTraversees ? <h3 id="gl-seuil-trav">Mes traversées</h3> : null}
        {data.traversees?.length ? (
          <ul className="gl-seuil-traversees__list">
            {data.traversees.map((t) => (
              <li key={t.gameId} className="gl-seuil-traversee">
                <GLMascotAvatar
                  mascotId={t.mascotId}
                  size={48}
                  fallbackType={t.teamType === 'unicorn' ? 'unicorn' : 'gnome'}
                  fallbackLabel={t.teamName}
                />
                <div>
                  <p className="gl-seuil-traversee__team">{t.teamName}</p>
                  <p className="gl-seuil-traversee__meta">
                    {t.chapterTitle || t.gameName}
                    {formatTraverseeDate(t.endedAt) ? ` · ${formatTraverseeDate(t.endedAt)}` : ''}
                  </p>
                  {t.teammates?.length ? (
                    <p className="gl-seuil-traversee__meta">Avec : {t.teammates.join(', ')}</p>
                  ) : null}
                  {t.titres?.length ? (
                    <p className="gl-seuil-traversee__titres">{t.titres.join(' · ')}</p>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        ) : null}
        {data.titres?.length ? (
          <div className="gl-seuil-honneurs" data-testid="gl-seuil-honneurs">
            <p className="gl-seuil-traversee__meta">
              Titres : {data.titres.map((t) => t.libelle).join(' · ')}
            </p>
          </div>
        ) : null}
        {/* Badges individuels (moteur commun) : paliers Fil / Nœud / Étoffe, célébration privée. */}
        <GLRewardsPanel modules={modules} title="Mes badges" headingLevel={3} />
      </section>

      {/* 11 et 12. M19 : les parures gardées toute l'année, puis le but de l'année (jamais un bouton). */}
      <GLSeuilGardeRobe gardeRobe={data.gardeRobe} onGeste={gesteParure} />
      <GLButDeLAnnee but={data.butDeLAnnee} />
    </div>
  );
}
