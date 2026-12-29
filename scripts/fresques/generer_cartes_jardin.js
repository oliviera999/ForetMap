'use strict';

/**
 * Cartes du jeu « Qui mange qui au jardin ? » : écrit `cards/*.svg` à partir de `deck.json`
 * (titres, rôles, textes), de `correction.json` (flèches, disposition, sources) et des dessins de
 * `dessins_jardin.js`. Aucune image tierce.
 *
 *   node scripts/fresques/generer_cartes_jardin.js
 *
 * `tests/content/fresque-qui-mange-qui.test.js` vérifie que les fichiers livrés sont à jour.
 */

const fs = require('node:fs');
const path = require('node:path');
const { CARD_H_PCT, CARD_W_PCT } = require('../../lib/shared/fresqueCore');
const { DESSINS } = require('./dessins_jardin');

const DIR = path.join(__dirname, '../../public/fresques/qui-mange-qui-jardin-v1');
const W = 1719;
const H = 1168;
const FONT = "Verdana, 'DejaVu Sans', Arial, sans-serif";

/** Teintes par rôle : fond clair, bandeau foncé (texte blanc, contraste ≥ 4,5). */
const TEINTES = {
  producteur: ['#eaf4dd', '#2f6b34'],
  consommateur: ['#fdf0dc', '#9a4a12'],
  detritivore: ['#f1e6d8', '#6b4423'],
  decomposeur: ['#ece6f4', '#5b3f86'],
  matiere: ['#ecebe6', '#55524a'],
  regle: ['#fbf8ef', '#1f5c3a'],
};

const xml = (s) =>
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/** Coupe un texte en lignes d'au plus `max` signes, sans couper un mot. */
function lignes(texte, max) {
  const out = [];
  for (const mot of String(texte).split(/\s+/)) {
    const essai = out.length ? `${out[out.length - 1]} ${mot}` : mot;
    if (out.length && essai.length <= max) out[out.length - 1] = essai;
    else out.push(mot);
  }
  return out;
}

/** Titre sur une ligne, ou deux lignes équilibrées sans petit mot en fin de ligne. */
function lignesTitre(titre, max) {
  const mots = titre.split(' ');
  if (titre.length <= max || mots.length < 2) return [titre];
  const coupes = mots.slice(1).map((_, i) => {
    const deux = [mots.slice(0, i + 1).join(' '), mots.slice(i + 1).join(' ')];
    const cout = Math.max(...deux.map((l) => l.length)) + (mots[i].length <= 2 ? 10 : 0);
    return { deux, cout };
  });
  return coupes.sort((a, b) => a.cout - b.cout)[0].deux;
}

/** Paragraphes séparés par un demi-interligne. */
function paragraphes(liste, { max, y, taille, ...reste }) {
  let yy = y;
  return liste
    .map((p) => {
      const rows = lignes(p, max);
      const bloc = texte(rows, { ...reste, y: yy, taille });
      yy += (rows.length + 0.5) * taille * 1.3;
      return bloc;
    })
    .join('\n');
}

function texte(rows, { x, y, taille, interligne = 1.3, gras = false, couleur = '#2a2620', ancre }) {
  return rows
    .map(
      (row, i) =>
        `<text x="${x}" y="${Math.round(y + i * taille * interligne)}" font-size="${taille}"${gras ? ' font-weight="700"' : ''}${ancre ? ` text-anchor="${ancre}"` : ''} fill="${couleur}">${xml(row)}</text>`,
    )
    .join('\n');
}

