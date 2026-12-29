'use strict';

/**
 * Dates françaises du front (lot T20 de l'audit du 29/12/2026) : `src/shared/utils/dateFr.js`
 * remplace quatorze fonctions locales qui différaient par le format, par ce qu'elles
 * affichaient sans valeur ('' ou « — ») et devant une valeur illisible ('' ou la chaîne reçue).
 *
 * `COPIES` garde le corps exact de chaque ancienne fonction : ses sorties sont d'abord figées en
 * toutes lettres, puis comparées à celles de l'appel qui l'a remplacée, dans plusieurs fuseaux.
 */
const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const FUSEAUX = [
  'UTC',
  'Africa/Casablanca',
  'Europe/Paris',
  'Pacific/Auckland',
  'America/New_York',
];
const INSTANT = '2026-12-09T08:05:07.000Z';
/** Dates longues, bords de jour et d'année, autres types que les écrans reçoivent. */
const VALIDES = [
  INSTANT,
  '2026-12-31T23:59:59.000Z',
  '2027-01-01T00:00:00.000Z',
  '2026-06-21T12:00:00Z',
  '2026-03-01 09:30:00',
  1798531200000,
  new Date('2026-08-15T17:45:00Z'),
];
const VIDES = [null, undefined, '', 0];
const ILLISIBLES = ['pas une date', '2026-99-99'];

const LONGUE = { day: 'numeric', month: 'long', year: 'numeric' };

const COPIES = [
  {
    nom: 'shared/platform/datetime-fr (forum, commentaires, rapports de tâche)',
    ancienne(value) {
      if (!value) return '';
      const d = new Date(value);
      if (Number.isNaN(d.getTime())) return String(value);
      return d.toLocaleString('fr-FR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    },
    nouvelle: (m) => m.formatDateTimeFr,
    valide: '09/12/2026 08:05',
    vide: '',
    illisible: 'pas une date',
  },
  {
    nom: 'shared/utils/formatDateTime (carnets)',
    ancienne(value) {
      if (!value) return '';
      const d = new Date(value);
      if (Number.isNaN(d.getTime())) return '';
      return d.toLocaleString('fr-FR');
    },
    nouvelle: (m) => m.formatDateTime,
    valide: '09/12/2026 08:05:07',
    vide: '',
    illisible: '',
  },
  {
    nom: 'components/audit/auditFormat formatDateTime',
    ancienne(value) {
      if (!value) return '—';
      const d = new Date(value);
      if (Number.isNaN(d.getTime())) return String(value);
      return d.toLocaleString('fr-FR', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    },
    nouvelle: (m) => (v) =>
      m.formatDateFr(v, 'dateHeureMoisAbrege', { vide: '—', illisible: String }),
    valide: '09 déc. 2026, 08:05',
    vide: '—',
    illisible: 'pas une date',
  },
  {
    nom: 'components/audit/auditFormat formatTime',
    ancienne(value) {
      if (!value) return '—';
      const d = new Date(value);
      if (Number.isNaN(d.getTime())) return '—';
      return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    },
    nouvelle: (m) => (v) => m.formatDateFr(v, 'heure', { vide: '—', illisible: '—' }),
    valide: '08:05',
    vide: '—',
    illisible: '—',
  },
  {
    nom: 'auth/TotpProfileSection et profiles/UserTotpAdminPanel',
    ancienne(value) {
      if (!value) return '';
      const date = new Date(value);
      if (Number.isNaN(date.getTime())) return '';
      return date.toLocaleDateString('fr-FR', LONGUE);
    },
    nouvelle: (m) => (v) => m.formatDateFr(v, 'dateLongue'),
    valide: '9 décembre 2026',
    vide: '',
    illisible: '',
    jourSeul: '29 décembre 2026',
  },
  {
    nom: 'gl/components/GLAlbumOlu',
    ancienne(value) {
      const d = new Date(value || '');
      if (Number.isNaN(d.getTime())) return '';
      return d.toLocaleDateString('fr-FR', LONGUE);
    },
    nouvelle: (m) => (v) => m.formatDateFr(v, 'dateLongue'),
    valide: '9 décembre 2026',
    vide: '',
    illisible: '',
    jourSeul: '29 décembre 2026',
  },
  {
    nom: 'pedago/SessionTeacherPanels',
    ancienne(iso) {
      if (!iso) return '—';
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return '—';
      return d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
    },
    nouvelle: (m) => (v) => m.formatDateFr(v, 'dateCourte', { vide: '—', illisible: '—' }),
    valide: '09/12/2026',
    vide: '—',
    illisible: '—',
    jourSeul: '29/12/2026',
  },
  {
    nom: 'pedago/FresqueTeacherPanel',
    ancienne(iso) {
      if (!iso) return '—';
      try {
        return new Date(iso).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });
      } catch {
        return iso;
      }
    },
    nouvelle: (m) => (v) => m.formatDateFr(v, 'dateHeureCourte', { vide: '—', illisible: String }),
    valide: '09/12/2026 08:05',
    vide: '—',
    // Seul écart, voulu : `toLocaleString` ne lève rien, l'ancienne copie affichait donc « Invalid
    // Date » au lieu de la chaîne que son `catch` annonçait. Le serveur n'envoie que des dates.
    illisible: 'Invalid Date',
    illisibleNouveau: 'pas une date',
  },
  {
    nom: 'utils/moodleAdminReport formatDateTime',
    ancienne(value) {
      if (!value) return '—';
      const d = new Date(value);
      if (Number.isNaN(d.getTime())) return String(value);
      return d.toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });
    },
    nouvelle: (m) => (v) => m.formatDateFr(v, 'dateHeureCourte', { vide: '—', illisible: String }),
    valide: '09/12/2026 08:05',
    vide: '—',
    illisible: 'pas une date',
  },
  {
    nom: 'settings/UserTrackingPanel',
    ancienne(value) {
      if (!value) return '—';
      const d = new Date(value);
      if (Number.isNaN(d.getTime())) return String(value);
      return d.toLocaleString('fr-FR');
    },
    nouvelle: (m) => (v) =>
      m.formatDateFr(v, 'dateHeureSecondes', { vide: '—', illisible: String }),
    valide: '09/12/2026 08:05:07',
    vide: '—',
    illisible: 'pas une date',
  },
  {
    nom: 'gl/admin/GLReferenceDocsPanel',
    ancienne(value) {
      if (!value) return '';
      const date = new Date(value);
      if (Number.isNaN(date.getTime())) return '';
      return date.toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' });
    },
    nouvelle: (m) => (v) => m.formatDateFr(v, 'dateHeureLongue'),
    valide: '9 décembre 2026 à 08:05',
    vide: '',
    illisible: '',
  },
  {
    nom: 'gl/admin/GLSpellTenirEditor',
    ancienne(value) {
      if (!value) return '';
      const d = new Date(value);
      return Number.isNaN(d.getTime())
        ? String(value)
        : d.toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });
    },
    nouvelle: (m) => (v) => m.formatDateFr(v, 'dateHeureCourte', { illisible: String }),
    valide: '09/12/2026 08:05',
    vide: '',
    illisible: 'pas une date',
  },
  {
    nom: 'gl/admin/GLTenirCataloguesCard',
    ancienne(iso) {
      if (!iso) return '';
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return String(iso);
      return d.toLocaleString('fr-FR');
    },
    nouvelle: (m) => (v) => m.formatDateFr(v, 'dateHeureSecondes', { illisible: String }),
    valide: '09/12/2026 08:05:07',
    vide: '',
    illisible: 'pas une date',
  },
];

