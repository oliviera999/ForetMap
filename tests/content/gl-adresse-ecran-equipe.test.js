'use strict';

/**
 * Gnomes & Licornes — à qui parle l'écran ? (décision du 20/11/2026, chantier « écrans de
 * séance »).
 *
 * - **vous** quand l'écran parle à **l'équipe** : tablette d'équipe, projection, choix d'équipe
 *   par le lien de classe, lignes d'Olu dites en séance ;
 * - **tu** quand l'écran parle à **un élève** : connexion, Seuil, Marché, carnet personnel,
 *   badges, Lettre, et toute ligne qui interpelle un rôle nommé (« Secrétaire, à toi »).
 *
 * Ce test porte sur des **textes** (sources des composants de séance, lignes d'Olu du
 * catalogue) : il vit avec le contenu, dans l'étape CI « Contenu pédagogique ». Contrôle
 * statique, sans base. Une exception se déclare dans la liste blanche, avec sa raison.
 */

const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const assert = require('node:assert/strict');

const { findForbiddenString } = require('../../lib/shared/glGardeFousCore');

const ROOT = path.join(__dirname, '..', '..');

/** Pronoms et formes verbales de la deuxième personne du singulier (mot entier). */
const TUTOIEMENT_RE =
  /(^|[^\p{L}\p{N}_$.-])(?:(tu|ton|ta|tes|toi|attends|réponds|choisis)(?=[^\p{L}\p{N}_$-]|$)|(t['’])(?=\p{L}))/iu;

/** Première forme tutoyée d'un texte, ou `null`. */
function tutoiement(texte) {
  const m = TUTOIEMENT_RE.exec(String(texte ?? ''));
  return m ? m[2] || m[3] : null;
}

/**
 * Retire les commentaires d'une source JS / JSX (blocs, fins de ligne, commentaires JSX) : un
 * commentaire de développeur peut tutoyer, pas une chaîne servie.
 */
function sansCommentaires(source) {
  return String(source)
    .replace(/\{\s*\/\*[\s\S]*?\*\/\s*\}/g, ' ')
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/(^|[^:'"`\\])\/\/[^\n]*/g, '$1');
}

/** Sources dont **toute** chaîne s'adresse à l'équipe. */
const SOURCES_EQUIPE = [
  // L'écran d'équipe, et la projection rangée dans son sous-dossier (récit, rôles, carnet).
  ...['', 'projection'].flatMap((dossier) =>
    fs
      .readdirSync(path.join(ROOT, 'src', 'gl', 'components', 'tenir', dossier))
      .filter((f) => /\.(jsx|js)$/.test(f))
      .map((f) => path.join('src', 'gl', 'components', 'tenir', dossier, f)),
  ),
  path.join('src', 'shared', 'glSortMomentsCore.js'),
  path.join('src', 'gl', 'constants', 'tenirPhases.js'),
  // Les mots de la carte du moment (bouton, puces, bandeaux d'une ligne, états sans geste).
  path.join('src', 'gl', 'utils', 'glTenirMoment.js'),
  // La panne réseau dite à une tablette d'équipe ou à la projection (lot 5, console).
  path.join('src', 'gl', 'constants', 'glPanneReseau.js'),
];

/**
 * Lignes d'Olu gardées au « tu », avec leur raison. Toute autre ligne se dit en séance, à
 * l'équipe ou à la classe.
 */
const OLU_AU_TU = Object.freeze({
  'olu-pf-marche': 'parle à une personne : ce que chacun achète au comptoir est à lui',
  'olu-pf-lettre': 'parle à une personne : une Lettre est une page à soi',
});

test('la détection reconnaît le tutoiement et laisse passer le vouvoiement', () => {
  assert.equal(tutoiement('Aucun tour ouvert : attends le prof.'), 'attends');
  assert.equal(tutoiement('Tu vois ce que fait ton camarade.'), 'Tu');
  assert.equal(tutoiement('Secrétaire, à toi.'), 'toi');
  assert.equal(tutoiement('Si t’es prêt'), 't’');
  assert.equal(tutoiement('Touchez la mascotte de votre équipe.'), null);
  assert.equal(tutoiement('Le bouton attend un clic ; une tablette attend.'), null);
  // Propriétés, attributs et identifiants composés : jamais pris pour un pronom.
  assert.equal(tutoiement('t.type; el.ton; data-ton="x"; ton_peuple; tes-pages'), null);
});

test('écrans de séance : aucune chaîne ne tutoie (elles parlent à l’équipe)', () => {
  const fautes = [];
  for (const rel of SOURCES_EQUIPE) {
    const lignes = sansCommentaires(fs.readFileSync(path.join(ROOT, rel), 'utf8')).split('\n');
    lignes.forEach((ligne, i) => {
      const mot = tutoiement(ligne);
      if (mot) fautes.push(`${rel}:${i + 1} « ${mot} » — ${ligne.trim().slice(0, 100)}`);
    });
  }
  assert.deepEqual(fautes, [], `Tutoiement sur un écran d'équipe :\n${fautes.join('\n')}`);
});

/**
 * Les écrans du compte (lot coherence-1, étape 5) : « Mon sac » (le Seuil et ses volets), le
 * carnet, la nature, la caravane, le Marché, ton journal. L'écran parle à **un** élève : aucun
 * « vous » ni impératif en « -ez » dans une chaîne. Le journal de la classe (`GLJournalView`) est
 * un écran du prof : hors liste.
 */
const SOURCES_COMPTE = [
  ...fs
    .readdirSync(path.join(ROOT, 'src', 'gl', 'components'))
    .filter((f) => /^GLSeuil.*\.jsx$/.test(f) || /^GLPlayerJournal.*\.jsx$/.test(f))
    .map((f) => path.join('src', 'gl', 'components', f)),
  ...[
    'GLSeleneCarnetView.jsx',
    'GLPageDuCarnet.jsx',
    'GLCarnetView.jsx',
    'GLNatureView.jsx',
    'GLCaravaneView.jsx',
    'GLMarketView.jsx',
    'GLMarketPlacePanels.jsx',
    'GLRewardsPanel.jsx',
    'GLAlbumOlu.jsx',
  ].map((f) => path.join('src', 'gl', 'components', f)),
  // « Mes pages », « pages neuves » et la page du soir (chantier « pages », lot carnets-1).
  path.join('src', 'gl', 'constants', 'mesPagesTextes.js'),
];

/** Lignes des écrans du compte gardées au « vous », avec leur raison (fichier → extrait). */
const COMPTE_AU_VOUS = Object.freeze([
  // Le compte du prof seulement : le Marché n'est pas servi à l'enseignant hors aperçu.
  ['GLCaravaneView.jsx', 'Activez l&apos;aperçu joueur'],
]);

/** Mots en « -ez » qui ne sont pas des verbes. */
const PAS_UN_VERBE = new Set(['chez', 'assez', 'nez', 'rez']);

/** Première forme vouvoyée (pronom, possessif ou verbe en « -ez ») d'une ligne, ou `null`. */
function vouvoiement(ligne) {
  const pronom = /(^|[^\p{L}])(vous|votre|vos)(?=[^\p{L}]|$)/iu.exec(ligne);
  if (pronom) return pronom[2];
  for (const m of String(ligne).matchAll(/(^|[^\p{L}])(\p{L}+ez)(?=[^\p{L}]|$)/gu)) {
    if (!PAS_UN_VERBE.has(m[2].toLowerCase())) return m[2];
  }
  return null;
}

test('la détection du « vous » laisse passer « chez » et le tutoiement', () => {
  assert.equal(vouvoiement('Sélectionnez une page dans la liste.'), 'Sélectionnez');
  assert.equal(vouvoiement('trouvez-la sur la carte'), 'trouvez');
  assert.equal(vouvoiement('vous les avez toutes trouvées'), 'vous');
  assert.equal(vouvoiement('Ta page est en relecture chez ton professeur.'), null);
  assert.equal(vouvoiement('Choisis une page dans la liste.'), null);
});

test('écrans du compte : aucune chaîne au « vous » (elles parlent à un élève)', () => {
  assert.ok(SOURCES_COMPTE.length >= 10, 'les écrans du compte sont listés');
  const fautes = [];
  for (const rel of SOURCES_COMPTE) {
    const lignes = sansCommentaires(fs.readFileSync(path.join(ROOT, rel), 'utf8')).split('\n');
    lignes.forEach((ligne, i) => {
      const mot = vouvoiement(ligne);
      if (!mot) return;
      const excuse = COMPTE_AU_VOUS.some(
        ([fichier, extrait]) => rel.endsWith(fichier) && ligne.includes(extrait),
      );
      if (!excuse) fautes.push(`${rel}:${i + 1} « ${mot} » — ${ligne.trim().slice(0, 100)}`);
    });
  }
  assert.deepEqual(fautes, [], `« Vous » sur un écran du compte :\n${fautes.join('\n')}`);
});

test('« Mes pages » et la page du soir : les textes, mot pour mot', async () => {
  const { pathToFileURL } = require('node:url');
  const { MES_PAGES_TEXTES, PAGE_DU_SOIR_TEXTES } = await import(
    pathToFileURL(path.join(ROOT, 'src', 'gl', 'constants', 'mesPagesTextes.js')).href
  );
  const source = fs
    .readFileSync(path.join(ROOT, 'docs', 'prompts', 'gl-pages', 'sources', 'textes.md'), 'utf8')
    .replace(/\s+/g, ' ');
  const textes = [...Object.values(MES_PAGES_TEXTES), ...Object.values(PAGE_DU_SOIR_TEXTES)]
    .filter((t) => typeof t === 'string')
    .concat(MES_PAGES_TEXTES.pagesNeuves(1));
  for (const texte of textes) assert.ok(source.includes(texte), texte);
  assert.equal(MES_PAGES_TEXTES.pagesNeuves(3), '3 pages neuves dans ton carnet.');
});

/**
 * La feuille de lecture (`DEC-182`) est la même sur la tablette d'une équipe et sur le compte d'un
 * élève : elle n'écrit elle-même ni « tu » ni « vous », ses deux adresses sont dans `pageTextes.js`.
 */
const SOURCES_DE_LA_PAGE = [
  'GLPageFeuille.jsx',
  'GLPageTexte.jsx',
  path.join('defis', 'GLPageGagnee.jsx'),
].map((f) => path.join('src', 'gl', 'components', f));

test('la feuille : ses composants ne parlent à personne, ses textes à une seule adresse', async () => {
  const { pathToFileURL } = require('node:url');
  const adressees = SOURCES_DE_LA_PAGE.flatMap((rel) =>
    sansCommentaires(fs.readFileSync(path.join(ROOT, rel), 'utf8'))
      .split('\n')
      // La ligne qui choisit l'adresse porte les deux.
      .filter((l) => (tutoiement(l) || vouvoiement(l)) && !/'tu'.*\?.*:|\?.*'tu'.*:/.test(l))
      .map((l) => `${rel} : ${l.trim()}`),
  );
  assert.deepEqual(adressees, [], `La feuille s'adresse d'elle-même :\n${adressees.join('\n')}`);

  const { TEXTES_DE_LA_PAGE, provenanceDeLaPage } = await import(
    pathToFileURL(path.join(ROOT, 'src', 'gl', 'constants', 'pageTextes.js')).href
  );
  assert.deepEqual(Object.keys(TEXTES_DE_LA_PAGE.tu), Object.keys(TEXTES_DE_LA_PAGE.vous));
  const sources = [
    ...['espece', 'defi', 'chasse', 'lecture', 'caravane', 'passeur', 'echange', 'don'],
    ...['ouverture', 'cloture', 'prologue', 'offerte'],
  ];
  const provenances = (adresse) =>
    sources.map((discoveredSource) => {
      const page = { discoveredSource, apporteePar: { nom: 'Les Racines' } };
      const texte = provenanceDeLaPage(page, { adresse });
      assert.ok(texte, `d'où vient une page « ${discoveredSource} »`);
      return texte;
    });
  for (const texte of [...Object.values(TEXTES_DE_LA_PAGE.tu), ...provenances('tu')]) {
    assert.equal(vouvoiement(texte), null, texte);
    assert.equal(findForbiddenString(texte), null, texte);
  }
  for (const texte of [...Object.values(TEXTES_DE_LA_PAGE.vous), ...provenances('vous')]) {
    assert.equal(tutoiement(texte), null, texte);
    assert.equal(findForbiddenString(texte), null, texte);
  }
  // Recevoir n'est pas trouver (`DEC-178`) : ces pages-là ne se disent ni trouvées ni gagnées.
  for (const discoveredSource of ['caravane', 'passeur', 'don', 'echange', 'prologue', 'offerte']) {
    const texte = provenanceDeLaPage({ discoveredSource, apporteePar: { nom: 'Les Racines' } });
    assert.doesNotMatch(texte, /trouv|gagn/i, texte);
  }
});

test('les planches du récit parlent à la caravane : jamais « tu », aucun mot interdit', () => {
  const { planches } = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'data', 'gl', 'tenir', 'recit-planches.json'), 'utf8'),
  );
  const textes = planches.filter((p) => p.texte);
  assert.ok(textes.length >= 17);
  const fautes = textes
    .map((p) => [p.code, tutoiement(p.texte) || findForbiddenString(p.texte)])
    .filter(([, mot]) => mot);
  assert.deepEqual(fautes, []);
});

/**
 * Garde-fous de lore sur les mêmes sources, plus les textes de la connexion et du pied de
 * l'assistant de sort retouchés par le chantier : aucun mot interdit (`glGardeFousCore`), dans
 * une chaîne comme dans un libellé. Les commentaires sont hors contrôle.
 */
const SOURCES_GARDE_FOUS = [
  ...SOURCES_EQUIPE,
  path.join('src', 'gl', 'constants', 'tenirTextes.js'),
  path.join('src', 'gl', 'constants', 'authCover.js'),
  path.join('src', 'gl', 'components', 'spell-cast', 'GLSpellCastFooter.jsx'),
  // Panne réseau dite à un élève sur son compte (au « tu ») : partagée avec ForêtMap, elle
  // atteint les écrans G&L depuis le lot 5.
  path.join('src', 'shared', 'networkFailureMessages.js'),
  // La veillée (chantier « recette », lot veillee-1) : ses deux adresses, contrôlées plus bas.
  path.join('src', 'gl', 'components', 'defis', 'veilleeTextes.js'),
  path.join('src', 'gl', 'components', 'defis', 'veilleeTitres.js'),
  // Les pages (chantier « pages ») : la feuille, « Mes pages », la page du soir, les mots d'état.
  ...SOURCES_DE_LA_PAGE,
  path.join('src', 'gl', 'constants', 'pageTextes.js'),
  path.join('src', 'gl', 'constants', 'mesPagesTextes.js'),
  path.join('src', 'gl', 'components', 'GLSeleneCarnetView.jsx'),
  path.join('src', 'shared', 'glPageEtats.js'),
  path.join('src', 'shared', 'glRecitCore.js'),
  // L'album d'Olu (`DEC-198`) : le bloc des élèves, et l'écran du prof, qui peut être projeté.
  path.join('src', 'gl', 'components', 'GLAlbumOlu.jsx'),
  path.join('src', 'gl', 'components', 'mj', 'GLAlbumOluProf.jsx'),
];

test('écrans de séance et connexion : aucun mot interdit dans les sources', () => {
  const fautes = [];
  for (const rel of SOURCES_GARDE_FOUS) {
    const lignes = sansCommentaires(fs.readFileSync(path.join(ROOT, rel), 'utf8')).split('\n');
    lignes.forEach((ligne, i) => {
      const mot = findForbiddenString(ligne);
      if (mot) fautes.push(`${rel}:${i + 1} « ${mot} » — ${ligne.trim().slice(0, 100)}`);
    });
  }
  assert.deepEqual(fautes, [], `Mot interdit sur un écran d'élève :\n${fautes.join('\n')}`);
});

for (const fichier of ['olu-lignes.json', path.join('exemple', 'olu-lignes.json')]) {
  test(`lignes d'Olu (${fichier}) : « vous » en séance, « tu » seulement en liste blanche`, () => {
    const { lignes } = JSON.parse(
      fs.readFileSync(path.join(ROOT, 'data', 'gl', 'tenir', fichier), 'utf8'),
    );
    assert.ok(Array.isArray(lignes) && lignes.length > 0);
    const fautes = lignes
      .filter((l) => !OLU_AU_TU[l.id] && tutoiement(l.texte))
      .map((l) => `${l.id} : ${l.texte}`);
    assert.deepEqual(fautes, [], `Ligne d'Olu dite à l'équipe au « tu » :\n${fautes.join('\n')}`);
  });
}

test('liste blanche des lignes d’Olu : chaque exception existe et tutoie encore', () => {
  const { lignes } = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'data', 'gl', 'tenir', 'olu-lignes.json'), 'utf8'),
  );
  for (const id of Object.keys(OLU_AU_TU)) {
    const ligne = lignes.find((l) => l.id === id);
    assert.ok(ligne, `${id} a quitté le catalogue : retirer l'exception`);
    assert.ok(tutoiement(ligne.texte), `${id} ne tutoie plus : retirer l'exception`);
  }
});

