/** Un texte dont seuls les premiers mots s'affichent sur un écran 4:3 ; il reste lu en entier. */
function Abrege({ texte, mots }) {
  const tous = texte.split(' ');
  if (tous.length <= mots) return texte;
  return (
    <>
      {tous.slice(0, mots).join(' ')}
      <span className="gl-projection__paysage-suite"> {tous.slice(mots).join(' ')}</span>
    </>
  );
}

/**
 * Le paysage sonore, à voir (28/12/2026) : un nom par son du milieu. Celui qui s'entend
 * porte une note et un trait plein ; celui qui s'est tu, un pointillé et « se tait » pour un lecteur
 * d'écran. Montré que le son du poste soit activé ou non : ce qui s'entend se voit aussi, pour une
 * ou un élève qui n'entend pas. Aucun bouton, aucun compte. Sur un écran 4:3, la place manque : on
 * lit « Les sons », puis un mot par animal (deux quand un seul ne dit rien, `son.mots`).
 */
export function GLProjectionPaysage({ paysage = null }) {
  if (!paysage) return null;
  return (
    <div className="gl-projection__paysage" data-testid="gl-projection-paysage">
      <strong>
        <Abrege texte={paysage.titre} mots={2} />
      </strong>
      <ul>
        {paysage.sons.map((son) => (
          <li key={son.cle} data-son={son.cle} data-entend={son.sEntend ? 'true' : 'false'}>
            {son.sEntend ? <span aria-hidden="true">♪ </span> : null}
            <Abrege texte={son.nom} mots={son.mots} />
            {son.sEntend ? null : <span className="sr-only"> (se tait)</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}
