import { useRef } from 'react';
import { useFonduDeLaCarte } from '../../hooks/useGlTransitions.js';
import { EmptyState } from '../../../shared/components/EmptyState.jsx';
import { GLButton } from '../ui/GLButton.jsx';
import { GLTourDesSaisie } from '../mj/GLTourDesSaisie.jsx';
import { GLDefisEntree } from '../defis/GLDefisEntree.jsx';
import { GLTenirQuestionCard } from './GLTenirQuestionCard.jsx';
import { GLCoupDeMain } from './GLCoupDeMain.jsx';
import { GLTenirDes } from './GLTenirDes.jsx';
import { GLReponseDonnee } from './GLReponseDonnee.jsx';
import { GLOluBulle } from './GLOluBulle.jsx';
import { messagePourEquipe } from '../../constants/glPanneReseau.js';
import { GLPeripetieOverlay } from './GLPeripetieOverlay.jsx';
import { GLPresencePanel } from './GLPresencePanel.jsx';
import { GLSortsParMoment } from './GLSortsParMoment.jsx';
import { GLDefisCasePanel } from './GLDefisCasePanel.jsx';
import { GLCeQuiChange } from './GLCeQuiChange.jsx';
import { GLEquipeAppareils } from './GLEquipeAppareils.jsx';
import { GLIndicesCaravane } from './GLIndicesCaravane.jsx';
import { numeroCase } from '../../../shared/glCaseNumeroCore.js';
import {
  indicesQuiDorment,
  TEXTE_RELIRE_LES_INDICES,
  TEXTES_DE_FIN,
  TEXTES_DU_MOMENT,
} from '../../utils/glTenirMoment.js';
import { pisteFicheEnRepli } from '../../constants/tenirTextes.js';
import { GLIconePeinte, useIconePeinte } from '../GLIconePeinte.jsx';
import { GLPicto, GL_PICTOS } from '../GLPicto.jsx';
import { GL_ICONE_VOILE, plaqueDeRole } from '../../utils/glTableDeJeu.js';
import { vignetteDeRole } from '../../utils/glCartesEnPapier.js';
import { effectifDuJour, prenomsDuGeste } from '../../../shared/glRolesDuJourCore.js';
import { typographieInsecable } from '../../utils/glGuillemets.js';

/**
 * Pictogramme (décoratif) des états où il n'y a rien à toucher : l'icône peinte de la
 * médiathèque, l'émoji tant qu'elle manque (`DEC-164`, lot icones-1).
 */
const PICTOS = Object.freeze({
  jet_attente: GL_PICTOS.de,
  joue: GL_PICTOS.regard,
  // Table éteinte, l'émoji d'avant (lot ecrans-7) ; table allumée, l'icône du voile, plus bas.
  souffle: Object.freeze({ cle: null, repli: GL_PICTOS.voile.repli }),
  camp: GL_PICTOS.camp,
  clos: GL_PICTOS.lune,
  attente: GL_PICTOS.sablier,
});

/** États de la carte où le retour du jet (« Vous avancez de… ») se lit, au-dessus du geste. */
const ETATS_APRES_JET = Object.freeze(['geste', 'sonde', 'joue', 'suivante']);

/**
 * La carte du moment de l'écran d'équipe (« Tenir à deux », écrans de séance) : **une seule**
 * chose à la fois, celle que `momentDeLEquipe` a choisie (`src/gl/utils/glTenirMoment.js`).
 * Au-dessus, les bandeaux d'une ligne qui sont vrais ; en dessous, la bulle d'Olu, toujours.
 * Quand l'équipe attend (`moment.relire`), une seconde carte, sous la première : « En attendant,
 * relisez vos indices. » et les indices des pages qui dorment encore (DEC-106).
 *
 * Les blocs sont ceux de l'ancien écran, déplacés : question, jet en suspens, saisie des dés,
 * retour d'une fouille, demande d'appareil… Le composant n'appelle aucune route lui-même et ne
 * décide d'aucun droit : il affiche le moment reçu et remonte les gestes (`onGeste`).
 *
 * Contrats de test gardés : `gl-tenir-maintenant` sur la carte en état `geste`, `data-geste` sur
 * le gros bouton et sur chaque puce, et les `data-testid` des blocs déplacés.
 *
 * Les dés (lot des-1, DEC-130) : en dés tirés par l'application, « Lancer les dés » lance d'un
 * seul toucher (`onLancer`), sans second écran — la saisie des faces ne reste qu'en dés
 * physiques. Pendant le jet (`desEnCours`, de `useGlTenirDes`), les cubes prennent
 * la place du contenu de la carte, et Olu se tait ; le geste suivant revient ensuite.
 */