test('la ligne « un seul écran joue à la fois » parle à l’équipe', () => {
  const { lignes } = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'data', 'gl', 'tenir', 'olu-lignes.json'), 'utf8'),
  );
  assert.equal(
    lignes.find((l) => l.id === 'olu-pf-main')?.texte,
    'Un seul écran joue à la fois. Vous voyez ce que fait votre camarade ; à la prochaine action, cet écran reprend la main.',
  );
});

/**
 * La veillée (DEC-132, DEC-133, DEC-135) : chaque texte existe à deux adresses. Celle de
 * l'équipe (tablette d'équipe, défi lancé par le prof) parle au « vous » ; celle de l'élève (son
 * compte) au « tu ». Un écran ne mélange pas les deux.
 */
async function textesDeLaVeillee() {
  const { pathToFileURL } = require('node:url');
  const mod = await import(
    pathToFileURL(path.join(ROOT, 'src', 'gl', 'components', 'defis', 'veilleeTextes.js')).href
  );
  /** Toutes les chaînes d'une adresse (fonctions appelées avec des valeurs d'exemple). */
  const chaines = (t) => {
    const out = [];
    const visiter = (v, cle) => {
      if (typeof v === 'string') out.push([cle, v]);
      else if (typeof v === 'function') out.push([cle, String(v(3, 6))]);
      else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) visiter(x, k);
    };
    visiter(t, '');
    return out;
  };
  return { vous: chaines(mod.VEILLEE_TEXTES.vous), tu: chaines(mod.VEILLEE_TEXTES.tu) };
}