function page(role, titre, corps) {
  const [fond, bandeau] = TEINTES[role];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="${FONT}" role="img">
<title>${xml(titre)}</title>
<rect width="${W}" height="${H}" fill="${fond}"/>
${corps}
<rect x="9" y="9" width="${W - 18}" height="${H - 18}" rx="30" fill="none" stroke="${bandeau}" stroke-width="18"/>
</svg>
`;
}

/** Bandeau du bas : le rôle, écrit (la couleur ne porte jamais seule l'information). */
const bandeau = (role, label) =>
  `<rect y="1000" width="${W}" height="${H - 1000}" fill="${TEINTES[role][1]}"/>
${texte([label], { x: W / 2, y: 1106, taille: Math.min(74, Math.floor(2150 / label.length)), gras: true, couleur: '#fff', ancre: 'middle' })}`;

function recto(card) {
  const nom = lignesTitre(card.title, 17);
  const taille = nom.length > 1 ? 122 : 150;
  const y = nom.length > 1 ? 815 : 885;
  return page(
    card.trophicRole,
    card.title,
    `<g transform="translate(${(W - 900 * 1.2) / 2} 45) scale(1.2)">${DESSINS[card.drawing]()}</g>
${texte(nom, { x: W / 2, y, taille, interligne: 1.12, gras: true, ancre: 'middle' })}
${bandeau(card.trophicRole, card.roleLabel)}`,
  );
}

function verso(card) {
  return page(
    card.trophicRole,
    card.title,
    `${texte([card.title], { x: 90, y: 165, taille: 92, gras: true })}
${paragraphes(card.text, { max: 45, x: 90, y: 300, taille: 64 })}
${bandeau(card.trophicRole, card.roleLabel)}`,
  );
}

function titreRecto(deck) {
  const vignette = (nom, x, y, e) =>
    `<g transform="translate(${x} ${y}) scale(${e})">${DESSINS[nom]()}</g>`;
  return page(
    'regle',
    deck.title,
    `${texte(['Qui mange qui', 'au jardin ?'], { x: W / 2, y: 260, taille: 170, interligne: 1.12, gras: true, couleur: '#1f5c3a', ancre: 'middle' })}
${vignette('capucine', 70, 610, 0.5)}
${vignette('pucerons', 635, 610, 0.5)}
${vignette('coccinelle', 1180, 610, 0.5)}
<g fill="none" stroke="#1f5c3a" stroke-width="20" stroke-linecap="round" stroke-linejoin="round"><path d="M530 760H630M600 725L635 760L600 795M1085 760H1175M1145 725L1180 760L1145 795"/></g>
${texte([`${deck.cards.length} cartes à relier par des flèches`], { x: W / 2, y: 1070, taille: 66, ancre: 'middle' })}`,
  );
}

function titreVerso(deck) {
  return page(
    'regle',
    'Comment y joue-t-on ?',
    `${texte(['Comment y joue-t-on ?'], { x: 90, y: 165, taille: 92, gras: true, couleur: '#1f5c3a' })}
${paragraphes(deck.rules, { max: 56, x: 90, y: 275, taille: 50 })}`,
  );
}

function creditRecto(deck, correction) {
  const sources = [...new Set(correction.links.map((l) => l.source))];
  return page(
    'regle',
    'Crédits et sources',
    `${texte(['Crédits et sources'], { x: 90, y: 150, taille: 84, gras: true, couleur: '#1f5c3a' })}
${texte(lignes(deck.attribution.creditLine, 70), { x: 90, y: 235, taille: 40 })}
${texte(['Les flèches s’appuient sur ces ouvrages :'], { x: 90, y: 400, taille: 42, gras: true })}
${texte(
  sources.flatMap((s) => lignes(`• ${s}`, 88)),
  { x: 90, y: 465, taille: 33, interligne: 1.42 },
)}`,
  );
}

/** Carte « correction » : le réseau dessiné selon `officialLayout`. */
function correctionVerso(deck, correction) {
  const marge = 60;
  const haut = 150;
  const px = (x) => marge + (x / 100) * (W - 2 * marge);
  const py = (y) => haut + (y / 100) * (H - haut - 40);
  const w = (CARD_W_PCT / 100) * (W - 2 * marge) * 1.32;
  const h = (CARD_H_PCT / 100) * (H - haut - 40);
  const boite = (id) => {
    const p = correction.officialLayout.cards[id];
    const cx = px(p.x + CARD_W_PCT / 2);
    const cy = py(p.y + CARD_H_PCT / 2);
    return { cx, cy, x: cx - w / 2, y: cy - h / 2 };
  };
  const bord = (a, b) => {
    const dx = b.cx - a.cx;
    const dy = b.cy - a.cy;
    const t = Math.min(
      dx ? (w / 2 + 8) / Math.abs(dx) : Infinity,
      dy ? (h / 2 + 8) / Math.abs(dy) : Infinity,
    );
    return [Math.round(a.cx + dx * t), Math.round(a.cy + dy * t)];
  };
  const fleches = correction.links
    .map(({ from, to }) => {
      const [x1, y1] = bord(boite(from), boite(to));
      const [x2, y2] = bord(boite(to), boite(from));
      return `<path d="M${x1} ${y1}L${x2} ${y2}" stroke="#15803d" stroke-width="7" marker-end="url(#f)"/>`;
    })
    .join('\n');
  const cartes = deck.cards
    .map((card) => {
      const b = boite(card.id);
      const rows = lignesTitre(card.title, 13);
      return `<rect x="${Math.round(b.x)}" y="${Math.round(b.y)}" width="${Math.round(w)}" height="${Math.round(h)}" rx="14" fill="#fff" stroke="${TEINTES[card.trophicRole][1]}" stroke-width="6"/>
${texte(rows, { x: Math.round(b.cx), y: b.cy + 10 - (rows.length - 1) * 17, taille: 28, interligne: 1.22, gras: true, ancre: 'middle' })}`;
    })
    .join('\n');
  return page(
    'regle',
    'Correction',
    `<defs><marker id="f" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L10 5L0 10Z" fill="#15803d"/></marker></defs>
${texte(['Correction'], { x: 70, y: 105, taille: 68, gras: true, couleur: '#1f5c3a' })}
${texte(['la flèche se lit « est mangé par »'], { x: 1650, y: 100, taille: 42, ancre: 'end' })}
${fleches}
${cartes}`,
  );
}

/** Toutes les images du jeu : `{ 'c01-recto.svg': '<svg…' }`. */
function buildCards(dir = DIR) {
  const lire = (nom) => JSON.parse(fs.readFileSync(path.join(dir, nom), 'utf8'));
  const deck = lire('deck.json');
  const correction = lire('correction.json');
  const out = {
    'titre-recto.svg': titreRecto(deck),
    'titre-verso.svg': titreVerso(deck),
    'licence-recto.svg': creditRecto(deck, correction),
    'licence-verso.svg': correctionVerso(deck, correction),
  };
  for (const card of deck.cards) {
    out[`${card.id}-recto.svg`] = recto(card);
    out[`${card.id}-verso.svg`] = verso(card);
  }
  return out;
}

if (require.main === module) {
  fs.mkdirSync(path.join(DIR, 'cards'), { recursive: true });
  const cartes = buildCards();
  for (const [nom, svg] of Object.entries(cartes)) {
    fs.writeFileSync(path.join(DIR, 'cards', nom), svg);
  }
  process.stdout.write(`${Object.keys(cartes).length} images écrites dans ${DIR}/cards\n`);
}

module.exports = { DIR, buildCards };
