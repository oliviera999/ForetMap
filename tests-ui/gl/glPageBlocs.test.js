import { describe, test, expect } from 'vitest';
import { BLOCS_MAX, blocsDeLaPage, paragraphesDeLaPage } from '../../src/gl/utils/glPageBlocs.js';
import { provenanceDeLaPage } from '../../src/gl/constants/pageTextes.js';

const texteDe = (...longueurs) =>
  longueurs.map((n) => `Un ${'mot '.repeat(Math.round(n / 4) - 2)}fin.`).join('\n\n');
const tailles = (texte) => blocsDeLaPage(paragraphesDeLaPage(texte)).map((b) => b.length);

describe('Les blocs d’une page', () => {
  test('une page brève vient d’un bloc, quel que soit le nombre de paragraphes', () => {
    expect(tailles(texteDe(80, 90, 100))).toEqual([3]);
  });

  test('un paragraphe par geste ; les courts rejoignent leur voisin', () => {
    expect(tailles(texteDe(340, 240, 600, 370))).toEqual([1, 1, 1, 1]);
    expect(tailles(texteDe(340, 60, 600, 370))).toEqual([2, 1, 1]);
    expect(tailles(texteDe(340, 300, 40))).toEqual([1, 2]);
  });

  test('cinq blocs au plus : avec la ficelle, cinq gestes', () => {
    expect(tailles(texteDe(...Array(10).fill(300))).length).toBeLessThanOrEqual(BLOCS_MAX);
  });

  test('tout le texte est là, dans l’ordre, un filet à part', () => {
    const texte = 'Une phrase. Une autre.\n\nUne suite…\n\n***\n\nEt la fin. Voilà.';
    const paragraphes = paragraphesDeLaPage(texte);
    expect(paragraphes.map((p) => p.filet)).toEqual([false, false, true, false]);
    expect(
      paragraphes
        .flatMap((p) => p.segments.map((s) => s.brut))
        .join('')
        .replace(/\s/g, ''),
    ).toBe(texte.replace(/\s/g, ''));
  });

  test('une page de deux phrases sur deux paragraphes : une phrase, un seul bouton', () => {
    const [un, deux] = paragraphesDeLaPage('Le premier.\n\nLe second.');
    expect([un.segments[0].index, deux.segments[0].index]).toEqual([0, 0]);
    expect([un.segments[0].tete, deux.segments[0].tete]).toEqual([true, false]);
  });

  test('sans texte, aucun bloc', () => {
    for (const vide of [null, undefined, '', '  \n ']) {
      expect(blocsDeLaPage(paragraphesDeLaPage(vide))).toEqual([]);
    }
  });
});

describe('D’où vient une page', () => {
  const dire = (page, options) => provenanceDeLaPage(page, options);

  test('à l’élève et à l’équipe', () => {
    expect(dire({ discoveredSource: 'chasse' })).toBe('Trouvée par ton équipe.');
    expect(dire({ discoveredSource: 'lecture' }, { adresse: 'vous' })).toBe(
      'Tenue par votre équipe.',
    );
    expect(dire({ discoveredSource: 'passeur' })).toBe('Lue par le Passeur.');
  });

  test('la fiche d’un autre membre de l’équipe ne dit pas « ta fiche »', () => {
    const page = { discoveredSource: 'espece', discoveredByPlayerId: '4' };
    expect(dire(page, { playerId: 4 })).toBe('Ta fiche mène à cette page.');
    expect(dire(page, { playerId: 5 })).toBe('Une fiche de l’équipe mène à cette page.');
  });

  test('une page offerte dit l’équipe ; une source inconnue ne dit rien', () => {
    expect(dire({ discoveredSource: 'offerte', apporteePar: { nom: 'Les Mousses' } })).toBe(
      'Apportée par Les Mousses.',
    );
    for (const page of [
      null,
      {},
      { discoveredSource: 'offerte' },
      { discoveredSource: 'constructor' },
      { discoveredSource: 'zone' },
    ]) {
      expect(dire(page)).toBeNull();
    }
  });
});
