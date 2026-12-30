import { useEffect, useMemo, useRef, useState } from 'react';
import '../styles/gl-seuil.css';
import { useGLVoyageur } from '../hooks/useGLVoyageur.js';
import { getGlSession } from '../services/apiGL.js';
import { isModuleEnabled } from '../constants/modules.js';
import { GLButton } from './ui/GLButton.jsx';
import { GLMascotAvatar } from './GLMascotAvatar.jsx';
import { GLSeuilBadges } from './GLSeuilBadges.jsx';
import { GLSeuilButEnJauge, GLSeuilSortDuSac, useSortsDuSac } from './GLSeuilSorts.jsx';
import { GLDefisCasePanel } from './tenir/GLDefisCasePanel.jsx';
import { GLDefisEntree } from './defis/GLDefisEntree.jsx';
import { GLCeQuiChange } from './tenir/GLCeQuiChange.jsx';
import { GLRoleDuJourSac } from './tenir/GLRoleDuJourSac.jsx';
import { GLSeuilLettre, GLSeuilMentorat } from './GLSeuilPagesVoyageur.jsx';
import { GLSeuilPages } from './GLSeuilPages.jsx';
import { GLSeuilGardeRobe } from './GLSeuilGardeRobe.jsx';
import { GLCopisteMarges, GLCopisteNouvelleNote, useCopisteMarges } from './GLCopisteMarges.jsx';
import { GLAlbumOlu, useAlbumOlu } from './GLAlbumOlu.jsx';
import { GLVitalityCounts } from './GLVitalityDisplay.jsx';
import { GLIconePeinte } from './GLIconePeinte.jsx';
import { GLPicto, GLPictoSort, GL_PICTOS, cleIconeSort } from './GLPicto.jsx';
import { nomDuMonde } from '../../shared/glMondeCore.js';
import { peupleDeLEquipe, tableDeJeuActive, useGlTableDeJeu } from '../utils/glTableDeJeu.js';
import {
  GL_VOYAGEUR_SFX_CHANGED_EVENT,
  isVoyageurSfxMuted,
  playVoyageurSound,
  setVoyageurSfxMuted,
} from '../utils/glVoyageurSounds.js';

const SEEN_LEVEL_KEY = 'gl_voyageur_seen_level';

const REGARD_META = {
  proche: { label: 'Regard du proche', emoji: '🍄', picto: GL_PICTOS.regardProche },
  loin: { label: 'Regard du loin', emoji: '🦄', picto: GL_PICTOS.regardLoin },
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
 * l'autre, puis vers un sort prêt (ou le plateau si la séance est en cours).
 * Les onglets dont le module est éteint ne sont jamais proposés. Chaque libellé finit la phrase du
 * titre : un verbe à l'infinitif, sans majuscule.
 */
export function buildSeuilSuggestions(data, modules) {
  if (!data) return [];
  const proche = data.regards?.proche?.points ?? 0;
  const loin = data.regards?.loin?.points ?? 0;
  const forProche = [
    {
      id: 'species',
      icon: '🦋',
      picto: GL_PICTOS.espece,
      label: 'étudier une espèce dans La nature',
      tab: 'biodiversite',
    },
    {
      id: 'glossary',
      icon: '📚',
      picto: GL_PICTOS.glossaire,
      label: 'apprendre un mot du glossaire',
      tab: 'glossary',
    },
  ];
  const forLoin = [
    {
      id: 'carnet',
      icon: '📒',
      picto: GL_PICTOS.carnet,
      label: 'relire tes pages',
      tab: 'selene-carnet',
      module: 'loreCarnetEnabled',
    },
    {
      id: 'journal',
      icon: '📔',
      picto: GL_PICTOS.journal,
      label: 'écrire un article dans Mon journal',
      tab: 'my-journal',
      module: 'playerJournalEnabled',
    },
    {
      id: 'lore',
      icon: '📜',
      picto: GL_PICTOS.lexique,
      label: 'découvrir un mot du lexique du voyage',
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
      picto: { cle: cleIconeSort(readySpell.code), repli: readySpell.emoji || '' },
      label: `voir ton sort ${readySpell.name}\u00a0: il est prêt`,
      anchor: 'gl-seuil-grimoire',
    });
  } else if (data.expedition?.gameStatus === 'live') {
    out.push({
      id: 'board',
      icon: '🗺️',
      picto: GL_PICTOS.chemin,
      label: 'rejoindre ton expédition sur le chemin',
      tab: 'maps',
    });
  }
  return out.slice(0, 3);
}

