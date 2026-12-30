import { typographieInsecable } from '../../utils/glGuillemets.js';

/**
 * Ce à quoi l'équipe vient de répondre, au-dessus du retour (« Pas encore… », ou le retour juste) :
 * l'énoncé s'il a quitté l'écran, puis « Votre réponse : … ». C'est toujours le choix de l'équipe,
 * jamais la bonne réponse ; rien ne le juge ici, le retour s'en charge.
 *
 * @param {object} p
 * @param {string} [p.enonce] l'énoncé, quand la question n'est plus affichée
 * @param {string} [p.choix] le texte du choix envoyé
 */
export function GLReponseDonnee({ enonce = '', choix = '' }) {
  if (!enonce && !choix) return null;
  return (
    <div className="gl-tenir-reponse" data-testid="gl-tenir-reponse-donnee">
      {enonce ? <p className="gl-tenir-reponse__enonce">{typographieInsecable(enonce)}</p> : null}
      {choix ? (
        <p className="gl-tenir-reponse__choix">
          <span className="gl-tenir-reponse__titre">Votre réponse{'\u00a0'}:</span>{' '}
          {typographieInsecable(choix)}
        </p>
      ) : null}
    </div>
  );
}
