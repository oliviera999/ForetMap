'use strict';

/**
 * `scripts/gl-audit-pistes.js` (chantier G&L « recette », lot `pistes-1`, M22) : la cible de la
 * piste est celle de `pisteDeReponse` (glossaire d'abord, ressource qui nomme la réponse sautée),
 * et le verdict automatique ne dit jamais « oui ». Extrait en mémoire : aucune base lue.
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  auditer,
  baseEnMemoire,
  lecteursMemoire,
  versMarkdown,
} = require('../scripts/gl-audit-pistes');

const question = {
  question_code: 'QCM0467',
  question: "Qu'est-ce que l'arbre y gagne ?",
  choix_a: 'Ses branches deviennent plus solides.',
  choix_b: 'Il n’a plus besoin de pluie.',
  choix_c: 'Ses feuilles repoussent.',
  choix_d: 'Ses graines voyagent loin de lui.',
  choix_e: 'Ses fruits deviennent plus sucrés.',
  reponse_correcte: 'D',
  statut: 'actif',
};
const fiche = (anecdote) => ({
  species_code: 'SP0181',
  nom_commun: 'Arganier',
  statut: 'actif',
  description_courte: 'Arbre du sud-ouest marocain.',
  anecdote,
});
const zone = { zone_key: 'cz-p2-05', question_code: 'QCM0467', especes: ['SP0181'] };

async function lancer({ especes, glossaire = [], zones = [zone] }) {
  const base = baseEnMemoire({ questions: [question], especes, glossaire });
  return auditer(base, zones, lecteursMemoire(base));
}

test('la piste de l’arganier : « non » avant l’anecdote de la section 7, « à voir » après', async () => {
  const [avant] = await lancer({
    especes: [fiche('Les chèvres grimpent dans ses branches pour manger ses fruits.')],
  });
  assert.equal(avant.cible, 'fiche « Arganier » (SP0181)');
  assert.equal(avant.reponse, 'Ses graines voyagent loin de lui.');
  assert.equal(avant.verdict, 'non');
  const [apres] = await lancer({
    especes: [
      fiche(
        'Plus tard, elles recrachent les noyaux un peu plus loin : leurs graines voyagent, elles sèment de nouveaux arganiers.',
      ),
    ],
  });
  assert.equal(apres.verdict, 'à voir');
});

test('glossaire d’abord, et un mot qui nomme la réponse est sauté', async () => {
  const glossaire = [
    { glossary_code: 'GL0001', terme: 'graines', statut: 'actif', definition_courte: 'x' },
    { glossary_code: 'GL0002', terme: 'dispersion', statut: 'actif', definition_courte: 'y' },
  ];
  const [l] = await lancer({
    especes: [fiche('z')],
    glossaire,
    zones: [{ ...zone, glossaire: ['GL0001', 'GL0002'] }],
  });
  assert.equal(l.cible, 'mot « dispersion » (GL0002)');
});

test('zone sans fiche ni mot : signalée, verdict « non » ; le tableau Markdown a une ligne par zone', async () => {
  const lignes = await lancer({ especes: [], zones: [{ ...zone, especes: [] }, zone] });
  assert.equal(lignes[0].note, 'zone sans fiche ni mot');
  assert.equal(lignes[0].verdict, 'non');
  assert.ok(lignes.every((l) => l.verdict !== 'oui'));
  assert.equal(versMarkdown(lignes).trim().split('\n').length, 2 + lignes.length);
});