/** « point » ou « points », selon le nombre. */
const points = (n) => `${n} point${Number(n) > 1 ? 's' : ''}`;

/**
 * « La prochaine chose qui s'ouvre », une seule (`DEC-108`) : le sort du voyageur ou le
 * geste de mascotte au niveau requis le plus proche au-dessus de celui de l'élève. Un sort hors
 * périmètre (Messager) n'est jamais annoncé ; un geste ne l'est que si l'élève a une équipe (la
 * mascotte est la sienne). Fonction pure.
 *
 * @returns {{ niveau: number, chose: string }|null}
 */
export function prochaineOuverture(data) {
  if (!data) return null;
  const niveau = Number(data.level) || 1;
  const sorts = (data.grimoire || [])
    .filter((s) => !s.unlocked && s.perimetre !== 'hors_perimetre')
    .map((s) => ({ niveau: Number(s.levelRequired), chose: `le sort ${s.emoji} ${s.name}` }));
  const gestes = data.expedition
    ? (data.gestures || [])
        .filter((g) => !g.unlocked)
        .map((g) => ({ niveau: Number(g.levelRequired), chose: `le geste ${g.emoji} ${g.name}` }))
    : [];
  return (
    [...sorts, ...gestes]
      .filter((c) => Number.isFinite(c.niveau) && c.niveau > niveau)
      .sort((a, b) => a.niveau - b.niveau)[0] || null
  );
}

/** Un regard sur une ligne : son nom, sa jauge, ses points. */
function RegardBar({ regard, data }) {
  const meta = REGARD_META[regard];
  const value = data.regards?.[regard]?.points ?? 0;
  const total = Math.max(
    1,
    (data.regards?.proche?.points ?? 0) + (data.regards?.loin?.points ?? 0),
  );
  return (
    <div className={`gl-seuil-regard gl-seuil-regard--${regard}`}>
      <span className="gl-seuil-regard__nom">
        <GLPicto {...meta.picto} /> {meta.label}
      </span>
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
      <span className="gl-seuil-regard__value">{value} pt</span>
    </div>
  );
}

/**
 * « Moi, en voyage », en deux lignes dans « Mon expédition » (`DEC-108`) : le niveau, puis les
 * deux regards. Les sources d'un regard ne sont plus détaillées ici.
 */
