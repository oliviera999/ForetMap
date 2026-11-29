'use strict';

/**
 * Notes du copiste (`data/gl/copiste/notes.json`) — étape CI « Contenu pédagogique ».
 *
 * 41 notes (7 / 8 / 8 / 10 / 8) et 4 enveloppes, posées mot pour mot (décision 30 de l'addendum 3).
 * Le fichier fait foi : la migration `gl_copiste_carnet` est générée depuis lui.
 *
 * Ce test porte **sa propre liste** (décision du 24/11 après-midi) : le filtre commun
 * `findForbiddenString` ne s'applique pas ici. « raté » et « perdu » sont la voix du copiste ; il
 * écrit tout en minuscules, « sélène » comprise ; le verbe « souffler » lui est permis.
 * Les contrôles lisent `titre`, `texte` et `legende` (pas `source`, qui porte d'anciens codes).
 * Un texte ne se corrige pas pour faire passer ce test : un échec se remonte.
 */

const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const assert = require('node:assert/strict');

const ROOT = path.join(__dirname, '..', '..');
const FICHIER = path.join(ROOT, 'data', 'gl', 'copiste', 'notes.json');
const SOURCE = path.join(ROOT, 'docs', 'prompts', 'gl-decisions', 'sources', 'copiste-notes.json');
const json = JSON.parse(fs.readFileSync(FICHIER, 'utf8'));
const NOTES = json.notes;

/** Rang d'une liasse dans le voyage : plateaux 1 à 4, puis juin. */
const RANG_LIASSE = {
  'copiste-p1': 1,
  'copiste-p2': 2,
  'copiste-p3': 3,
  'copiste-p4': 4,
  'copiste-juin': 5,
};
const ATTENDU = {
  'copiste-p1': 7,
  'copiste-p2': 8,
  'copiste-p3': 8,
  'copiste-p4': 10,
  'copiste-juin': 8,
  'copiste-enveloppe': 4,
};
const PREFIXE = {
  'copiste-p1': 'cop-p1-',
  'copiste-p2': 'cop-p2-',
  'copiste-p3': 'cop-p3-',
  'copiste-p4': 'cop-p4-',
  'copiste-juin': 'cop-juin-',
  'copiste-enveloppe': 'cop-env-',
};
/** Verbes d'agent (les mêmes que pour le carnet de Sélène), en début de mot. */
const VERBES_AGENT = [
  'rôde',
  'ronge',
  'attaque',
  'chasse',
  'tue',
  'prend',
  'pris',
  'mord',
  'voudrait',
  'aime',
  'parie',
  'ruse',
];
/** Un visage ne se nomme pas avant son plateau (le copiste écrit en minuscules). */
const VISAGES = [
  ['Grise', /(?<!\p{L})grise(?!\p{L})/iu, 2],
  ['Silence', /(?<!\p{L})silence(?!\p{L})/iu, 3],
  ['Détricotage', /(?<!\p{L})détricotage(?!\p{L})/iu, 4],
  ['Effacement', /(?<!\p{L})effacement(?!\p{L})/iu, 4],
];

const champs = (note) =>
  ['titre', 'texte', 'legende']
    .filter((c) => typeof note[c] === 'string' && note[c])
    .map((c) => [c, note[c]]);

/** Applique un contrôle à chaque champ lu de chaque note ; rend les manquements, code en tête. */
function manquements(regle) {
  const out = [];
  for (const note of NOTES) {
    for (const [champ, texte] of champs(note)) {
      const trouve = regle(texte, note);
      if (trouve) out.push(`${note.code} (${champ}) : ${trouve}`);
    }
  }
  return out;
}
const aucun = (liste, quoi) => assert.deepEqual(liste, [], `${quoi} :\n  ${liste.join('\n  ')}`);
const extrait = (texte, m) =>
  `« …${texte.slice(Math.max(0, m.index - 20), m.index + m[0].length + 20)}… »`;
const interdit = (re) => (texte) => {
  const m = re.exec(texte);
  return m ? extrait(texte, m) : null;
};
/** Rang de plateau d'une note : celui de sa liasse ; une enveloppe porte le rang de son ordre. */
const rang = (note) =>
  note.liasse === 'copiste-enveloppe' ? Number(note.ordre) : RANG_LIASSE[note.liasse];

test('copiste : format, 45 entrées, codes uniques', () => {
  assert.equal(json.format, 'copiste-notes v1');
  assert.equal(NOTES.length, 45, 'nombre de notes et d’enveloppes');
  assert.equal(new Set(NOTES.map((n) => n.code)).size, 45, 'un code est en double');
  for (const note of NOTES) {
    assert.ok(typeof note.titre === 'string' && note.titre.trim(), `${note.code} : titre vide`);
    assert.ok(typeof note.texte === 'string' && note.texte.trim(), `${note.code} : texte vide`);
    assert.ok(note.code.length <= 64, `${note.code} : code trop long pour la base`);
    assert.ok(note.liasse.length <= 32, `${note.code} : liasse trop longue pour la base`);
    assert.ok(note.titre.length <= 255, `${note.code} : titre trop long pour la base`);
  }
});

