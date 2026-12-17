import { GLGemme } from './GLGemme.jsx';
import { useState } from 'react';
import { GLButton } from './ui/GLButton.jsx';
import { GLField } from './ui/GLField.jsx';
import { GLInput } from './ui/GLInput.jsx';
import { GLPicto, GL_PICTOS } from './GLPicto.jsx';

/**
 * Panneaux du Marché v2 « Tenir à deux » : la place (annonces), le don, le comptoir (parures).
 * Composants feuilles : tout l'état réseau vient de `useGLMarketPlace`.
 */

/** Ce qu'une annonce cherche ou offre, la gemme dessinée par `GLGemme` (`DEC-114`). */
function sideLabel(side, heartsTradable) {
  if (!side) return '—';
  const parts = [];
  if (side.gemmes) {
    parts.push(
      <span key="gemmes">
        <GLGemme /> {side.gemmes}
      </span>,
    );
  }
  if (side.coeurs && heartsTradable)
    parts.push(
      <span key="coeurs">
        <GLPicto {...GL_PICTOS.coeur} /> {side.coeurs}
      </span>,
    );
  if (Array.isArray(side.feuillets) && side.feuillets.length) {
    parts.push(
      <span key="pages">
        <GLPicto {...GL_PICTOS.page} /> {side.feuillets.length} page
        {side.feuillets.length > 1 ? 's' : ''}
      </span>,
    );
  }
  if (!parts.length) return '—';
  return parts.map((part, i) => (
    <span key={part.key}>
      {i ? ' · ' : null}
      {part}
    </span>
  ));
}

function SideFields({ label, value, onChange, heartsTradable, ownFeuillets, disabled }) {
  return (
    <fieldset className="gl-market-side-fields">
      <legend>{label}</legend>
      <GLField
        label={
          <>
            Gemmes <GLGemme />
          </>
        }
      >
        <GLInput
          type="number"
          min={0}
          max={8}
          value={value.gemmes}
          disabled={disabled}
          onChange={(e) => onChange({ ...value, gemmes: Number(e.target.value) || 0 })}
        />
      </GLField>
      {heartsTradable ? (
        <GLField label="Cœurs ❤️">
          <GLInput
            type="number"
            min={0}
            max={8}
            value={value.coeurs}
            disabled={disabled}
            onChange={(e) => onChange({ ...value, coeurs: Number(e.target.value) || 0 })}
          />
        </GLField>
      ) : null}
      {ownFeuillets?.length ? (
        <GLField label="Page 📜">
          <select
            value={value.feuillets[0] || ''}
            disabled={disabled}
            onChange={(e) =>
              onChange({ ...value, feuillets: e.target.value ? [e.target.value] : [] })
            }
          >
            <option value="">— aucune —</option>
            {ownFeuillets.map((f) => (
              <option key={f.feuilletCode} value={f.feuilletCode}>
                {f.titre || f.feuilletCode}
              </option>
            ))}
          </select>
        </GLField>
      ) : null}
    </fieldset>
  );
}

const EMPTY_SIDE = { gemmes: 0, coeurs: 0, feuillets: [] };

/**
 * Encart repliable « Comment fonctionne le marché ? » en tête de La place : quatre lignes pour
 * un élève de 6ᵉ (annonces, échange à deux, don, parures). Même nom accessible que l'encart
 * de l'onglet Échanges (`role="note"`, « Règles du marché ») : un seul des deux est monté à
 * la fois.
 */
export function GLMarketPlaceRegles({ gemmesSeules = false, paruresEnabled = true }) {
  return (
    <aside
      className="gl-market-disclaimer gl-market-disclaimer--place"
      role="note"
      aria-label="Règles du marché"
    >
      <details open>
        <summary>
          <h2>Comment fonctionne le marché ?</h2>
        </summary>
        <ul>
          <li>
            Sur <strong>la place</strong>, tu publies une annonce : <strong>je cherche</strong>,{' '}
            <strong>j’offre</strong>, ou <strong>je propose</strong> (les deux côtés à la fois).
          </li>
          <li>
            <strong>Répondre</strong> à une annonce ouvre un <strong>échange à deux</strong> (onglet
            Échanges) : chacun ajuste son offre, puis coche « J’accepte ».
          </li>
          <li>
            Un <strong>don</strong> part <strong>tout de suite</strong> : ce que tu donnes quitte ta
            bourse, sans retour.
          </li>
          {paruresEnabled ? (
            <li>
              Au <strong>Comptoir</strong>, les <strong>parures</strong> s’achètent avec tes gemmes
              : une parure achetée est <strong>à toi toute l’année</strong>.
            </li>
          ) : gemmesSeules ? (
            <li>
              Tes <strong>gemmes</strong> restent à toi d’un chapitre à l’autre. Un don ne revient
              pas.
            </li>
          ) : (
            <li>
              Tes <strong>gemmes</strong> et tes <strong>cœurs</strong> restent à toi d’un chapitre
              à l’autre : réfléchis avant de donner.
            </li>
          )}
        </ul>
      </details>
    </aside>
  );
}

