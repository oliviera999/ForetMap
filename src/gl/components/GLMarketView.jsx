import { GLGemme } from './GLGemme.jsx';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useGLMarketTrade } from '../hooks/useGLMarketTrade.js';
import { useGLMarketPlace } from '../hooks/useGLMarketPlace.js';
import {
  GLMarcheDeuxPortesRegles,
  GLMarchePortes,
  GLMarketComptoirPanel,
  GLMarketDonButton,
  GLMarketPlacePanel,
} from './GLMarketPlacePanels.jsx';
import '../styles/gl-marche.css';
import { GLButton } from './ui/GLButton.jsx';
import { GLField } from './ui/GLField.jsx';
import { GLInput } from './ui/GLInput.jsx';
import { GLTextarea } from './ui/GLTextarea.jsx';
import { GLPicto, GL_PICTOS } from './GLPicto.jsx';

function findMySide(trade, playerId) {
  if (!trade?.sides) return null;
  return trade.sides.find((side) => Number(side.playerId) === Number(playerId)) || null;
}

function findPeerSide(trade, playerId) {
  if (!trade?.sides) return null;
  return trade.sides.find((side) => Number(side.playerId) !== Number(playerId)) || null;
}

// G9 — reste après dépense, borné à 0 (le serveur refuse un solde négatif à la finalisation).
function remainingAfter(balance, spent) {
  const b = Number(balance);
  const sp = Number(spent);
  if (!Number.isFinite(b)) return null;
  return Math.max(0, b - (Number.isFinite(sp) ? sp : 0));
}

/**
 * Les camarades de la caravane, avec le bouton « Don » de chacun. `avecEchange` ajoute
 * « Proposer un échange » : seulement sur l'écran des annonces et des échanges.
 */
function GLMarketCamarades({
  market,
  place,
  gemmesSeules,
  heartsTradable,
  avecDon = true,
  avecEchange = false,
}) {
  return (
    <ul className="gl-market-classmates">
      {market.classmates.map((mate) => (
        <li key={mate.id}>
          <span className="gl-market-classmate-name">
            {mate.pseudo}
            {mate.teamName ? <small className="gl-hint"> · {mate.teamName}</small> : null}
          </span>
          {gemmesSeules ? (
            mate.powerPoints != null ? (
              <span className="gl-market-classmate-vitality">
                <GLGemme /> {mate.powerPoints}
              </span>
            ) : null
          ) : mate.healthPoints != null || mate.powerPoints != null ? (
            <span className="gl-market-classmate-vitality">
              <GLPicto {...GL_PICTOS.coeur} /> {mate.healthPoints ?? '—'} · <GLGemme />{' '}
              {mate.powerPoints ?? '—'}
            </span>
          ) : null}
          {avecDon ? (
            <GLMarketDonButton
              mate={mate}
              place={place}
              heartsTradable={heartsTradable}
              ownFeuillets={market.ownFeuillets}
            />
          ) : null}
          {avecEchange ? (
            <GLButton
              type="button"
              variant="secondary"
              disabled={market.busy}
              onClick={() => market.startTrade(mate.id)}
            >
              Proposer un échange
            </GLButton>
          ) : null}
        </li>
      ))}
      {!market.classmates.length ? (
        <li className="gl-market-empty">Aucun autre camarade actif dans la caravane.</li>
      ) : null}
    </ul>
  );
}

