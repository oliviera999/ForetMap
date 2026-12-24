// Feuilles du jeu chargées avec l'application, pas à l'écran de connexion (`DEC-146`).
import '../../styles/gl-tenir.css';
// La table de jeu (lot ecrans-7) : après `gl-tenir.css`, elle l'habille sous `.gl-table`.
import '../../styles/gl-table.css';
import { useCallback, useEffect, useState } from 'react';
import { apiGL, apiGLAvecJeton } from '../../services/apiGL.js';
import { messagePourEquipe } from '../../constants/glPanneReseau.js';
import { GLButton } from '../ui/GLButton.jsx';
import { GLLogo } from '../GLLogo.jsx';
import { GLMascotAvatar } from '../GLMascotAvatar.jsx';
import { buildTeamSession, normalizeClassCode } from '../../utils/glTeamSession.js';
import { tableDeJeuActive, useGlTableDeJeu } from '../../utils/glTableDeJeu.js';

const PEUPLES = { gnome: 'Gnomes', unicorn: 'Licornes' };
/** Relecture de la demande pendant l'attente (ms) : comptée par appareil, jamais par adresse. */
const RELECTURE_DEMANDE_MS = 3000;
/**
 * Relecture discrète de la liste des équipes (ms), à la place du bouton « Actualiser »
 * (`DEC-112`) : avant toute session, la tablette n'a pas de jeton pour suivre la partie en temps
 * réel, et la route d'ouverture est plafonnée comme une connexion (par adresse, toute la classe
 * derrière la même) — d'où un pas lent, plus une relecture quand l'écran redevient visible.
 */
const RELECTURE_EQUIPES_MS = 60_000;
/** Durée d'une demande quand le serveur ne la dit pas (`DEMANDE_APPAREIL_SECONDES`). */
const DEMANDE_SECONDES_PAR_DEFAUT = 120;
const FINS_DE_DEMANDE = {
  refusee: 'Cette tablette n’a pas été acceptée. Demandez à votre équipe ou au prof.',
  // Le serveur ne renvoie pas la demande de lui-même (`lib/glGuestToken.js`) : l'équipe la renvoie.
  expiree: 'Votre demande s’est éteinte. Touchez votre équipe pour la renvoyer.',
};