function MoiEnVoyage({ data }) {
  return (
    <div className="gl-seuil-moi" data-gl-tour="seuil-moi" data-testid="gl-seuil-moi">
      <p className="gl-seuil-moi__niveau">
        <span className="foretmap-emoji-text-mixed" aria-hidden>
          {data.stage?.emoji}
        </span>{' '}
        <strong data-testid="gl-seuil-niveau">Niveau {data.level}</strong>
        {data.stage?.name ? <> · {data.stage.name}</> : null}
        {data.affinity?.label ? (
          <span className="gl-seuil-moi__penchant">
            {' · '}
            <span className="foretmap-emoji-text-mixed" aria-hidden>
              {data.affinity.emoji}
            </span>{' '}
            {data.affinity.label}
          </span>
        ) : null}
        {'. '}
        Encore <strong>{points(data.pointsToNextLevel)}</strong> avant le niveau {data.level + 1}.
      </p>
      <div className="gl-seuil-moi__regards">
        <RegardBar regard="proche" data={data} />
        <RegardBar regard="loin" data={data} />
      </div>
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
      setMessage(err?.message || 'Le sort n’est pas parti. Réessaie.');
    } finally {
      setBusy(false);
    }
  };

  // Seuls les sorts prêts arrivent ici (`estPret`) : plus aucun verrou, plus aucun « réservé »
  // (`DEC-108`). Un sort lancé pendant la visite garde sa carte, le temps de lire son retour.
  let status;
  if (spell.charged && spell.targetKind === 'qcm') status = 'Prêt — se lance pendant une question';
  else if (spell.charged && spell.targetKind === 'fouille')
    status = 'Prêt — se lance depuis le paysage, en veillée (bouton Fouiller)';
  else if (spell.charged) status = 'Prêt';
  else if (spell.usedThisChapter)
    status = 'Déjà servi dans ce monde : revient à la prochaine traversée';
  else status = 'Se recharge à la prochaine traversée';

  return (
    <li
      className={`gl-seuil-spell${spell.charged ? ' is-ready' : ''}${justCast ? ' is-cast' : ''}`}
      data-spell={spell.code}
      onAnimationEnd={() => setJustCast(false)}
    >
      <div className="gl-seuil-spell__head">
        <span className="gl-seuil-spell__emoji" aria-hidden>
          <GLPictoSort sort={spell} repli={spell.emoji || ''} />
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
      {seLanceDuSac(spell) && !open ? (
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
                      {t.effacementPct ? ' (pâlie)' : ''}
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
 *   bois, dans la matière de son peuple. Seulement ce qui sert tout de suite, dans cet ordre : son
 *   rôle du jour et son geste, sa bourse et « Rejoindre le chemin », puis un sort du voyageur, s'il
 *   se lance d'ici et a une cible à cet instant. **Pendant une question**
 *   (`tour.question`), il se réduit à la Loupe : rien d'autre n'est consultable. Un geste fermé
 *   est absent, jamais grisé.
 * - **Ouvert, à la veillée** (aucun tour : entre deux séances, au camp, sans partie) : étalé
 *   sur une toile près du feu, en **trois cartes** (`DEC-108`, lot compte-2) — « Ce soir, tu
 *   peux… », « Mon expédition » (l'équipe, le niveau et les regards en deux lignes, et **une
 *   seule** ligne pour la prochaine chose qui s'ouvre), « Mes sorts » (ceux qui se jouent d'ici).
 *   En bas, deux lignes : « Mes badges » (repliée) et « Les pages de la caravane » (un lien).
 *   Aucun élément verrouillé ni réservé n'est montré. Jamais de sac « vide » : la veillée montre
 *   ce qu'on peut faire, jamais ce qu'on n'a pas fait.
 *
 * L'interrupteur `modules.table_de_jeu_enabled` coupe l'habillage (sac, toile, lueur), pas le nom
 * ni les deux états de contenu.
 */
export function GLSeuilView({
  onNavigateTab,
  modules,
  /**
   * Hors « Tenir à deux » seulement : les sorts du chapitre (catalogue et « Lancer un
   * sort »), montés par `AppGL`. En « Tenir », le grimoire du chapitre est sur la tablette
   * de l'équipe, au bon moment : « Mon sac » n'en garde que les sorts qui se jouent d'ici.
   */
  sortsDuChapitre = null,
  /**
   * Les pages de la caravane, en une ligne : `{ tenues, total }`, lus par `AppGL` dans la chasse
   * servie (partie « Tenir à deux » en cours). La liste des indices vit à « Le carnet › Les pages
   * de la caravane » : la ligne y mène. `null` : pas de ligne.
   */
  pagesDeLaCaravane = null,
  /**
   * Ouvre l'assistant de lancement sur un sort du chapitre (`code`). `null` : l'élève ne peut pas
   * lancer maintenant — aucun sort du chapitre n'est montré.
   */
  onLancerSort = null,
  /**
   * Le tour de la partie de l'élève, lu par `AppGL` dans l'état servi : `{ ouvert, question,
   * gameId }`. `null` ou sans tour ouvert : la veillée.
   */
  tour = null,
  /** La bourse de l'élève (celle de la barre) : `{ gemmes, coeurs, gemmesSeules }`, ou `null`. */
  bourse = null,
  /**
   * Plateau de la partie de l'élève, pour la table de son monde (lot fonds-1, `DEC-173`) ; `null`
   * tant que la partie se charge. Omis : sans partie, `GL_table_bois`.
   */
  plateau = undefined,
  /** Où descendre à l'arrivée (un avis de la cloche) : `badges`, `sorts`, ou `null`. */
  endroit = null,
  onEndroitAtteint = null,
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
    reload,
  } = useGLVoyageur();
  const exp = data?.expedition || null;
  // Fermé : un tour est ouvert pour **la partie de l'élève** (celle de son expédition).
  const ferme =
    !!tour?.ouvert &&
    !!exp?.gameId &&
    (tour.gameId == null || Number(tour.gameId) === Number(exp.gameId));
  const enQuestion = ferme && !!tour?.question;
  // Les sorts du chapitre qui se jouent d'ici : à la veillée d'une partie « Tenir » en cours.
  const gemmes = bourse?.gemmes ?? null;
  const sortsDuSac = useSortsDuSac({
    gameId: exp?.gameId ?? null,
    actif: !!exp?.tenir && exp.gameStatus === 'live' && !ferme && !!onLancerSort,
    relire: gemmes,
  });
  // Les sorts du voyageur lancés pendant cette visite : leur carte reste, avec son retour.
  const [lances, setLances] = useState(() => new Map());
  // La bourse a bougé (un sort payé depuis l'assistant) : sa suite arrive (Lettre, Mentorat).
  const gemmesVues = useRef(gemmes);
  useEffect(() => {
    if (gemmesVues.current === gemmes) return;
    const avant = gemmesVues.current;
    gemmesVues.current = gemmes;
    if (avant != null && gemmes != null && !ferme) reload();
  }, [gemmes, ferme, reload]);
  // Les marges du copiste (lot contenu-6) : lues à la veillée seulement.
  const copiste = useCopisteMarges({ actif: !!data && !ferme });
  // L'album d'Olu (`DEC-198`) : de même, à la veillée seulement.
  const { album } = useAlbumOlu({ actif: !!data && !ferme });
  // « Mes badges » attend sa propre lecture : c'est la ligne elle-même qui s'ouvre et défile.
  const versLesSorts = !!data && endroit === 'sorts';
  useEffect(() => {
    if (!versLesSorts) return;
    document.getElementById('gl-seuil-grimoire')?.scrollIntoView?.({ behavior: 'smooth' });
    onEndroitAtteint?.();
  }, [versLesSorts, onEndroitAtteint]);
  // Sac fermé pendant un tour : rien à montrer, et rien ne s'ouvrira tout seul après.
  const oublierEndroit = ferme && !!endroit;
  useEffect(() => {
    if (oublierEndroit) onEndroitAtteint?.();
  }, [oublierEndroit, onEndroitAtteint]);
  const table = useGlTableDeJeu(tableDeJeuActive(modules), plateau);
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
  const prochaine = useMemo(() => prochaineOuverture(data), [data]);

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
  const lancer = (code, cible) => {
    const sort = (data.grimoire || []).find((s) => s.code === code);
    if (sort) setLances((avant) => new Map(avant).set(code, sort));
    return castSpell(code, cible);
  };
  const cartesDuVoyageur = (liste, onCast = castSpell) =>
    liste.map((spell) => (
      <SpellCard key={spell.code} spell={spell} onCast={onCast} loadTargets={loadTargets} />
    ));
  const sorts = (liste) => <ul className="gl-seuil-grimoire__list">{cartesDuVoyageur(liste)}</ul>;

  if (ferme) {
    // Pendant une question : la Loupe seule (elle se lance sur la question, au-dessus des choix).
    const aMontrer = enQuestion
      ? (data.grimoire || []).filter((s) => s.code === 'loupe' && estPret(s))
      : (data.grimoire || []).filter((s) => seLanceDuSac(s) && s.aUneCible !== false);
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
          <GLRoleDuJourSac gameId={exp.gameId} cache={enQuestion} />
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
          {aMontrer.length ? sorts(aMontrer) : null}
        </section>
      </div>
    );
  }

  // --- Le sac ouvert, en trois cartes (`DEC-108`) ------------------------------------------------
  const gestesOuverts = (data.gestures || []).filter((g) => g.unlocked);
  // Les sorts du voyageur prêts (et ceux lancés pendant la visite, le temps de lire leur retour).
  // « Seconde chance » quitte le grimoire dès que plus aucune fiche n'attend (`DEC-193`) : sa
  // carte reste quand même, éteinte, le temps de lire son retour.
  const grimoire = data.grimoire || [];
  const sortsDuVoyageur = [
    ...[...lances.values()]
      .filter((s) => !grimoire.some((g) => g.code === s.code))
      .map((s) => ({ ...s, charged: false, usedThisChapter: true })),
    ...grimoire.filter((s) => estPret(s) || lances.has(s.code)),
  ];
  // La Consécration en jauge, tant qu'elle n'est pas elle-même dans les sorts qui se lancent.
  const butEnJauge =
    !!data.butDeLAnnee?.nom && !sortsDuSac.some((s) => s.code === data.butDeLAnnee.code);
  const aDesSorts =
    sortsDuVoyageur.length > 0 ||
    sortsDuSac.length > 0 ||
    butEnJauge ||
    !!data.lettre ||
    !!data.mentorat;
  const pagesTotal = Math.max(0, Math.trunc(Number(pagesDeLaCaravane?.total) || 0));
  const pagesTenues = Math.max(0, Math.trunc(Number(pagesDeLaCaravane?.tenues) || 0));

  return (
    <div {...racine}>
      <header className="gl-seuil__header">
        <div>
          <h2>Mon sac</h2>
          <p>Ton voyage avance à ton rythme, même entre deux séances.</p>
        </div>
        {soundsAllowed ? (
          <GLButton
            type="button"
            variant="secondary"
            size="sm"
            aria-pressed={!sfxMuted}
            onClick={() => setVoyageurSfxMuted(!sfxMuted)}
          >
            <GLPicto {...(sfxMuted ? GL_PICTOS.sonCoupe : GL_PICTOS.son)} />{' '}
            {sfxMuted ? 'Sons coupés' : 'Sons activés'}
          </GLButton>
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

      {/* Les pages arrivées, puis la page du soir. `plateau` à `null` : la partie se charge
          encore, un tour est peut-être ouvert — on attend de le savoir. */}
      {plateau !== null && isModuleEnabled(modules, 'loreCarnetEnabled') ? (
        <GLSeuilPages
          gameId={exp?.gameId ?? null}
          teamId={exp?.teamId ?? null}
          onNavigateTab={onNavigateTab}
        />
      ) : null}

      {/* 1. « Ce soir, tu peux… » en tête. */}
      {suggestions.length ? (
        <section className="gl-seuil-tonight" aria-labelledby="gl-seuil-tonight">
          <h3 id="gl-seuil-tonight">Ce soir, tu peux…</h3>
          <ul>
            {suggestions.map((s) => (
              <li key={s.id}>
                <button type="button" className="gl-seuil-tonight__item" onClick={() => go(s)}>
                  {s.picto ? (
                    <GLPicto {...s.picto} />
                  ) : (
                    <span className="foretmap-emoji-text-mixed" aria-hidden>
                      {s.icon}
                    </span>
                  )}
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

      {/* 2. Mon expédition : l'équipe, le niveau et les regards, la prochaine chose qui s'ouvre. */}
      <section
        className="gl-seuil-face gl-seuil-face--expedition"
        aria-labelledby="gl-seuil-expedition"
        data-testid="gl-seuil-carte-expedition"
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
                imageSrc={exp.mascotImage}
                imageCadre={exp.mascotCadre}
              />
            </div>
            <div>
              <p className="gl-seuil-expedition__team">{exp.teamName}</p>
              <p className="gl-seuil-expedition__people">
                {exp.teamType === 'unicorn' ? 'Peuple des licornes' : 'Peuple des gnomes'}
                {exp.chapterTitle ? ` · ${nomDuMonde(exp.chapterTitle, exp.chapterPlateau)}` : ''}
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
              {/* Les gestes de mascotte ouverts ; un geste pas encore ouvert n'est pas montré. */}
              {gestesOuverts.length ? (
                <div className="gl-seuil-gestures" aria-label="Gestes de la mascotte">
                  {gestesOuverts.map((g) => (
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
                  ))}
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
        <MoiEnVoyage data={data} />
        {prochaine ? (
          <p className="gl-seuil-prochaine" data-testid="gl-seuil-prochaine">
            Au niveau {prochaine.niveau} : {prochaine.chose}.
          </p>
        ) : null}
      </section>

      {/* 3. Mes sorts : seulement ceux qui se jouent d'ici, et le but de l'année en jauge. */}
      {aDesSorts ? (
        <section
          className="gl-seuil-grimoire"
          id="gl-seuil-grimoire"
          aria-labelledby="gl-seuil-gri"
          data-gl-tour="seuil-grimoire"
          data-testid="gl-seuil-carte-sorts"
        >
          <h3 id="gl-seuil-gri">Mes sorts</h3>
          {sortsDuVoyageur.length || sortsDuSac.length || butEnJauge ? (
            <ul className="gl-seuil-grimoire__list">
              {cartesDuVoyageur(sortsDuVoyageur, lancer)}
              {sortsDuSac.map((sort) => (
                <GLSeuilSortDuSac key={sort.code} sort={sort} onLancer={onLancerSort} />
              ))}
              {butEnJauge ? <GLSeuilButEnJauge but={data.butDeLAnnee} gemmes={gemmes} /> : null}
            </ul>
          ) : null}
          {/* Ensemble unifié (M23) : Lettre et Mentorat, payés une fois, rejoués sans repayer. */}
          <GLSeuilLettre
            key={`lettre-${data.lettre?.id}-${data.lettre?.statut}`}
            lettre={data.lettre}
            onEcrire={ecrireLettre}
            enCarte
          />
          <GLSeuilMentorat mentorat={data.mentorat} onRetenter={retenterMentorat} enCarte />
        </section>
      ) : null}

      {/* Hors « Tenir à deux » : le grimoire du chapitre reste ici (pas de tablette d'équipe). */}
      {exp?.tenir ? null : sortsDuChapitre}

      {/* Les marges du copiste : une note au crayon reparaît à chaque page tenue par la caravane. */}
      <GLCopisteMarges marges={copiste.marges} tourOuvert={ferme} />

      {/* L'album d'Olu : une page au camp de chaque monde, sur une ligne repliée. */}
      <GLAlbumOlu album={album} tourOuvert={ferme} />

      {/* Mes défis : ceux de la Trame (à son rythme), puis le défi de case à préparer. */}
      {exp?.gameId && exp.tenir ? (
        <GLDefisEntree gameId={exp.gameId} adresse="tu" table={table.active} plateau={plateau} />
      ) : null}
      {exp?.gameId ? <GLDefisCasePanel gameId={exp.gameId} /> : null}

      {/* Mes traversées et mes titres : absents tant qu'il n'y en a pas (jamais de bloc vide). */}
      {aDesTraversees ? (
        <section className="gl-seuil-traversees" aria-labelledby="gl-seuil-trav">
          <h3 id="gl-seuil-trav">Mes traversées</h3>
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
                      {t.chapterTitle ? nomDuMonde(t.chapterTitle, t.chapterPlateau) : t.gameName}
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
        </section>
      ) : null}

      {/* M19 : les parures gardées toute l'année (rien tant que la garde-robe est vide). */}
      <GLSeuilGardeRobe gardeRobe={data.gardeRobe} onGeste={gesteParure} />

      {/* En bas, deux lignes : les badges (repliés), les pages de la caravane (un lien). */}
      <div className="gl-seuil-lignes" data-testid="gl-seuil-lignes">
        {/* Badges individuels (moteur commun) : paliers Fil / Nœud / Étoffe, célébration privée. */}
        <GLSeuilBadges
          modules={modules}
          ouvrir={endroit === 'badges'}
          onOuvert={onEndroitAtteint}
        />
        {pagesTotal > 0 ? (
          <div className="gl-seuil-repli">
            <button
              type="button"
              className="gl-seuil-repli__ligne gl-seuil-repli__ligne--lien"
              onClick={() => onNavigateTab?.('pages-caravane')}
              data-testid="gl-seuil-pages-ligne"
            >
              <span>
                Les pages de la caravane : {pagesTenues} tenue{pagesTenues > 1 ? 's' : ''} sur{' '}
                {pagesTotal}
              </span>
              <span
                className="gl-seuil-repli__chevron gl-seuil-repli__chevron--lien"
                aria-hidden="true"
              />
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