export function GLMarketView({
  token,
  classId,
  playerId,
  heartsTradable = false,
  /** Ensemble unifié (M1) : une seule monnaie — le Marché ne nomme que des gemmes. */
  gemmesSeules = false,
  selfHealthPoints,
  selfPowerPoints,
  onTradeCompleted,
  marketPlaceEnabled = true,
  paruresEnabled = true,
}) {
  const market = useGLMarketTrade({
    token,
    classId,
    enabled: !!(token && classId && playerId),
    onTradeCompleted,
  });
  // « Tenir à deux » : place publique, dons, comptoir (trois onglets).
  const place = useGLMarketPlace({
    enabled: !!(token && classId && playerId) && marketPlaceEnabled,
    onChanged: () => market.refreshAll?.(),
  });
  const [tab, setTab] = useState('place');
  // Marché à deux portes (`DEC-109`) : en « Tenir », « Donner » et « Le Comptoir ». La place et
  // l'échange à deux ne se rouvrent (lien « Les annonces ») que si le serveur les dit ouverts.
  const deuxPortes = gemmesSeules && marketPlaceEnabled;
  const [porte, setPorte] = useState(null);

  const [offerHealth, setOfferHealth] = useState(0);
  const [offerPower, setOfferPower] = useState(0);
  const [offerFeuillets, setOfferFeuillets] = useState([]);
  const [messageBody, setMessageBody] = useState('');

  const activeTrade = market.activeTrade;
  const mySide = useMemo(() => findMySide(activeTrade, playerId), [activeTrade, playerId]);
  const peerSide = useMemo(() => findPeerSide(activeTrade, playerId), [activeTrade, playerId]);

  const isNegotiating = activeTrade?.status === 'negotiating';
  const isFrozen = !!activeTrade?.frozen;
  const canEditOffer = isNegotiating && !isFrozen;
  // Cœurs non échangeables : on n'envoie jamais de montant en cœurs au serveur,
  // même si un ancien brouillon d'offre en contenait encore.
  const sentOfferHealth = heartsTradable ? offerHealth : 0;

  // E14 — tout `gl:market:trade-changed` de la classe recharge l'échange actif dans un nouvel
  // objet : `offerFeuillets` change alors d'identité sans changer de contenu. On ne
  // resynchronise la saisie que si l'échange actif ou les valeurs du serveur changent vraiment,
  // via une clé stable des valeurs (sinon le montant tapé était effacé avant la sortie du champ).
  const serverOfferHealth = Number(mySide?.offerHealth) || 0;
  const serverOfferPower = Number(mySide?.offerPower) || 0;
  const serverOfferCodes = (mySide?.offerFeuillets || []).map((f) => f.feuilletCode);
  const serverOfferKey = mySide
    ? `${serverOfferHealth}|${serverOfferPower}|${serverOfferCodes.join(',')}`
    : null;
  const mySideRef = useRef(mySide);
  mySideRef.current = mySide;

  // J23 — remet la saisie aux dernières valeurs connues du serveur (envoi refusé, gel reçu).
  function remettreValeursServeur() {
    const side = mySideRef.current;
    if (!side) return;
    setOfferHealth(Number(side.offerHealth) || 0);
    setOfferPower(Number(side.offerPower) || 0);
    setOfferFeuillets((side.offerFeuillets || []).map((f) => f.feuilletCode));
  }

  // J23 — `isFrozen` en dépendance : un gel reçu avant la sortie du champ (envoi jamais parti)
  // remet aussi la saisie aux valeurs du serveur, au lieu de griser le montant tapé.
  useEffect(remettreValeursServeur, [serverOfferKey, activeTrade?.id, isFrozen]);

  // J23 — `runAction` relance l'erreur (message déjà affiché par le hook) : un envoi refusé
  // remet la saisie aux valeurs du serveur, sinon l'élève croit offrir ce qu'il a tapé.
  function envoyerOffre(health, power, feuillets) {
    return Promise.resolve(market.updateOffer(health, power, feuillets)).catch(
      remettreValeursServeur,
    );
  }

  function toggleFeuillet(code) {
    if (!canEditOffer) return;
    const next = offerFeuillets.includes(code)
      ? offerFeuillets.filter((c) => c !== code)
      : [...offerFeuillets, code];
    setOfferFeuillets(next);
    envoyerOffre(sentOfferHealth, offerPower, next);
  }

  const negotiatingTrades = market.trades.filter((t) => t.status === 'negotiating');

  // Élève en retrait (ou Marché fermé par le profil de la partie) : écran neutre, sans détail.
  if (place.blocked) {
    return (
      <section className="gl-market-view fade-in" data-testid="gl-market-blocked">
        <p className="gl-market-placeholder" role="status">
          {place.blocked === 'MARCHE_RETRAIT'
            ? 'Le Marché est en pause pour toi, jusqu’à nouvel ordre.'
            : 'Le Marché est fermé pour cette séance.'}
        </p>
      </section>
    );
  }

  // À deux portes, le Comptoir a sa carte : l'écran des annonces ne le répète pas en onglet.
  const tabs = [
    ['place', 'La place'],
    ['echanges', 'Échanges'],
    ...(paruresEnabled && !deuxPortes ? [['comptoir', 'Comptoir']] : []),
  ];
  const annoncesOuvertes = deuxPortes && place.annoncesOuvertes === true;
  const porteOuverte = porte === 'annonces' && !annoncesOuvertes ? null : porte;

  const ecranDesAnnonces = (
    <>
      {marketPlaceEnabled ? (
        <div className="gl-subtabs" role="tablist" aria-label="Marché">
          {tabs.map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              className={`gl-subtab${tab === id ? ' is-active' : ''}`}
              onClick={() => setTab(id)}
            >
              {label}
            </button>
          ))}
        </div>
      ) : null}
      {place.error && !deuxPortes ? <p className="gl-error-banner">{place.error}</p> : null}
      {marketPlaceEnabled && tab === 'place' ? (
        <GLMarketPlacePanel
          place={place}
          playerId={playerId}
          heartsTradable={heartsTradable}
          gemmesSeules={gemmesSeules}
          paruresEnabled={paruresEnabled}
          ownFeuillets={market.ownFeuillets}
          onTradeOpened={(tradeId) => {
            market.refreshAll?.().then(() => market.selectTrade(tradeId));
            setTab('echanges');
          }}
        />
      ) : null}
      {marketPlaceEnabled && tab === 'comptoir' ? <GLMarketComptoirPanel place={place} /> : null}
      {!marketPlaceEnabled || tab === 'echanges' ? (
        <div className="gl-market-echanges">
          <aside className="gl-market-disclaimer" role="note" aria-label="Règles du marché">
            <h2>Comment fonctionne le marché ?</h2>
            <ul>
              {gemmesSeules ? (
                <>
                  <li>
                    Tes <strong>gemmes</strong> (<GLGemme />) sont ta bourse : elle reste sur ton
                    compte toute l’année.
                  </li>
                  <li>
                    Tu peux <strong>échanger</strong> des gemmes ou des pages avec un camarade de la
                    caravane, ou lui en faire <strong>don</strong> (l’autre peut proposer zéro).
                  </li>
                </>
              ) : (
                <>
                  <li>
                    Les <strong>cœurs</strong> (<GLPicto {...GL_PICTOS.coeur} />) et{' '}
                    <strong>gemmes</strong> (<GLGemme />) sont tes points de vie et de pouvoir : ils
                    restent sur ton compte même d’une partie à l’autre.
                  </li>
                  {heartsTradable ? (
                    <li>
                      Tu peux <strong>échanger</strong> avec un camarade de la caravane ou lui faire
                      un <strong>don</strong> (tu proposes des cœurs et/ou des gemmes, l’autre peut
                      proposer zéro).
                    </li>
                  ) : (
                    <li>
                      Seules les <strong>gemmes</strong> (<GLGemme />) s’échangent : tes{' '}
                      <strong>cœurs</strong> (<GLPicto {...GL_PICTOS.coeur} />) n’appartiennent qu’à
                      toi et ne se donnent pas. Tu peux échanger des gemmes avec un camarade de la
                      caravane ou lui en faire <strong>don</strong> (l’autre peut proposer zéro).
                    </li>
                  )}
                </>
              )}
              <li>
                Discute dans le fil de l’échange, ajuste ton offre, puis coche{' '}
                <strong>J’accepte</strong> quand tu es prêt.
              </li>
              <li>
                Dès qu’une case « J’accepte » est cochée, les montants sont <strong>figés</strong> :
                pour les modifier, décoche d’abord ta case (ou demande à l’autre de décocher la
                sienne).
              </li>
              <li>
                L’échange ne se réalise que lorsque <strong>les deux</strong> ont coché « J’accepte
                ». C’est alors
                <strong>définitif</strong> : vérifie bien les quantités avant de valider.
              </li>
              <li>
                Le prof et l’équipe pédagogique peuvent consulter l’activité ; reste fair-play et
                respecte les règles du jeu.
              </li>
            </ul>
          </aside>

          {market.error ? <p className="gl-error-banner">{market.error}</p> : null}

          <div className="gl-market-layout">
            <div className="gl-market-sidebar">
              <h3>Camarades de la caravane</h3>
              <GLMarketCamarades
                market={market}
                place={place}
                gemmesSeules={gemmesSeules}
                heartsTradable={heartsTradable}
                avecDon={marketPlaceEnabled}
                avecEchange
              />

              <h3>Échanges en cours</h3>
              <ul className="gl-market-trades-list" data-gl-tour="market-trades">
                {negotiatingTrades.map((trade) => {
                  const peer = findPeerSide(trade, playerId);
                  return (
                    <li
                      key={trade.id}
                      className={market.activeTradeId === trade.id ? 'is-active' : ''}
                    >
                      <button type="button" onClick={() => market.selectTrade(trade.id)}>
                        <span>{peer?.pseudo || 'Quelqu’un'}</span>
                        {trade.frozen ? <span className="gl-market-badge">Figé</span> : null}
                      </button>
                    </li>
                  );
                })}
                {!negotiatingTrades.length ? (
                  <li className="gl-market-empty">Aucun échange en cours.</li>
                ) : null}
              </ul>
            </div>

            <div className="gl-market-detail">
              {!activeTrade ? (
                <p className="gl-market-placeholder">
                  Choisis un camarade ou un échange en cours pour négocier.
                </p>
              ) : (
                <>
                  <header className="gl-market-detail-header">
                    <h3>
                      Échange avec {peerSide?.pseudo || '…'}
                      {activeTrade.status === 'completed' ? ' — terminé' : ''}
                      {activeTrade.status === 'cancelled' ? ' — annulé' : ''}
                    </h3>
                    {isNegotiating ? (
                      <GLButton
                        type="button"
                        variant="ghost"
                        disabled={market.busy}
                        onClick={() => market.cancelTrade()}
                      >
                        Annuler l’échange
                      </GLButton>
                    ) : null}
                  </header>

                  {isFrozen && isNegotiating ? (
                    <p className="gl-market-frozen-hint" role="status">
                      Les offres sont figées : une case « J’accepte » est cochée. Il faut la
                      décocher pour modifier les montants.
                    </p>
                  ) : null}

                  <div className="gl-market-offers">
                    <div className="gl-market-offer-card">
                      <h4>Ton offre (ce que tu donnes)</h4>
                      {heartsTradable ? (
                        <GLField label="Cœurs ❤️">
                          <GLInput
                            type="number"
                            min={0}
                            max={99}
                            value={offerHealth}
                            disabled={!canEditOffer || market.busy}
                            onChange={(e) => setOfferHealth(Number(e.target.value) || 0)}
                            onBlur={() => {
                              if (canEditOffer)
                                envoyerOffre(offerHealth, offerPower, offerFeuillets);
                            }}
                          />
                          {remainingAfter(selfHealthPoints, offerHealth) != null ? (
                            <span className="gl-market-remaining gl-hint">
                              tu dépenses tes cœurs — il te restera{' '}
                              {remainingAfter(selfHealthPoints, offerHealth)}{' '}
                              <GLPicto {...GL_PICTOS.coeur} />
                            </span>
                          ) : null}
                        </GLField>
                      ) : null}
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
                          max={99}
                          value={offerPower}
                          disabled={!canEditOffer || market.busy}
                          onChange={(e) => setOfferPower(Number(e.target.value) || 0)}
                          onBlur={() => {
                            if (canEditOffer)
                              envoyerOffre(sentOfferHealth, offerPower, offerFeuillets);
                          }}
                        />
                        {remainingAfter(selfPowerPoints, offerPower) != null ? (
                          <span className="gl-market-remaining gl-hint">
                            tu dépenses tes gemmes — il te restera{' '}
                            {remainingAfter(selfPowerPoints, offerPower)} <GLGemme />
                          </span>
                        ) : null}
                      </GLField>
                      {market.ownFeuillets.length > 0 ? (
                        <GLField label="Pages 📜">
                          <p className="gl-hint">
                            Une page donnée est <strong>recopiée</strong> : tu gardes la tienne, et
                            toute l’équipe de {peerSide?.pseudo || 'ton camarade'} pourra la lire.
                          </p>
                          <ul className="gl-market-feuillet-picker">
                            {market.ownFeuillets.map((feuillet) => (
                              <li key={feuillet.feuilletCode}>
                                <label>
                                  <input
                                    type="checkbox"
                                    checked={offerFeuillets.includes(feuillet.feuilletCode)}
                                    disabled={!canEditOffer || market.busy}
                                    onChange={() => toggleFeuillet(feuillet.feuilletCode)}
                                  />
                                  <span>{feuillet.titre || feuillet.feuilletCode}</span>
                                </label>
                              </li>
                            ))}
                          </ul>
                        </GLField>
                      ) : null}
                      {isNegotiating ? (
                        <label className="gl-market-accept">
                          <input
                            type="checkbox"
                            checked={!!mySide?.accepted}
                            disabled={market.busy}
                            onChange={(e) => market.setAccepted(e.target.checked)}
                          />
                          <span>J’accepte</span>
                        </label>
                      ) : null}
                    </div>

                    <div className="gl-market-offer-card is-peer">
                      <h4>Offre de {peerSide?.pseudo || '…'} (ce que tu reçois)</h4>
                      <p className="gl-market-peer-offer">
                        {heartsTradable ? (
                          <>
                            <GLPicto {...GL_PICTOS.coeur} /> {Number(peerSide?.offerHealth) || 0}{' '}
                            ·{' '}
                          </>
                        ) : null}
                        <GLGemme /> {Number(peerSide?.offerPower) || 0}
                      </p>
                      {peerSide?.offerFeuillets?.length ? (
                        <ul className="gl-market-peer-feuillets">
                          {peerSide.offerFeuillets.map((feuillet) => (
                            <li key={feuillet.feuilletCode}>
                              <GLPicto {...GL_PICTOS.page} />{' '}
                              {feuillet.titre || feuillet.feuilletCode}
                            </li>
                          ))}
                        </ul>
                      ) : null}
                      {peerSide?.accepted ? (
                        <p className="gl-market-peer-accepted" role="status">
                          L’autre élève a accepté.
                        </p>
                      ) : (
                        <p className="gl-market-peer-pending">En attente de l’autre élève.</p>
                      )}
                    </div>
                  </div>

                  <div className="gl-market-messages">
                    <h4>Discussion</h4>
                    <ul>
                      {(activeTrade.messages || []).map((msg) => (
                        <li
                          key={msg.id}
                          className={
                            Number(msg.authorPlayerId) === Number(playerId) ? 'is-mine' : ''
                          }
                        >
                          <strong>{msg.authorPseudo || 'Quelqu’un'}</strong>
                          <p>{msg.body}</p>
                        </li>
                      ))}
                    </ul>
                    {isNegotiating ? (
                      <form
                        className="gl-market-message-form"
                        onSubmit={(e) => {
                          e.preventDefault();
                          const body = messageBody.trim();
                          if (!body) return;
                          market.sendMessage(body).then(() => setMessageBody(''));
                        }}
                      >
                        <GLTextarea
                          value={messageBody}
                          onChange={(e) => setMessageBody(e.target.value)}
                          placeholder="Écrire un message…"
                          rows={2}
                          disabled={market.busy}
                        />
                        <GLButton type="submit" disabled={market.busy || !messageBody.trim()}>
                          Envoyer
                        </GLButton>
                      </form>
                    ) : null}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );

  if (!deuxPortes) {
    return <section className="gl-market-view fade-in">{ecranDesAnnonces}</section>;
  }

  return (
    <section className="gl-market-view fade-in" data-testid="gl-marche-deux-portes">
      <GLMarchePortes porte={porteOuverte} onPorte={setPorte} comptoir={paruresEnabled} />
      {annoncesOuvertes ? (
        <GLButton
          type="button"
          variant="ghost"
          size="sm"
          className="gl-marche-lien"
          aria-expanded={porteOuverte === 'annonces'}
          onClick={() => setPorte(porteOuverte === 'annonces' ? null : 'annonces')}
        >
          Les annonces
        </GLButton>
      ) : null}
      {porteOuverte === 'annonces' ? null : <GLMarcheDeuxPortesRegles comptoir={paruresEnabled} />}
      {place.error ? <p className="gl-error-banner">{place.error}</p> : null}
      {porteOuverte === 'donner' ? (
        <div className="gl-market-sidebar" data-testid="gl-marche-donner">
          <h3>Camarades de la caravane</h3>
          <GLMarketCamarades
            market={market}
            place={place}
            gemmesSeules={gemmesSeules}
            heartsTradable={heartsTradable}
          />
        </div>
      ) : null}
      {porteOuverte === 'comptoir' ? <GLMarketComptoirPanel place={place} /> : null}
      {porteOuverte === 'annonces' ? ecranDesAnnonces : null}
    </section>
  );
}