/** Copie à part : elle lit le jour écrit, sans passer par une date ni par un fuseau. */
function ancienJourEcrit(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value || ''));
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
}

describe('dates françaises du front', { concurrency: false }, () => {
  const fuseauDepart = process.env.TZ;
  let mod;

  before(async () => {
    const fichier = path.join(__dirname, '../src/shared/utils/dateFr.js');
    mod = await import(pathToFileURL(fichier).href);
  });
  after(() => {
    if (fuseauDepart === undefined) delete process.env.TZ;
    else process.env.TZ = fuseauDepart;
  });

  for (const copie of COPIES) {
    test(`${copie.nom} : sorties figées`, () => {
      process.env.TZ = 'UTC';
      const nouvelle = copie.nouvelle(mod);
      for (const fn of [copie.ancienne, nouvelle]) {
        assert.equal(fn(INSTANT), copie.valide);
        for (const vide of VIDES) assert.equal(fn(vide), copie.vide);
      }
      assert.equal(copie.ancienne('pas une date'), copie.illisible);
      assert.equal(nouvelle('pas une date'), copie.illisibleNouveau ?? copie.illisible);
    });

    test(`${copie.nom} : même sortie que l'ancienne, dans chaque fuseau`, () => {
      const nouvelle = copie.nouvelle(mod);
      for (const fuseau of FUSEAUX) {
        process.env.TZ = fuseau;
        for (const valeur of VALIDES) {
          assert.equal(nouvelle(valeur), copie.ancienne(valeur), `${fuseau} — ${valeur}`);
        }
        if (copie.illisibleNouveau) continue;
        for (const valeur of ILLISIBLES) assert.equal(nouvelle(valeur), copie.ancienne(valeur));
      }
    });

    if (copie.jourSeul) {
      test(`${copie.nom} : une date seule garde son jour, quel que soit le fuseau`, () => {
        const nouvelle = copie.nouvelle(mod);
        for (const fuseau of FUSEAUX) {
          process.env.TZ = fuseau;
          assert.equal(nouvelle('2026-12-29'), copie.jourSeul, fuseau);
        }
        // Maroc et France : c'est déjà ce que l'ancienne copie affichait.
        for (const fuseau of ['Africa/Casablanca', 'Europe/Paris']) {
          process.env.TZ = fuseau;
          assert.equal(copie.ancienne('2026-12-29'), copie.jourSeul, fuseau);
        }
      });
    } else {
      test(`${copie.nom} : une date seule sort comme avant`, () => {
        process.env.TZ = 'Africa/Casablanca';
        assert.equal(copie.nouvelle(mod)('2026-12-29'), copie.ancienne('2026-12-29'));
      });
    }
  }

  test('observations/SpeciesObservationReviewPanel : le jour écrit, sans fuseau', () => {
    const cas = {
      '2026-12-29': '29/12/2026',
      '2026-12-29T23:30:00.000Z': '29/12/2026',
      '2026-12-29 23:30:00': '29/12/2026',
      '29/12/2026': '',
      'pas une date': '',
      '': '',
    };
    for (const fuseau of FUSEAUX) {
      process.env.TZ = fuseau;
      for (const [valeur, attendu] of Object.entries(cas)) {
        assert.equal(ancienJourEcrit(valeur), attendu);
        assert.equal(mod.formatJourEcritFr(valeur), attendu);
      }
      assert.equal(mod.formatJourEcritFr(null), '');
    }
  });

  test('un nom de format inconnu est une erreur de code, pas un affichage par défaut', () => {
    assert.throws(() => mod.formatDateFr(INSTANT, 'inconnu'), /inconnu/);
  });
});