/** `mm:ss` d'un nombre de secondes (jamais négatif). */
export function formatDecompte(secondes) {
  const total = Math.max(0, Math.ceil(Number(secondes) || 0));
  const mm = String(Math.floor(total / 60)).padStart(2, '0');
  const ss = String(total % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

/**
 * « J'ai le code de la classe » (« Tenir à deux », lot 2) : la tablette scanne le QR de la
 * classe (`initialToken`, lu dans l'adresse) ou saisit le code à huit caractères, puis **touche
 * la mascotte de son équipe**. Aucun nom d'élève, aucun mot de passe.
 *
 * Sessions d'équipe protégées (ensemble unifié, M13) : toucher la mascotte **demande** à
 * rejoindre l'équipe. Un appareil déjà dans l'équipe, ou le prof, accepte ; sans réponse, la
 * demande expire seule au bout de deux minutes et l'écran revient au choix de l'équipe.
 *
 * `DEC-112` (lot compte-1) : équipes en grille 2 × 2 (une colonne jusqu’à 640 px), sans
 * « Actualiser » ; l'attente montre le décompte réel de la demande ; matière de la table de jeu.
 *
 * `onSession({ token, auth })` reçoit la session d'équipe ; `onCancel` revient à la connexion.
 */
export function GLClassLinkEntry({
  initialToken = null,
  notice = '',
  onSession,
  onCancel = null,
  /** Modules G&L s'ils sont connus ; inconnus (aucune session), la table de jeu est allumée. */
  modules = null,
  /** Logo de la charte, s'il y en a un : il prime sur le logotype du jeu. */
  logoUrl = '',
}) {
  const [code, setCode] = useState('');
  const [opened, setOpened] = useState(null);
  const [by, setBy] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  /** Demande en attente : `{ session, teamName }` (le jeton n'est gardé qu'ici, en mémoire). */
  const [attente, setAttente] = useState(null);
  const [maintenant, setMaintenant] = useState(() => Date.now());
  // Table de jeu (`DEC-112`) : fond bois, cartes de papier, comme la tablette d'équipe.
  const table = useGlTableDeJeu(tableDeJeuActive(modules));

  const open = useCallback(async (credential) => {
    setBusy(true);
    setError('');
    try {
      const data = await apiGL('/api/gl/class-link/open', 'POST', credential);
      setOpened(data);
      setBy(credential);
    } catch (err) {
      setOpened(null);
      setError(messagePourEquipe(err.message) || 'Code de classe non reconnu');
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    if (initialToken) open({ token: initialToken });
  }, [initialToken, open]);

  /*
   * Plus de bouton « Actualiser » (`DEC-112`) : la liste des équipes se relit seule, sans
   * geste, tant qu'elle est à l'écran (et quand l'écran redevient visible). Une relecture
   * manquée ne dit rien : la suivante réessaie.
   */
  const listeAffichee = !!opened && !attente && !!by;
  useEffect(() => {
    if (!listeAffichee) return undefined;
    let actif = true;
    const relire = async () => {
      try {
        const data = await apiGL('/api/gl/class-link/open', 'POST', by);
        if (actif && data) setOpened(data);
      } catch (_) {
        // Réseau hésitant : la relecture suivante réessaie.
      }
    };
    const timer = setInterval(relire, RELECTURE_EQUIPES_MS);
    const auRetour = () => {
      if (document.visibilityState === 'visible') relire();
    };
    document.addEventListener('visibilitychange', auRetour);
    return () => {
      actif = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', auRetour);
    };
  }, [listeAffichee, by]);

  const choose = useCallback(
    async (teamId) => {
      if (!by) return;
      setBusy(true);
      setError('');
      try {
        const data = await apiGL('/api/gl/class-link/session', 'POST', { ...by, teamId });
        // L'attente montre la mascotte peinte de l'équipe touchée (lot `mascottes-2`).
        const equipe = opened?.teams?.find((t) => t.teamId === teamId) || null;
        const session = buildTeamSession(data);
        if (!session) throw new Error('Session d’équipe indisponible');
        if (data.enAttente) {
          const expireMs =
            (Number(data.demandeExpireDansSecondes) || DEMANDE_SECONDES_PAR_DEFAUT) * 1000;
          const debut = Date.now();
          setMaintenant(debut);
          setAttente({
            session,
            teamName: data.teamName || '',
            equipe,
            // Échéance locale : la demande expire seule, même si la relecture n'aboutit pas.
            expireMs,
            // Le décompte affiché suit la durée réelle de la demande (2 min).
            finA: debut + expireMs,
          });
        } else onSession?.(session);
      } catch (err) {
        setError(messagePourEquipe(err.message) || 'Session d’équipe indisponible');
      } finally {
        setBusy(false);
      }
    },
    [by, opened, onSession],
  );

  // Tant que la demande attend, l'écran relit où elle en est ; chaque issue a sa sortie.
  useEffect(() => {
    if (!attente) return undefined;
    let actif = true;
    const relire = async () => {
      try {
        const etat = await apiGLAvecJeton('/api/gl/class-link/demande', attente.session.token);
        if (!actif) return;
        if (etat?.statut === 'acceptee') {
          setAttente(null);
          onSession?.(attente.session);
        } else if (FINS_DE_DEMANDE[etat?.statut]) {
          setAttente(null);
          setError(FINS_DE_DEMANDE[etat.statut]);
        }
      } catch (_) {
        // Réseau hésitant : la relecture suivante réessaie ; la demande expire seule.
      }
    };
    relire();
    const timer = setInterval(relire, RELECTURE_DEMANDE_MS);
    // Le décompte : une seconde à la fois.
    const seconde = setInterval(() => setMaintenant(Date.now()), 1000);
    // Sans réponse du serveur à l'échéance (réseau hésitant), l'écran revient de lui-même au
    // choix de l'équipe : aucune tablette ne reste « en attente » sans sortie.
    const echeance = setTimeout(
      () => {
        if (!actif) return;
        setAttente(null);
        setError(FINS_DE_DEMANDE.expiree);
      },
      (attente.expireMs || DEMANDE_SECONDES_PAR_DEFAUT * 1000) + RELECTURE_DEMANDE_MS,
    );
    return () => {
      actif = false;
      clearInterval(timer);
      clearInterval(seconde);
      clearTimeout(echeance);
    };
  }, [attente, onSession]);

  const canon = normalizeClassCode(code);
  const restant = attente ? (attente.finA - maintenant) / 1000 : 0;
  return (
    <section
      className={`gl-class-link${table.active ? ` ${table.className}` : ''}`}
      style={table.style}
      data-testid="gl-class-link"
    >
      <div className="gl-class-link__carte">
        <GLLogo fond="clair" forme="logotype" logoUrl={logoUrl} className="gl-class-link__logo" />
        <h2>{opened ? 'Votre équipe' : 'J’ai le code de la classe'}</h2>
        {notice ? (
          <p className="gl-hint" role="status">
            {notice}
          </p>
        ) : null}
        {!opened ? (
          <form
            className="gl-form"
            onSubmit={(event) => {
              event.preventDefault();
              if (canon.length === 8) open({ code: canon });
            }}
          >
            <label className="gl-class-link__code">
              <span>Code de la classe (8 caractères, sur la feuille du prof)</span>
              <input
                value={code}
                onChange={(event) => setCode(normalizeClassCode(event.target.value))}
                inputMode="text"
                autoCapitalize="characters"
                autoComplete="off"
                spellCheck={false}
                maxLength={9}
                data-testid="gl-class-link-code"
              />
            </label>
            <GLButton type="submit" variant="primary" disabled={busy || canon.length !== 8}>
              Continuer
            </GLButton>
            <p className="gl-hint">
              Avec l’appareil photo de la tablette, scannez plutôt le QR de la classe.
            </p>
          </form>
        ) : attente ? (
          <div className="gl-class-link__attente" data-testid="gl-class-link-attente">
            {attente.equipe ? (
              <GLMascotAvatar
                mascotId={attente.equipe.mascotId}
                size={72}
                fallbackType={attente.equipe.type}
                fallbackPrimaryColor={attente.equipe.color || undefined}
                fallbackLabel={attente.teamName || attente.equipe.name}
                imageSrc={attente.equipe.mascotImage}
                imageCadre={attente.equipe.mascotCadre}
              />
            ) : null}
            {attente.teamName ? (
              <p className="gl-class-link__attente-equipe">
                <strong>{attente.teamName}</strong>
              </p>
            ) : null}
            <p role="status">
              Votre demande attend une réponse. Elle s’éteint dans{' '}
              <span className="gl-class-link__decompte" data-testid="gl-class-link-decompte">
                {formatDecompte(restant)}
              </span>{' '}
              ; touchez alors votre équipe pour la renvoyer.
            </p>
            <GLButton
              type="button"
              variant="ghost"
              className="gl-btn--full"
              onClick={() => setAttente(null)}
            >
              Changer d’équipe
            </GLButton>
          </div>
        ) : (
          <div className="gl-class-link__teams">
            {/* La classe seule : le nom de la partie n'est jamais montré à un élève (coherence-1). */}
            <p>
              <strong>{opened.className}</strong>
            </p>
            {opened.game ? (
              <>
                <p>Touchez la mascotte de votre équipe.</p>
                <ul className="gl-class-link__grid">
                  {opened.teams.map((team) => (
                    <li key={team.teamId}>
                      <button
                        type="button"
                        className={`gl-class-link__team gl-class-link__team--${team.type}`}
                        style={team.color ? { '--gl-team-color': team.color } : undefined}
                        disabled={busy}
                        onClick={() => choose(team.teamId)}
                        data-testid={`gl-class-link-team-${team.teamId}`}
                      >
                        <GLMascotAvatar
                          mascotId={team.mascotId}
                          size={72}
                          fallbackType={team.type}
                          fallbackPrimaryColor={team.color || undefined}
                          fallbackLabel={team.name}
                          imageSrc={team.mascotImage}
                          imageCadre={team.mascotCadre}
                        />
                        <strong>{team.name}</strong>
                        <span className="gl-hint">{PEUPLES[team.type] || ''}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p role="status">Aucune partie n’est en cours pour cette classe. Attendez le prof.</p>
            )}
          </div>
        )}
        {error ? <p className="gl-error">{error}</p> : null}
        {onCancel ? (
          <GLButton type="button" variant="ghost" className="gl-btn--full" onClick={onCancel}>
            Retour à la connexion
          </GLButton>
        ) : null}
      </div>
    </section>
  );
}
