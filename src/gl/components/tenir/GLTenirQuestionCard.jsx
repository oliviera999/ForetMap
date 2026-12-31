import { useEffect, useId, useRef, useState } from 'react';
import { GLButton } from '../ui/GLButton.jsx';
import { resteDeDebat } from '../../../shared/glMainCore.js';
import { typographieInsecable } from '../../utils/glGuillemets.js';
import { reponseDonnee } from '../../utils/glReponseDonnee.js';
import { useGlParchemin, vientDArriver } from '../../hooks/useGlParchemin.js';
import { GLReponseDonnee } from './GLReponseDonnee.jsx';

/**
 * Carte de question « Tenir à deux » (chasse ou lecture) : énoncé, choix, un bouton. Le
 * retour sert le texte du serveur tel quel (« Pas encore… ») — jamais « faux » ni « raté ».
 *
 * `delaiSecondes` (question de case, réglage `tenir_delai_debat_secondes`) : le bouton de
 * réponse ne s'allume qu'après ce délai, le temps que l'équipe se mette d'accord. Un conseil
 * tenu par l'écran : rien n'est retiré, rien n'attend au-delà.
 *
 * Choix de réponse (DEC-110) : chaque choix est une ligne pleine largeur, 48 px de haut au
 * moins, texte entier, qui se touche partout ; l'état choisi se voit (bord et fond). Le bouton
 * radio natif reste dans la ligne, transparent, posé sur toute sa surface : le groupe (`role="radiogroup"`, nommé par l'énoncé)
 * garde l'accessibilité d'un groupe de boutons radio, au clavier comme au lecteur d'écran. Après
 * le délai de débat, tant que rien n'est choisi, « Choisissez une réponse. » à côté du bouton : le
 * décompte et la consigne partagent cette place, et le bouton ne bouge pas de l'un à l'autre.
 * Même carte pour la question de case, de page (fouille) et de lecture (`GLCarnetClasseView`).
 *
 * `feedback` (lecture : la question reste là après un « pas encore ») se lit sous la réponse qui
 * vient d'être donnée, « Votre réponse : … » — jamais la bonne.
 *
 * Sortie (`DEC-163`) : sans `onClose`, aucune — la question de case reste due, l'écran d'un
 * élève n'en offre pas. Au poste du prof, `closeLabel` « Plus tard ».
 *
 * `ouverteAt` (heure d'ouverture sur cet écran) : la carte se déroule sur l'énoncé, puis sur chaque
 * réponse. `ferme` : la réponse est partie, elle se renroule (`useGlParchemin`).
 */
export function GLTenirQuestionCard({
  question,
  title = 'Question',
  submitLabel = 'Répondre',
  disabled = false,
  feedback = null,
  onAnswer,
  onClose = null,
  closeLabel = 'Fermer',
  delaiSecondes = 0,
  ouverteAt = null,
  ferme = false,
}) {
  const sectionRef = useRef(null);
  const [choiceId, setChoiceId] = useState(null);
  /** La dernière réponse envoyée (`{ enonce, choix }`) : elle se relit au-dessus du retour. */
  const [donnee, setDonnee] = useState(null);
  const enonceId = useId();
  const cle = question ? `${question.questionCode}:${question.presentationToken || ''}` : '';
  const { enDepliage } = useGlParchemin(sectionRef, {
    cle,
    ouvre: vientDArriver(ouverteAt),
    ferme,
  });
  const inactif = disabled || ferme;
  const [reste, setReste] = useState(() => resteDeDebat({ delaiSecondes, ecouleMs: 0 }));
  // Le délai repart à chaque question présentée ; un seul minuteur, arrêté dès qu'il est écoulé.
  useEffect(() => {
    if (!cle || !(Number(delaiSecondes) > 0)) {
      setReste(0);
      return undefined;
    }
    const debut = Date.now();
    setReste(resteDeDebat({ delaiSecondes, ecouleMs: 0 }));
    const timer = setInterval(() => {
      const r = resteDeDebat({ delaiSecondes, ecouleMs: Date.now() - debut });
      setReste(r);
      if (r <= 0) clearInterval(timer);
    }, 250);
    return () => clearInterval(timer);
  }, [cle, delaiSecondes]);
  if (!question) return null;
  return (
    <section
      ref={sectionRef}
      className={`gl-tenir-question${enDepliage ? ' is-en-depliage' : ''}`}
      data-testid="gl-tenir-question"
    >
      <h4>{title}</h4>
      <p className="gl-tenir-question__enonce" id={enonceId} data-parchemin="enonce">
        {typographieInsecable(question.question)}
      </p>
      <div className="gl-tenir-question__choix" role="radiogroup" aria-labelledby={enonceId}>
        {(question.choices || []).map((c) => {
          const choisi = choiceId === c.id;
          return (
            <label
              key={c.id}
              className={`gl-tenir-question__ligne${choisi ? ' is-choisi' : ''}${
                inactif ? ' is-inactif' : ''
              }`}
              data-testid="gl-tenir-choix"
              data-parchemin="ligne"
              data-choisi={choisi ? 'true' : undefined}
            >
              <input
                type="radio"
                className="gl-tenir-question__radio"
                name={`q-${question.questionCode}`}
                value={c.id}
                checked={choisi}
                disabled={inactif}
                onChange={() => setChoiceId(c.id)}
              />
              <span className="gl-tenir-question__texte">{typographieInsecable(c.text)}</span>
            </label>
          );
        })}
      </div>
      {feedback ? (
        <>
          <GLReponseDonnee
            enonce={donnee?.enonce === question.question ? '' : donnee?.enonce}
            choix={donnee?.choix}
          />
          <p className="gl-tenir-question__feedback" role="status">
            {typographieInsecable(feedback)}
          </p>
        </>
      ) : null}
      <div className="gl-tenir-question__actions">
        <GLButton
          type="button"
          disabled={inactif || choiceId == null || reste > 0}
          onClick={() => {
            if (choiceId == null) return;
            const id = choiceId;
            setChoiceId(null);
            setDonnee(reponseDonnee(question, id));
            onAnswer?.(id);
          }}
        >
          {submitLabel}
        </GLButton>
        {onClose ? (
          <GLButton type="button" variant="ghost" onClick={onClose}>
            {closeLabel}
          </GLButton>
        ) : null}
        {reste > 0 ? (
          <p
            className="gl-hint gl-tenir-question__debat"
            role="status"
            data-testid="gl-tenir-debat"
          >
            Mettez-vous d’accord : le bouton s’allume dans {reste} s.
          </p>
        ) : null}
        {reste <= 0 && choiceId == null && !inactif ? (
          <p className="gl-hint gl-tenir-question__choisir" data-testid="gl-tenir-choisir">
            Choisissez une réponse.
          </p>
        ) : null}
      </div>
    </section>
  );
}