test('un défi réussi : la page au carnet, « votre » pour l’équipe, « ton » pour un élève', async () => {
  const { pathToFileURL } = require('node:url');
  const { texteDeReussite } = await import(
    pathToFileURL(path.join(ROOT, 'src', 'gl', 'components', 'defis', 'veilleeTextes.js')).href
  );
  for (const suite of [
    { pageGagnee: { titre: 'La mare' } },
    { piste: 'z1' },
    { pageGagnee: { titre: 'La mare' }, piste: 'z1' },
    {},
  ]) {
    assert.equal(tutoiement(texteDeReussite(suite, 'vous')), null);
    assert.ok(!VOUVOIEMENT_RE.test(texteDeReussite(suite, 'tu')), texteDeReussite(suite, 'tu'));
  }
});

const VOUVOIEMENT_RE = /(^|[^\p{L}])(vous|votre|vos)(?=[^\p{L}]|$)|\p{L}ez(?=[\s.,:;!?]|$)/iu;

test('la veillée : au « vous » pour l’équipe, au « tu » pour un élève, jamais les deux', async () => {
  const { vous, tu } = await textesDeLaVeillee();
  assert.ok(vous.length >= 20 && tu.length === vous.length);
  const tutoie = vous.filter(([, texte]) => tutoiement(texte)).map(([k, x]) => `${k} : ${x}`);
  assert.deepEqual(tutoie, [], `Veillée de l'équipe au « tu » :\n${tutoie.join('\n')}`);
  const vouvoie = tu
    .filter(([, texte]) => VOUVOIEMENT_RE.test(texte))
    .map(([k, x]) => `${k} : ${x}`);
  assert.deepEqual(vouvoie, [], `Veillée d'un élève au « vous » :\n${vouvoie.join('\n')}`);
  // Les consignes de l'équipe, mot pour mot (sources/textes.md, section 4.2).
  const consigne = (cle) => vous.find(([k]) => k === cle)?.[1];
  assert.equal(
    consigne('retisser'),
    'Reliez les cartes : chaque flèche va de celui qui est mangé vers celui qui mange. Touchez une carte, puis celle qui la mange.',
  );
  assert.equal(
    consigne('ranger:pays'),
    'Lisez l’indice de chaque carte, puis rangez-la dans le pays où elle vit.',
  );
});