export function GLTenirMoment({
  /** Résultat de `momentDeLEquipe`. */
  moment,
  /** Résultat de `bandeauxDuMoment`. */
  lignes = [],
  gameId,
  teamName = '',
  /** Poste du prof : équipe pour laquelle l'écran agit (ses sorts sont lus pour elle). */
  pourEquipe = null,
  /** Réglages de la partie (`tenir.settings`) : délai de débat, dés. */
  settings = null,
  /** Bloc `tenir.equipe` : les appareils qui demandent à rejoindre l'équipe. */
  equipe = null,
  /** Résultat de `useGlQuestionDeCase`. */
  caseQuestion = null,
  /** Résultat de `useGlCoupDeMain` (poste du prof, au tableau ; `DEC-192`). */
  coupDeMain = null,
  /** Résultat de `useGlChasse`. */
  chasse = null,
  jetEnSuspens = null,
  /** Dés du prochain jet (1 après une case Souffle). */
  des = 2,
  /**
   * Le jet de l'équipe en cours d'affichage (`useGlTenirDes().vue`) : les dés roulent, puis
   * les faces, puis le pion avance. `null` : rien ne se joue.
   */
  desEnCours = null,
  peripetie = null,
  /** Retour non acquitté (`useGlTenirRetour`). */
  retour = null,
  /**
   * Retour du jet de l'équipe (`retourDuJet`, DEC-110) : « Vous avancez de 7 cases : … », ligne
   * d'état en tête de la carte, au-dessus du geste suivant ; sa `description` (celle de la case,
   * lot case-1) en italique dessous. `null` : rien.
   */
  apresJet = null,
  /** Présences de l'équipe pour ce tour (`{ absents }`), ou `null`. */
  presence = null,
  membres = [],
  /** `{ line, speakerName, frozen }` de `useGlTenirOlu`, et `plateau` (l'entrée des défis s'en sert). */
  olu = null,
  /** Change à chaque évènement du tour : les panneaux qui lisent le serveur se relisent. */
  cleDeRelecture = '',
  occupe = false,
  erreurs = [],
  onGeste = null,
  onArreterFouille = null,
  onContinuer = null,
  /**
   * `onLirePage(zoneKey)` : « Lire la page », sur le seul retour « Page trouvée ! ». Lire
   * n'acquitte pas le retour : la page fermée, la carte est là. `null` (pas le droit de lire,
   * poste du prof, démonstration) : « Continuer » seul.
   */
  onLirePage = null,
  /**
   * Ouvre la fiche ou le mot du glossaire d'une piste (M22). Sur la tablette d'équipe et au poste
   * du prof : une feuille en lecture seule, par-dessus la carte ; sur le compte d'un élève :
   * l'onglet de la fiche. `null` : le texte de la piste seul.
   */
  onOuvrirPiste = null,
  /** `pisteIllisible(piste)` : sa feuille n'a pas pu se lire ici — plus de bouton, le repli. */
  pisteIllisible = null,
  onGarderJet = null,
  /** `onRelance(code)` : ouvre l'assistant de sort sur Relance ; `null` si les sorts sont fermés. */
  onRelance = null,
  onLancer = null,
  onQuitterSaisie = null,
  onPasserPeripetie = null,
  onPresences = null,
  onArrivee = null,
  /** `onJeterSort(code)` : un sort choisi dans la liste dépliée. */
  onJeterSort = null,
  onRecharger = null,
  /**
   * Poste du prof, au tableau. `onFinDuTour(fin)` : le gros bouton de l'état `suivante`
   * (« Équipe suivante », ou le geste du voile pour la dernière équipe) ; `onPasser` : le lien
   * discret qui passe la main avant la fin ; `onPasserQuestion` : la question de case passée sans
   * réponse. Sans eux, rien de cela n'est montré.
   */
  onFinDuTour = null,
  onPasser = null,
  onPasserQuestion = null,
  /**
   * Table de jeu (lot ecrans-7) : la plaque de rôle dit « …, à toi », et le pictogramme peint du
   * voile (`GL_icone_voile`, décoratif) prend la place de l'émoji 🌫️ — sans image, le texte seul.
   */
  table = false,
  /** Monde en cours (lot ecrans-11) : la scène de la péripétie. */
  monde = null,
  /**
   * Au tableau, l'équipe active (lot L5, T9) : la question de case posée à son équipe
   * (`{ texte, choix }`, tirée des évènements comme en projection), lue en lecture seule sous
   * « C'est votre tour, au tableau. ». Aucun bouton : le prof la valide au tableau. `null` : rien.
   */
  questionAuTableau = null,
  /**
   * Peuple de l'équipe (`gnome`, `licorne` ; `peupleDeLEquipe`) : la vignette de sa carte Job à
   * gauche de la plaque du rôle (lot cartes-1, `DEC-156`). `null` : la plaque seule.
   */
  peuple = null,
  /**
   * Les rôles du jour de l'équipe (lot roles-1, `DEC-159` ; `GET /tenir/tour`, `rolesDuJour`) :
   * la plaque ajoute le prénom de qui porte le rôle du geste (« Gestionnaire, à toi : Inès »).
   * Un conseil : n'importe quel membre peut toucher. `null` : la plaque seule.
   */
  rolesDuJour = null,
  /**
   * Compte d'un élève, hors du tour : ni plaque ni rôle. Chacun lit pour soi ; « Secrétaire, à
   * toi : Louise » au-dessus du bouton d'un autre élève n'aurait pas de sens.
   */
  sansRole = false,
}) {
  const iconeVoile = useIconePeinte(table ? GL_ICONE_VOILE : null);
  // L'effectif des rôles du jour (à quatre, l'Assistante ou l'Assistant répond), sinon l'équipe.
  const effectif = effectifDuJour(rolesDuJour) || membres?.length || 5;
  const aUnRole = !sansRole && !!moment && !!(moment.rolePlaque ?? moment.role);
  // La carte Job du rôle appelé (`DEC-156`) : son dessin, ou rien tant qu'il n'est pas dans la
  // médiathèque (la plaque garde son texte). Sans rôle (« Toute l'équipe »), pas de vignette.
  const vignette = aUnRole ? vignetteDeRole(moment.gestePlaque, effectif, peuple) : null;
  const prenomDuRole = aUnRole ? prenomsDuGeste(rolesDuJour, moment.gestePlaque, effectif) : null;
  const imageDuRole = useIconePeinte(vignette?.cle || null);
  // La question, son retour et les dés ont leur propre entrée.
  const carteRef = useRef(null);
  useFonduDeLaCarte(
    carteRef,
    desEnCours ? 'des' : `${moment?.etat}:${moment?.fouille ? 'fouille' : moment?.geste || ''}`,
    { sauf: !!desEnCours || ['question', 'retour'].includes(moment?.etat) },
  );

  if (!moment) return null;
  const { etat } = moment;
  const numeroJet = jetEnSuspens ? numeroCase(jetEnSuspens.index) : null;
  const pisteEnRepli = !!retour?.piste && pisteIllisible?.(retour.piste) === true;
  const pageALire = retour?.verdict === 'page_trouvee' && !!retour.zoneKey && !!onLirePage;
  // Le retour du jet se lit au-dessus du geste suivant ; une question, un retour, une saisie ou
  // une péripétie qui prend la carte le cache (il ne dure pas au-delà du geste suivant).
  // Pendant les dés (DEC-130), ni le retour du jet ni le geste suivant : ils viennent après le pion.
  // Pendant une fouille, il se replie : les indices prennent sa place, « Arrêter de fouiller » le rend.
  const fouilleEngagee = etat === 'geste' && moment.fouille;
  const ligneDuJet =
    !desEnCours && !fouilleEngagee && apresJet?.texte && ETATS_APRES_JET.includes(etat)
      ? apresJet
      : null;

  // DEC-130 : en dés tirés par l'application, le toucher de « Lancer les dés » lance (plus de
  // second écran) ; en dés physiques, il ouvre la saisie des faces, comme avant.
  const lanceDirect = (settings?.des_mode_effectif || 'serveur') === 'serveur' && !!onLancer;
  const toucher = (geste) => {
    if (geste === 'lancer' && lanceDirect) onLancer({ mode: 'serveur' });
    else onGeste?.(geste);
  };

  /** Une puce : un autre geste ouvert, ou l'entrée des défis de la Trame. */
  const puce = (p) =>
    p.geste === 'trame' ? (
      <li key={p.geste}>
        <GLDefisEntree
          gameId={gameId}
          label={p.libelle}
          // Une seule adresse par écran (T4) : « tu » sur un compte, « vous » pour l'équipe.
          adresse={sansRole ? 'tu' : 'vous'}
          table={table}
          plateau={olu?.plateau ?? undefined}
          boutonProps={{ 'data-geste': 'trame' }}
        />
      </li>
    ) : (
      <li key={p.geste}>
        <GLButton
          type="button"
          variant="secondary"
          size="sm"
          disabled={occupe}
          title={(!sansRole && p.role) || undefined}
          data-geste={p.geste}
          aria-expanded={p.geste === 'jeter' ? moment.sorts : undefined}
          onClick={() => toucher(p.geste)}
        >
          {p.court}
        </GLButton>
      </li>
    );
  const puces = moment.puces.length ? (
    <ul className="gl-tenir-moment__puces" data-testid="gl-tenir-puces">
      {moment.puces.map(puce)}
    </ul>
  ) : null;

  /** Poste du prof : passer la main avant que l'équipe ait fini (lien discret, journalisé). */
  const lienPasser =
    moment.passer && onPasser ? (
      <GLButton
        type="button"
        variant="ghost"
        size="sm"
        className="gl-tenir-moment__passer"
        disabled={occupe}
        onClick={() => onPasser()}
        data-testid="gl-tenir-passer"
      >
        {TEXTES_DE_FIN.passer}
      </GLButton>
    ) : null;
  /** Poste du prof : passer la question de case sans y répondre (sans effet, journalisé). */
  const lienPasserQuestion =
    moment.passerQuestion && onPasserQuestion ? (
      <GLButton
        type="button"
        variant="ghost"
        size="sm"
        className="gl-tenir-moment__passer"
        disabled={occupe || !!caseQuestion?.busy}
        onClick={() => onPasserQuestion()}
        data-testid="gl-tenir-passer-question"
      >
        {TEXTES_DE_FIN.passerQuestion}
      </GLButton>
    ) : null;

  /**
   * La plaque du rôle appelé (« Toute l'équipe » sans rôle). Elle est la seule mention du rôle de
   * la carte (DEC-110) : ni « C'est le moment de… » à côté d'elle, ni un second rôle quand les
   * sorts sont dépliés — elle prend alors le rôle du panneau ouvert (`rolePlaque`).
   */
  const textePlaque = (
    <p className="gl-tenir-moment__role" data-testid="gl-tenir-plaque-role">
      {plaqueDeRole(moment.rolePlaque ?? moment.role, table)}
      {/* Espace insécable avant le deux-points : il ne commence jamais une ligne. */}
      {prenomDuRole ? `\u00a0: ${prenomDuRole}` : null}
    </p>
  );
  const plaque = sansRole ? null : vignette && imageDuRole ? (
    <div className="gl-tenir-moment__role-ligne" data-testid="gl-tenir-role-ligne">
      <img
        src={imageDuRole}
        alt={vignette.nom}
        className="gl-carte-papier gl-tenir-moment__carte-role"
        decoding="async"
        draggable={false}
        data-testid="gl-tenir-carte-role"
        data-carte={vignette.cle}
      />
      {textePlaque}
    </div>
  ) : (
    textePlaque
  );
  // Table allumée, l'état « Le voile avance. » porte le pictogramme peint du voile (un repère
  // fixe, à côté du texte), jamais l'émoji ; sans image, le texte seul.
  let pictogramme = PICTOS[etat] ? <GLPicto {...PICTOS[etat]} taille="1em" /> : null;
  if (table && etat === 'souffle') {
    pictogramme = iconeVoile ? (
      <img
        src={iconeVoile}
        alt=""
        className="gl-icone-peinte gl-icone-voile"
        data-testid="gl-tenir-icone-voile"
      />
    ) : null;
  }

  /**
   * Les indices des pages qui dorment encore (DEC-106), dans la carte de fouille et de sonde :
   * l'Éclaireuse ou l'Éclaireur les lit là où elle ou il touche, sans ouvrir le tiroir. Rien
   * quand aucune page ne dort (ou que le carnet n'est pas lu).
   */
  const indices = <GLIndicesCaravane carnet={chasse?.carnet} taille="carte" />;
  // Au tableau, la question de l'équipe active, en lecture seule (état `joue` seulement).
  const questionLue =
    etat === 'joue' && questionAuTableau?.texte && questionAuTableau.choix?.length
      ? questionAuTableau
      : null;
  // Hors du tour : les mêmes indices, à relire sous la carte d'attente (rien si aucune ne dort).
  // Pendant la question lue au tableau, la colonne lui laisse la place.
  const aRelire = moment.relire && !questionLue && indicesQuiDorment(chasse?.carnet).length > 0;

  /** États sans rien à toucher : un mot, et ce qui reste ouvert hors du tour. */
  const repos = (suite = null) => (
    <>
      <EmptyState
        compact
        icon={pictogramme}
        title={moment.spectateur ? null : moment.texte}
        role="status"
        testId={moment.spectateur ? 'gl-tenir-spectateur' : `gl-tenir-moment-${etat}`}
      >
        {moment.spectateur ? moment.texte : null}
      </EmptyState>
      {suite}
      {puces}
      {lienPasser}
    </>
  );

  let corps = null;
  switch (etat) {
    case 'peripetie':
      break;
    case 'main_ailleurs':
      // Un autre appareil de l'équipe tient la main : l'écran dit qui joue, rien d'autre.
      corps = (
        <p className="gl-tenir-main" role="status" data-testid="gl-tenir-main">
          {moment.texte}
        </p>
      );
      break;
    case 'appareil':
      corps = (
        <GLEquipeAppareils
          gameId={gameId}
          equipe={equipe ? { ...equipe, main: null } : null}
          onChanged={onRecharger}
        />
      );
      break;
    case 'question':
      corps =
        moment.origine === 'case' ? (
          <>
            <GLTenirQuestionCard
              question={caseQuestion?.question}
              title="La question de la case"
              submitLabel="Valider"
              delaiSecondes={Number(settings?.delai_debat_secondes) || 0}
              disabled={!!caseQuestion?.busy}
              ouverteAt={caseQuestion?.question?.ouverteAt}
              ferme={!!caseQuestion?.question?.ferme}
              onAnswer={(choiceId) => caseQuestion?.repondre(choiceId)}
            />
            {lienPasserQuestion}
          </>
        ) : (
          <GLTenirQuestionCard
            question={chasse?.question?.question}
            title="Une page dort ici"
            disabled={!!chasse?.busy}
            ouverteAt={chasse?.question?.ouverteAt}
            ferme={!!chasse?.question?.ferme}
            onAnswer={(choiceId) => chasse?.repondre(choiceId)}
            onClose={chasse?.clearQuestion}
          />
        );
      break;
    case 'trouvaille':
      // L'oiseau joue sur le plateau ; la question s'ouvre ici, seule ou au toucher.
      corps = (
        <p className="gl-tenir-main" role="status" data-testid="gl-tenir-trouvaille">
          {moment.texte}
        </p>
      );
      break;
    case 'coup_de_main':
      corps = (
        <GLCoupDeMain
          coupDeMain={coupDeMain}
          delaiSecondes={Number(settings?.delai_debat_secondes) || 0}
          disabled={occupe}
        />
      );
      break;
    case 'jet_suspens':
      corps = jetEnSuspens ? (
        <section
          className="gl-tenir-equipe__jet-suspens"
          role="status"
          data-testid="gl-tenir-jet-suspens"
        >
          <p>
            <strong>Jet de l’équipe : {jetEnSuspens.total}</strong>
            {jetEnSuspens.faces?.length > 1 ? ` (${jetEnSuspens.faces.join(' + ')})` : ''} → case{' '}
            {numeroJet ?? '?'}
            {jetEnSuspens.label ? ` « ${jetEnSuspens.label} »` : ''}
          </p>
          {jetEnSuspens.question ? (
            <p>Une question attend sur cette case.</p>
          ) : jetEnSuspens.effectSummary ? (
            <p>Effet de la case : {jetEnSuspens.effectSummary}</p>
          ) : null}
          <p className="gl-hint">
            La case ne s’applique pas encore. Gardez ce jet, ou lancez Relance pour l’annuler : la
            mascotte revient et l’équipe rejette les dés.
          </p>
          <div className="gl-inline-actions">
            <GLButton
              type="button"
              disabled={occupe}
              onClick={() => onGarderJet?.()}
              data-testid="gl-tenir-garder-jet"
            >
              Garder ce jet
            </GLButton>
            {onRelance ? (
              <GLButton
                type="button"
                variant="ghost"
                disabled={occupe}
                onClick={() => onRelance(jetEnSuspens.relanceSpellCode || null)}
                data-testid="gl-tenir-relance"
              >
                Relance…
              </GLButton>
            ) : null}
          </div>
        </section>
      ) : null;
      break;
    case 'saisie_des':
      corps = (
        <>
          {plaque}
          {/* DEC-110 : le jet est le gros bouton de la carte ; « Pas maintenant », un lien
              discret dessous. */}
          <GLTourDesSaisie
            key={`des-${des}`}
            count={des}
            desMode={settings?.des_mode_effectif || 'serveur'}
            gros
            disabled={occupe}
            onLancer={(body) => onLancer?.(body)}
          />
          {onQuitterSaisie ? (
            <GLButton
              type="button"
              variant="ghost"
              size="sm"
              className="gl-tenir-moment__lien"
              disabled={occupe}
              onClick={onQuitterSaisie}
              data-testid="gl-tenir-quitter-saisie"
            >
              Pas maintenant
            </GLButton>
          ) : null}
        </>
      );
      break;
    case 'retour':
      corps = retour ? (
        <div className="gl-tenir-moment__retour" data-testid="gl-tenir-retour">
          {/* La question et la réponse de l'équipe restent au-dessus : le retour se lit avec elles. */}
          <GLReponseDonnee {...retour.reponse} />
          <p
            className="gl-tenir-equipe__verdict"
            role="status"
            data-verdict={retour.verdict || undefined}
            data-testid={retour.origine === 'case' ? 'gl-tenir-case-retour' : undefined}
          >
            {typographieInsecable(retour.texte)}
          </p>
          {/* M22 : la réponse d'une question de zone se lit sur le site — un lien, pas la réponse. */}
          {retour.piste?.texte ? (
            <p className="gl-tenir-equipe__piste" data-testid="gl-tenir-piste-reponse">
              {typographieInsecable(retour.piste.texte)}{' '}
              {onOuvrirPiste && !pisteEnRepli ? (
                <GLButton
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => onOuvrirPiste(retour.piste)}
                  data-testid="gl-tenir-piste-ouvrir"
                >
                  {retour.piste.type === 'fiche' ? 'Ouvrir la fiche' : 'Ouvrir le glossaire'}
                </GLButton>
              ) : null}
            </p>
          ) : null}
          {/* La feuille n'a pas pu se lire ici : la carte dit où trouver la fiche. */}
          {pisteEnRepli && retour.piste.type === 'fiche' && retour.piste.nom ? (
            <p className="gl-tenir-equipe__piste" data-testid="gl-tenir-piste-repli">
              {typographieInsecable(pisteFicheEnRepli(retour.piste.nom))}
            </p>
          ) : null}
          {/* Un seul bloc collé en bas : deux boutons collés chacun pour soi se recouvraient. */}
          <div className="gl-tenir-moment__retour-actions">
            {pageALire ? (
              <GLButton
                type="button"
                disabled={occupe || !!chasse?.busy}
                onClick={() => onLirePage(retour.zoneKey)}
                data-testid="gl-tenir-lire-page"
              >
                Lire la page
              </GLButton>
            ) : null}
            <GLButton
              type="button"
              variant={pageALire ? 'secondary' : 'primary'}
              onClick={() => onContinuer?.()}
              data-testid="gl-tenir-continuer"
            >
              Continuer
            </GLButton>
          </div>
        </div>
      ) : null;
      break;
    case 'geste':
      corps = (
        <>
          {plaque}
          {moment.fouille ? (
            <>
              {/* R1 (DEC-106), dans l'ordre : la plaque, la phrase et le compte des fouilles, les
                  indices des pages qui dorment encore, « Arrêter de fouiller ». */}
              {/* Table de jeu (lot ecrans-10) : la phrase d'invitation, le compte à côté. */}
              {table ? (
                <p
                  className="gl-tenir-moment__fouille"
                  role="status"
                  data-testid="gl-tenir-fouilles"
                >
                  {TEXTES_DU_MOMENT.fouille}
                  {moment.detail ? (
                    <span className="gl-tenir-moment__compte">{` · ${moment.detail}`}</span>
                  ) : null}
                </p>
              ) : (
                <p
                  className="gl-tenir-moment__fouille"
                  role="status"
                  data-testid="gl-tenir-fouilles"
                >
                  Touchez la carte{moment.detail ? ` · ${moment.detail}` : ''}
                </p>
              )}
              {indices}
              <GLButton
                type="button"
                variant="ghost"
                disabled={occupe}
                data-geste="fouiller"
                onClick={() => onArreterFouille?.()}
              >
                Arrêter de fouiller
              </GLButton>
            </>
          ) : (
            <GLButton
              type="button"
              className="gl-tenir-moment__gros"
              disabled={occupe}
              data-geste={moment.geste}
              aria-expanded={moment.geste === 'jeter' ? moment.sorts : undefined}
              onClick={() => toucher(moment.geste)}
            >
              <span className="gl-tenir-moment__gros-libelle">{moment.libelle}</span>
              {moment.detail ? (
                <span className="gl-tenir-moment__gros-detail">{moment.detail}</span>
              ) : null}
            </GLButton>
          )}
          {puces}
          {lienPasserQuestion}
          {lienPasser}
          {moment.sorts && onJeterSort ? (
            <GLSortsParMoment
              gameId={gameId}
              teamId={pourEquipe}
              conseil={false}
              refreshKey={cleDeRelecture}
              disabled={occupe}
              onJeter={(code) => onJeterSort(code)}
            />
          ) : null}
          {/* Tant que l'équipe n'a rien joué ce tour : « Il manque quelqu'un ? » est ici. */}
          {moment.presence ? (
            <GLPresencePanel
              presence={presence}
              mates={membres}
              busy={occupe}
              onConfirmer={(absents) => onPresences?.(absents)}
              onArrivee={(playerId) => onArrivee?.(playerId)}
            />
          ) : null}
        </>
      );
      break;
    case 'suivante':
      // Poste du prof : l'équipe active a fini — un seul bouton passe la main (ou mène au voile).
      corps = (
        <>
          <GLButton
            type="button"
            className="gl-tenir-moment__gros"
            disabled={occupe}
            data-geste="suivante"
            data-fin={moment.fin || undefined}
            onClick={() => onFinDuTour?.(moment.fin)}
          >
            <span className="gl-tenir-moment__gros-libelle">{moment.libelle}</span>
          </GLButton>
          {puces}
        </>
      );
      break;
    case 'clos':
      // Tour terminé : le défi à préparer, et les défis de la Trame en puce.
      corps = repos(<GLDefisCasePanel gameId={gameId} refreshKey={cleDeRelecture} />);
      break;
    case 'camp':
      // Au camp : trois lignes pour le chapitre suivant (le peuple, les sorts, le plateau).
      corps = repos(<GLCeQuiChange gameId={gameId} />);
      break;
    case 'sonde':
      // La sonde revient à l'Opératrice ou l'Opérateur qui vient de répondre (lot moteur-4) : sa
      // plaque, puis le texte de l'état (« Sondez le paysage : touchez un dessin. »), les mêmes
      // indices que la fouille (DEC-106) et les puces.
      corps = (
        <>
          {moment.role ? plaque : null}
          {repos(indices)}
        </>
      );
      break;
    case 'joue':
      corps = repos(questionLue ? <QuestionAuTableau question={questionLue} /> : null);
      break;
    default:
      corps = repos();
  }
  // DEC-130 : le jet se joue d'abord — les cubes, le pion —, la carte reprend ensuite.
  if (desEnCours) corps = <GLTenirDes vue={desEnCours} />;

  return (
    <section
      className={`gl-tenir-moment gl-tenir-moment--${etat}${moment.fouille ? ' is-fouille' : ''}`}
      aria-label="Maintenant"
      data-testid="gl-tenir-moment"
      data-etat={etat}
      data-des={desEnCours ? desEnCours.etape : undefined}
    >
      {lignes.length ? (
        <ul className="gl-tenir-moment__lignes" data-testid="gl-tenir-lignes">
          {lignes.map((l) => (
            <li key={l.cle} role="status" data-testid={l.testId}>
              {/* Table allumée : le pictogramme du voile à côté de « … sous le voile. » */}
              {table && l.cle === 'sous_voile' ? (
                <GLIconePeinte cle={GL_ICONE_VOILE} className="gl-icone-voile" />
              ) : null}
              {l.fort ? <strong>{l.fort}</strong> : null}
              {l.fort ? ' ' : ''}
              {l.texte}
            </li>
          ))}
        </ul>
      ) : null}
      {corps ? (
        <div
          ref={carteRef}
          className="gl-tenir-moment__carte"
          data-parchemin="page"
          data-gl-cible-rouleau="carte"
          data-testid={
            etat === 'geste' && !desEnCours ? 'gl-tenir-maintenant' : 'gl-tenir-moment-carte'
          }
        >
          {ligneDuJet ? (
            <p
              key={ligneDuJet.cle}
              className="gl-tenir-moment__jet"
              role="status"
              data-testid="gl-tenir-apres-jet"
            >
              {typographieInsecable(ligneDuJet.texte)}
            </p>
          ) : null}
          {/* Lot case-1 (`DEC-138`) : ce que dit la case, en italique, sous « Vous avancez de… ». */}
          {ligneDuJet?.description ? (
            <p className="gl-tenir-moment__jet-case" data-testid="gl-tenir-apres-jet-case">
              {typographieInsecable(ligneDuJet.description)}
            </p>
          ) : null}
          {corps}
        </div>
      ) : null}
      {/* Une panne réseau touche tous les gestes à la fois : la phrase se dit une fois, et au
          « vous » même quand l'écran est ouvert depuis le compte d'un élève. */}
      {[...new Set(erreurs.filter(Boolean).map(messagePourEquipe))].map((e) => (
        <p key={e} className="gl-error-banner">
          {e}
        </p>
      ))}
      {/* Table allumée (lot ecrans-11) : Olu en médaillon, sa ligne sur une note épinglée. */}
      {/* Olu se tait pendant les dés (DEC-130) : sa ligne vient avec la case d'arrivée. */}
      <GLOluBulle
        line={desEnCours ? null : olu?.line}
        speakerName={olu?.speakerName}
        frozen={!!olu?.frozen}
        table={table}
      />
      {/* Hors du tour (DEC-106) : la colonne n'est plus vide, l'équipe relit ses indices.
          La liste vient après la bulle d'Olu (DEC-124) : une liste longue ne la pousse plus sous le pli. */}
      {aRelire ? (
        <section
          className="gl-tenir-moment__carte gl-tenir-moment__relire"
          data-testid="gl-tenir-relire"
        >
          <p className="gl-tenir-moment__relire-titre">{TEXTE_RELIRE_LES_INDICES}</p>
          <GLIndicesCaravane carnet={chasse?.carnet} taille="liste" />
        </section>
      ) : null}
      {/* Toujours montée : elle sait ce qui était déjà là, et se renroule en partant. */}
      <GLPeripetieOverlay
        peripetie={etat === 'peripetie' && !desEnCours ? peripetie : null}
        teamName={teamName}
        onPasser={onPasserPeripetie}
        busy={occupe}
        table={table}
        monde={monde}
      />
    </section>
  );
}

/**
 * Au tableau, sur la tablette de l'équipe active (lot L5, T9) : la question de case posée à son
 * équipe, énoncé et choix dans l'ordre montré, comme en projection. Lecture seule — ni bouton, ni
 * case à cocher : l'équipe se met d'accord, le prof valide au tableau. Jamais la bonne réponse
 * (l'évènement de présentation ne la porte pas).
 */
function QuestionAuTableau({ question }) {
  return (
    <section
      className="gl-tenir-question gl-tenir-question--tableau"
      aria-live="polite"
      data-testid="gl-tenir-question-tableau"
    >
      <h4>La question de la case</h4>
      <p className="gl-tenir-question__enonce">{typographieInsecable(question.texte)}</p>
      {/* Les choix se lisent comme en projection (même feuille de style, sans case à toucher). */}
      <ul className="gl-projection__question-choix">
        {question.choix.map((c, i) => (
          <li key={`${i}-${c}`}>{typographieInsecable(c)}</li>
        ))}
      </ul>
      <p className="gl-hint">Mettez-vous d’accord : la réponse se donne au tableau.</p>
    </section>
  );
}