/** Les deux portes du Marché (`DEC-109`), dans l'ordre de l'écran. Libellés mot pour mot. */
const PORTES_DU_MARCHE = Object.freeze([
  ['donner', 'Donner'],
  ['comptoir', 'Le Comptoir'],
]);

/**
 * Le Marché à deux portes (`DEC-109`) : deux grandes cartes, pas d'onglets. Toucher une carte
 * ouvre sa porte sous les cartes ; la retoucher la referme. `comptoir` faux (parures coupées) :
 * la carte « Le Comptoir » est absente, jamais grisée.
 */
export function GLMarchePortes({ porte, onPorte, comptoir = true }) {
  return (
    <div className="gl-marche-portes" data-testid="gl-marche-portes">
      {PORTES_DU_MARCHE.filter(([id]) => comptoir || id !== 'comptoir').map(([id, label]) => (
        <button
          key={id}
          type="button"
          className="gl-marche-porte"
          data-porte={id}
          aria-pressed={porte === id}
          onClick={() => onPorte(porte === id ? null : id)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

/**
 * L'encart « Comment fonctionne le marché ? » du Marché à deux portes : deux phrases, une par
 * porte. Même nom accessible que les encarts de La place et des Échanges : un seul est monté
 * à la fois.
 */
export function GLMarcheDeuxPortesRegles({ comptoir = true }) {
  return (
    <aside
      className="gl-market-disclaimer gl-market-disclaimer--portes"
      role="note"
      aria-label="Règles du marché"
    >
      <h2>Comment fonctionne le marché ?</h2>
      <p>Donner : ce que tu donnes part tout de suite.</p>
      {comptoir ? <p>Le Comptoir : une parure achetée est à toi toute l’année.</p> : null}
    </aside>
  );
}

export function GLMarketPlacePanel({
  place,
  playerId,
  heartsTradable,
  gemmesSeules = false,
  ownFeuillets,
  onTradeOpened,
  paruresEnabled = true,
}) {
  const [type, setType] = useState('cherche');
  const [cherche, setCherche] = useState(EMPTY_SIDE);
  const [offre, setOffre] = useState(EMPTY_SIDE);

  async function submit(event) {
    event.preventDefault();
    const created = await place.createAnnonce({
      type,
      cherche: type === 'offre' ? undefined : cherche,
      offre: type === 'cherche' ? undefined : offre,
    });
    if (created) {
      setCherche(EMPTY_SIDE);
      setOffre(EMPTY_SIDE);
    }
  }

  return (
    <div className="gl-market-place" data-testid="gl-market-place">
      <GLMarketPlaceRegles gemmesSeules={gemmesSeules} paruresEnabled={paruresEnabled} />
      <form className="gl-market-annonce-form gl-form" onSubmit={submit}>
        <h3>Publier une annonce</h3>
        <label>
          Type
          <select value={type} onChange={(e) => setType(e.target.value)} disabled={place.busy}>
            <option value="cherche">Je cherche</option>
            <option value="offre">J’offre</option>
            <option value="propose">Je propose (les deux côtés)</option>
          </select>
        </label>
        {type !== 'offre' ? (
          <SideFields
            label="Ce que je cherche"
            value={cherche}
            onChange={setCherche}
            heartsTradable={heartsTradable}
            ownFeuillets={null}
            disabled={place.busy}
          />
        ) : null}
        {type !== 'cherche' ? (
          <SideFields
            label="Ce que j’offre"
            value={offre}
            onChange={setOffre}
            heartsTradable={heartsTradable}
            ownFeuillets={ownFeuillets}
            disabled={place.busy}
          />
        ) : null}
        <GLButton type="submit" disabled={place.busy}>
          Publier
        </GLButton>
      </form>

      <h3>Sur la place</h3>
      <ul className="gl-market-annonces">
        {place.annonces.map((a) => {
          const mine = Number(a.playerId) === Number(playerId);
          return (
            <li key={a.id} className={`gl-market-annonce gl-market-annonce--${a.type}`}>
              <div>
                <strong>{a.pseudo || 'Joueur'}</strong>
                {a.teamName ? <span className="gl-hint"> · {a.teamName}</span> : null}
                <p>
                  {a.type === 'cherche' ? 'Cherche ' : a.type === 'offre' ? 'Offre ' : 'Propose '}
                  {a.type === 'cherche' ? (
                    sideLabel(a.cherche, heartsTradable)
                  ) : a.type === 'offre' ? (
                    sideLabel(a.offre, heartsTradable)
                  ) : (
                    <>
                      {sideLabel(a.offre, heartsTradable)} contre{' '}
                      {sideLabel(a.cherche, heartsTradable)}
                    </>
                  )}
                </p>
              </div>
              {mine ? (
                <GLButton
                  type="button"
                  variant="ghost"
                  disabled={place.busy}
                  onClick={() => place.deleteAnnonce(a.id)}
                >
                  Retirer
                </GLButton>
              ) : (
                <GLButton
                  type="button"
                  variant="secondary"
                  disabled={place.busy}
                  onClick={async () => {
                    const trade = await place.repondreAnnonce(a.id);
                    if (trade?.id) onTradeOpened?.(trade.id);
                  }}
                >
                  Répondre
                </GLButton>
              )}
            </li>
          );
        })}
        {!place.annonces.length ? (
          <li className="gl-market-empty">Aucune annonce pour l’instant.</li>
        ) : null}
      </ul>
    </div>
  );
}

/**
 * Bouton « Don » sur un camarade : une ressource ou une page, à la fois. S24 : après un don
 * partiel, l'avis du hook (`place.notice`, sans aucun chiffre) s'affiche sous le bouton du
 * camarade visé.
 */
export function GLMarketDonButton({ mate, place, heartsTradable, ownFeuillets }) {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState('gemmes');
  const [amount, setAmount] = useState(1);
  const [feuilletCode, setFeuilletCode] = useState('');
  const avis =
    place.notice && Number(place.notice.receveurId) === Number(mate.id) ? place.notice.text : '';
  if (!open) {
    return (
      <>
        <GLButton type="button" variant="ghost" disabled={place.busy} onClick={() => setOpen(true)}>
          Don
        </GLButton>
        {avis ? (
          <p className="gl-hint gl-market-don-avis" role="status">
            {avis}
          </p>
        ) : null}
      </>
    );
  }
  return (
    <form
      className="gl-market-don-form"
      onSubmit={async (e) => {
        e.preventDefault();
        const payload = { receveurId: mate.id };
        if (kind === 'page') payload.feuilletCode = feuilletCode;
        else payload[kind] = amount;
        const result = await place.donner(payload);
        if (result) setOpen(false);
      }}
    >
      <select value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Nature du don">
        <option value="gemmes">Des gemmes</option>
        {heartsTradable ? <option value="coeurs">Cœurs ❤️</option> : null}
        {ownFeuillets?.length ? <option value="page">Une page 📜</option> : null}
      </select>
      {kind === 'page' ? (
        <select
          value={feuilletCode}
          onChange={(e) => setFeuilletCode(e.target.value)}
          aria-label="Page à donner"
        >
          <option value="">— choisir —</option>
          {ownFeuillets.map((f) => (
            <option key={f.feuilletCode} value={f.feuilletCode}>
              {f.titre || f.feuilletCode}
            </option>
          ))}
        </select>
      ) : (
        <GLInput
          type="number"
          min={1}
          max={8}
          value={amount}
          aria-label="Quantité"
          onChange={(e) => setAmount(Number(e.target.value) || 1)}
        />
      )}
      <GLButton type="submit" disabled={place.busy || (kind === 'page' && !feuilletCode)}>
        Donner
      </GLButton>
      <GLButton type="button" variant="ghost" onClick={() => setOpen(false)}>
        Annuler
      </GLButton>
    </form>
  );
}

/**
 * Comptoir des parures (ensemble unifié, M19) : payée en gemmes, une parure achetée est à
 * l'élève toute l'année. Elle se pose aussitôt sur la mascotte de son équipe ; il la retrouve
 * dans sa garde-robe, au Seuil. Elle ne s'échange pas.
 */
export function GLMarketComptoirPanel({ place }) {
  return (
    <div className="gl-market-comptoir" data-testid="gl-market-comptoir">
      <h3>Comptoir des parures</h3>
      <p className="gl-hint">
        Une parure achetée est à toi toute l’année : elle se pose sur la mascotte de ton équipe, et
        tu la retrouves dans ta garde-robe, dans ton sac. Aucun effet de jeu.
      </p>
      {place.parures.portees.length ? (
        <p className="gl-market-parures-portees">
          Portées par ton équipe : {place.parures.portees.map((p) => p.nom).join(', ')}
        </p>
      ) : null}
      <ul className="gl-market-parures">
        {place.parures.catalogue.map((p) => (
          <li key={p.code} className={p.disponible ? '' : 'is-unavailable'}>
            <div>
              <strong>{p.nom}</strong>{' '}
              <span className="gl-hint">
                — {p.prix} {p.prix > 1 ? 'gemmes' : 'gemme'}
                {p.rare ? ' · rare' : ''}
              </span>
              <p>{p.description}</p>
            </div>
            {p.acquise ? (
              <span className="gl-hint" data-testid={`gl-parure-acquise-${p.code}`}>
                dans ta garde-robe
              </span>
            ) : p.disponible ? (
              <span className="gl-inline-actions">
                <GLButton
                  type="button"
                  variant="secondary"
                  disabled={place.busy}
                  onClick={() => place.acheterParure(p.code)}
                >
                  <GLGemme /> {p.prix}
                </GLButton>
              </span>
            ) : (
              <span className="gl-hint">bientôt au comptoir</span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
