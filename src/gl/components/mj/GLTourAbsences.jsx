import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useAppDialogs } from '../../../shared/components/AppDialogsProvider.jsx';
import { GLButton } from '../ui/GLButton.jsx';

/** Durée d'affichage d'un mot de passe provisoire avant qu'il ne s'efface seul. */
const MOT_DE_PASSE_VISIBLE_MS = 60_000;

/**
 * Le prénom de chaque élève, tel que la grille l'écrit (pur) : le prénom, à défaut le pseudo ;
 * deux prénoms pareils dans la partie prennent l'initiale du nom (« Inès B. »).
 * @returns {Map<number, string>} identifiant d'élève → texte du bouton
 */
export function prenomsDeLaGrille(roster = []) {
  const court = (p) => String(p.firstName || '').trim() || String(p.pseudo || '').trim();
  const nombre = new Map();
  for (const p of roster) nombre.set(court(p), (nombre.get(court(p)) || 0) + 1);
  return new Map(
    roster.map((p) => {
      const nom = court(p);
      const initiale = String(p.lastName || '').trim()[0];
      const double = nombre.get(nom) > 1 && initiale;
      return [Number(p.playerId), (double ? `${nom} ${initiale}.` : nom) || 'Un élève'];
    }),
  );
}

/** « 11,12 » → l'ensemble des absents (la clé change quand la liste du serveur change). */
const listeDe = (cle) => new Set(cle ? cle.split(',').map(Number) : []);

/** « tout le monde est là », « 1 absence », « 3 absences ». */
function resume(nombre) {
  if (!nombre) return 'tout le monde est là';
  return nombre > 1 ? `${nombre} absences` : '1 absence';
}

/**
 * L'appel, à la console du prof (corrections visuelles, étape 14) : une grille de prénoms par
 * équipe. Toucher un prénom le marque absent, tout de suite, et « Annuler » le remet présent ; il
 * n'y a rien à enregistrer. « Retrait » et « Mot de passe oublié » sont dans le petit menu de
 * chaque prénom. Le bloc est ouvert pendant l'ouverture du tour, replié ensuite.
 *
 * La liste suit le serveur : une équipe dit elle-même qui manque, un retardataire arrive. Le mot
 * de passe provisoire se montre une fois ici, jamais gardé ni journalisé.
 */