test('copiste : 7 / 8 / 8 / 10 / 8 notes par liasse, plus 4 enveloppes, rangées dans l’ordre', () => {
  const parLiasse = {};
  for (const note of NOTES) (parLiasse[note.liasse] ||= []).push(note);
  assert.deepEqual(
    Object.fromEntries(Object.entries(parLiasse).map(([k, v]) => [k, v.length])),
    ATTENDU,
  );
  for (const [liasse, notes] of Object.entries(parLiasse)) {
    notes.forEach((note, i) => {
      assert.equal(note.ordre, i + 1, `${note.code} : ordre dans la liasse`);
      const large = liasse === 'copiste-enveloppe' ? String(i + 1) : String(i + 1).padStart(2, '0');
      assert.equal(note.code, `${PREFIXE[liasse]}${large}`, `${note.code} : code attendu`);
    });
  }
  assert.equal(NOTES[0].titre, 'Le café', 'cop-p1-01');
  assert.equal(NOTES.find((n) => n.code === 'cop-juin-08').titre, 'La lettre');
  assert.equal(NOTES.find((n) => n.code === 'cop-env-1').titre, 'Enveloppe « baobab »');
});

test('copiste : une légende pour chaque enveloppe, et pour elles seules', () => {
  for (const note of NOTES) {
    if (note.liasse === 'copiste-enveloppe') {
      assert.ok(note.legende && note.legende.trim(), `${note.code} : légende absente`);
    } else {
      assert.equal(note.legende, null, `${note.code} : une note n’a pas de légende`);
    }
  }
});

test('copiste : Sélène n’est jamais dite morte ; le cri de l’oiseau n’est pas écrit', () => {
  // « plantes mortes » et « elle ne meurt pas ici » restent permis : mot entier seulement.
  aucun(manquements(interdit(/(?<!\p{L})morte(?!\p{L})/iu)), 'mot « morte »');
  aucun(manquements(interdit(/kr(?:â|aa)/iu)), 'cri de l’oiseau');
});

test('copiste : aucune direction (ni « sud », ni « derrière vous »)', () => {
  aucun(manquements(interdit(/(?<!\p{L})sud(?!\p{L})/iu)), 'mot « sud »');
  aucun(manquements(interdit(/derrière vous/iu)), '« derrière vous »');
});

test('copiste : il dit « vous », jamais « tu » (hors d’une citation entre guillemets)', () => {
  aucun(
    manquements((texte) => {
      const horsCitation = texte.replace(/«[^»]*»/g, '« »');
      const m = /(?<!\p{L})tu(?!\p{L})/iu.exec(horsCitation);
      return m ? extrait(horsCitation, m) : null;
    }),
    'mot « tu »',
  );
});

test('copiste : aucun visage nommé avant son plateau', () => {
  aucun(
    manquements((texte, note) => {
      for (const [nom, re, plateau] of VISAGES) {
        const m = re.exec(texte);
        if (m && rang(note) < plateau) {
          return `« ${nom} » avant le plateau ${plateau} ${extrait(texte, m)}`;
        }
      }
      return null;
    }),
    'visage nommé trop tôt',
  );
});

test('copiste, liste propre : il dit « l’oiseau », jamais « corbeau »', () => {
  aucun(manquements(interdit(/corbeau/iu)), 'mot « corbeau »');
});

test('copiste, liste propre : ni le Souffle ni le voile ne sont des agents', () => {
  const verbes = VERBES_AGENT.join('|');
  // « Souffle » avec sa majuscule : le verbe « souffler » en minuscules reste permis.
  aucun(
    manquements(
      interdit(new RegExp(`(?:Souffle|[Vv]oile)[\\s\\S]{0,40}?(?<!\\p{L})(?:${verbes})`, 'u')),
    ),
    'Souffle ou voile suivi d’un verbe d’agent',
  );
  aucun(manquements(interdit(/monstre|ennemi/iu)), '« monstre » ou « ennemi »');
});

test('copiste, liste propre : jamais le visage de Sélène', () => {
  aucun(
    manquements(interdit(/visage[\s\S]{0,60}s[ée]l[èe]ne|s[ée]l[èe]ne[\s\S]{0,60}visage/iu)),
    '« visage » près de « sélène »',
  );
});

test('copiste : la dernière note du plateau 4 se termine par « elle m’a sauvé la vie. »', () => {
  const p4 = NOTES.filter((n) => n.liasse === 'copiste-p4').sort((a, b) => a.ordre - b.ordre);
  const derniere = p4[p4.length - 1];
  assert.ok(
    derniere.texte.endsWith("elle m'a sauvé la vie."),
    `${derniere.code} : la dernière ligne du plateau 4 a changé`,
  );
});

test('copiste : la migration porte chaque note du fichier, mot pour mot', () => {
  const dir = path.join(ROOT, 'migrations');
  const nom = fs.readdirSync(dir).find((f) => /^\d{3}_gl_copiste_carnet\.sql$/.test(f));
  assert.ok(nom, 'migration gl_copiste_carnet introuvable');
  const sql = fs.readFileSync(path.join(dir, nom), 'utf8');
  const litteral = (s) => `'${s.replace(/'/g, "''")}'`;
  const manques = [];
  for (const note of NOTES) {
    const incipit = [...note.texte].slice(0, 80).join('');
    const attendu = [
      `(${litteral(note.code)}, 'copiste', ${litteral(note.liasse)}, ${note.ordre},`,
      `${litteral(note.titre)},`,
      `${litteral(note.texte)},`,
      `${litteral(incipit)},`,
    ].join('\n   ');
    if (!sql.includes(attendu)) manques.push(note.code);
  }
  aucun(manques, 'note absente de la migration (la régénérer depuis le fichier)');
});

test('copiste : le fichier du dépôt est celui du chantier, octet pour octet', (t) => {
  if (!fs.existsSync(SOURCE)) {
    t.skip('sources du chantier retirées du dépôt');
    return;
  }
  assert.ok(
    fs.readFileSync(FICHIER).equals(fs.readFileSync(SOURCE)),
    'data/gl/copiste/notes.json diffère de docs/prompts/gl-decisions/sources/copiste-notes.json',
  );
});