export function GLTourAbsences({
  roster = [],
  equipes = [],
  /** `round.absences` : identifiants des absents, tels que le serveur les sert. */
  absences = [],
  retraits = [],
  ouverture = false,
  tourApi,
  act,
  onRefus,
}) {
  const { prompt } = useAppDialogs();
  const baseId = useId();
  const [ouvert, setOuvert] = useState(ouverture);
  useEffect(() => setOuvert(ouverture), [ouverture]);

  const cleServeur = absences.join(',');
  const [absents, setAbsents] = useState(() => new Set(absences.map(Number)));
  // Un envoi porte la liste entière et remplace celle du serveur : un seul à la fois, sinon le plus
  // ancien pourrait arriver le dernier. Les prénoms touchés pendant un envoi partent ensemble
  // dans le suivant.
  const listeRef = useRef(absents);
  const enEnvoi = useRef(false);
  const serveurRef = useRef(cleServeur);
  serveurRef.current = cleServeur;
  const poser = (liste) => {
    listeRef.current = liste;
    setAbsents(liste);
  };
  useEffect(() => {
    if (!enEnvoi.current) poser(listeDe(cleServeur));
  }, [cleServeur]);

  const [dernier, setDernier] = useState(null);
  const [menuDe, setMenuDe] = useState(null);
  const [motDePasse, setMotDePasse] = useState(null);
  // L'écran du prof est souvent recopié au tableau : le mot de passe s'efface seul.
  useEffect(() => {
    if (!motDePasse) return undefined;
    const minuteur = setTimeout(() => setMotDePasse(null), MOT_DE_PASSE_VISIBLE_MS);
    return () => clearTimeout(minuteur);
  }, [motDePasse]);
  useEffect(() => {
    if (menuDe == null) return undefined;
    const fermer = (event) => {
      const echap = event.type === 'keydown' && event.key === 'Escape';
      const dehors =
        event.type === 'pointerdown' && !event.target.closest?.(`[data-eleve="${menuDe}"]`);
      if (echap || dehors) setMenuDe(null);
    };
    document.addEventListener('pointerdown', fermer);
    document.addEventListener('keydown', fermer);
    return () => {
      document.removeEventListener('pointerdown', fermer);
      document.removeEventListener('keydown', fermer);
    };
  }, [menuDe]);

  const prenoms = useMemo(() => prenomsDeLaGrille(roster), [roster]);
  const groupes = useMemo(() => {
    const vus = new Set();
    const out = equipes.map((t) => {
      const eleves = roster.filter((p) => Number(p.teamId) === Number(t.id));
      eleves.forEach((p) => vus.add(p.playerId));
      return { id: t.id, nom: t.name, eleves };
    });
    const reste = roster.filter((p) => !vus.has(p.playerId));
    if (reste.length)
      out.push({ id: 'reste', nom: reste[0].teamName || 'Sans équipe', eleves: reste });
    return out.filter((g) => g.eleves.length);
  }, [equipes, roster]);
  const enRetrait = (id) => retraits.some((r) => Number(r.playerId) === id);

  async function basculer(id) {
    const avant = listeRef.current;
    const liste = new Set(avant);
    const absent = !liste.has(id);
    if (absent) liste.add(id);
    else liste.delete(id);
    poser(liste);
    setDernier({ id, absent });
    if (enEnvoi.current) return;
    enEnvoi.current = true;
    const cleAvant = serveurRef.current;
    let gardee = avant;
    try {
      while (listeRef.current !== gardee) {
        const envoyee = listeRef.current;
        const recu = await act(() => tourApi.absences([...envoyee]));
        if (recu == null) {
          // Refusé : retour à la dernière liste gardée, le message est dans le bandeau.
          poser(gardee);
          setDernier(null);
          break;
        }
        gardee = envoyee;
      }
    } finally {
      enEnvoi.current = false;
    }
    // Une liste arrivée du serveur pendant l'envoi (une tablette a dit qui manque) reprend la main.
    if (serveurRef.current !== cleAvant) poser(listeDe(serveurRef.current));
  }

  async function retrait(id) {
    setMenuDe(null);
    if (enRetrait(id)) {
      await act(() => tourApi.retrait(id, false));
      return;
    }
    const motif = await prompt({
      message: 'Motif du retrait (vu du prof seul)',
      required: false,
    });
    if (motif == null) return;
    await act(() => tourApi.retrait(id, true, motif));
  }

  async function oubli(id) {
    setMenuDe(null);
    setMotDePasse(null);
    try {
      const res = await tourApi.motDePasse(id);
      if (res?.motDePasse) setMotDePasse({ id, valeur: res.motDePasse });
    } catch (err) {
      onRefus?.(err.message || 'Mot de passe non réinitialisé');
    }
  }

  if (!roster.length) return null;
  return (
    <details
      className="gl-gameplay-block gl-tour-volet gl-tour-absences"
      open={ouvert}
      onToggle={(event) => setOuvert(event.currentTarget.open)}
      data-testid="gl-tour-absences"
    >
      <summary>
        <strong>Absences</strong> · {resume(absents.size)}
      </summary>
      <p className="gl-hint">
        Touchez un prénom pour noter une absence. Un retrait se lève tout seul à la fin du tour.
      </p>
      <p className="gl-tour-absences__dernier" role="status">
        {dernier ? (
          <>
            {prenoms.get(dernier.id)} : {dernier.absent ? 'absence notée.' : 'de retour.'}{' '}
            <GLButton
              type="button"
              variant="ghost"
              onClick={() => basculer(dernier.id)}
              data-testid="gl-tour-absence-annuler"
            >
              Annuler
            </GLButton>
          </>
        ) : null}
      </p>
      {motDePasse ? (
        <p className="gl-tour-mdp" role="status" data-testid="gl-tour-mdp">
          Mot de passe provisoire de {prenoms.get(motDePasse.id)} :{' '}
          <strong>{motDePasse.valeur}</strong> (à changer à la connexion){' '}
          <GLButton type="button" variant="ghost" onClick={() => setMotDePasse(null)}>
            Masquer
          </GLButton>
        </p>
      ) : null}
      <div className="gl-tour-absences__equipes">
        {groupes.map((g) => (
          <section key={g.id} aria-labelledby={`${baseId}-${g.id}`}>
            <h4 id={`${baseId}-${g.id}`}>{g.nom}</h4>
            <ul>
              {g.eleves.map((p) => {
                const id = Number(p.playerId);
                const nom = prenoms.get(id);
                const absent = absents.has(id);
                const menu = menuDe === id;
                return (
                  <li key={id} data-eleve={id}>
                    <button
                      type="button"
                      className="gl-tour-absences__prenom"
                      aria-pressed={absent}
                      aria-label={`Absence : ${nom}`}
                      onClick={() => basculer(id)}
                      data-testid={`gl-tour-absent-${id}`}
                    >
                      <span>{nom}</span>
                      {absent || enRetrait(id) ? (
                        <small>{absent ? 'absence' : 'en retrait'}</small>
                      ) : null}
                    </button>
                    <button
                      type="button"
                      className="gl-tour-absences__plus"
                      aria-label={`Autres gestes : ${nom}`}
                      aria-expanded={menu}
                      onClick={() => setMenuDe(menu ? null : id)}
                      data-testid={`gl-tour-eleve-menu-${id}`}
                    >
                      ⋯
                    </button>
                    {menu ? (
                      <div className="gl-tour-absences__menu">
                        <GLButton
                          type="button"
                          variant="ghost"
                          disabled={tourApi.busy}
                          onClick={() => retrait(id)}
                        >
                          {enRetrait(id) ? 'Lever le retrait' : 'Retrait'}
                        </GLButton>
                        <GLButton
                          type="button"
                          variant="ghost"
                          disabled={tourApi.busy}
                          data-testid={`gl-tour-mdp-${id}`}
                          onClick={() => oubli(id)}
                        >
                          Mot de passe oublié
                        </GLButton>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </details>
  );
}
