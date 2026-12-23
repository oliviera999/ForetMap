'use strict';

/**
 * Journal persistant du cycle de vie du process (`lib/bootJournal.js`).
 * Ce qui est vérifié ici, c'est la **qualification de l'arrêt précédent** : c'est elle
 * qui distingue un redémarrage de déploiement d'un arrêt subi, donc qui oriente le
 * diagnostic d'une indisponibilité en production (o2switch / Passenger).
 */

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const journal = require('../lib/bootJournal');

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'foretmap-boot-journal-'));
let fileSeq = 0;

/** Isole chaque test dans son propre fichier de journal. */
function useTempJournal(lines = []) {
  fileSeq += 1;
  const file = path.join(tmpRoot, `journal-${fileSeq}.ndjson`);
  if (lines.length > 0) {
    fs.writeFileSync(file, `${lines.map((l) => JSON.stringify(l)).join('\n')}\n`, 'utf8');
  }
  process.env.FORETMAP_BOOT_JOURNAL_FILE = file;
  journal.resetStopRecordedForTests();
  return file;
}

test.afterEach(() => {
  delete process.env.FORETMAP_BOOT_JOURNAL_FILE;
  delete process.env.FORETMAP_BOOT_JOURNAL;
  delete process.env.FORETMAP_BOOT_JOURNAL_MAX_ENTRIES;
});

test('classifyPreviousStop : journal vide -> none', () => {
  assert.deepStrictEqual(journal.classifyPreviousStop([]), {
    previousStop: 'none',
    previousStopReason: null,
    previousStopAt: null,
  });
});

test('classifyPreviousStop : dernier évènement = stop -> arrêt maîtrisé, avec sa raison', () => {
  const out = journal.classifyPreviousStop([
    { event: 'boot', at: '2026-08-26T10:00:00.000Z' },
    { event: 'stop', at: '2026-08-26T11:00:00.000Z', reason: 'restart' },
  ]);
  assert.strictEqual(out.previousStop, 'graceful');
  assert.strictEqual(out.previousStopReason, 'restart');
  assert.strictEqual(out.previousStopAt, '2026-08-26T11:00:00.000Z');
});

test('classifyPreviousStop : dernier évènement = crash -> crash', () => {
  const out = journal.classifyPreviousStop([
    { event: 'boot', at: '2026-08-26T10:00:00.000Z' },
    { event: 'crash', at: '2026-08-26T10:05:00.000Z', kind: 'uncaughtException' },
  ]);
  assert.strictEqual(out.previousStop, 'crash');
  assert.strictEqual(out.previousStopReason, 'uncaughtException');
});

test('classifyPreviousStop : boot suivi d’un boot -> process tué sans signal (hard)', () => {
  const out = journal.classifyPreviousStop([
    { event: 'stop', at: '2026-08-26T09:00:00.000Z', reason: 'SIGTERM' },
    { event: 'boot', at: '2026-08-26T10:00:00.000Z' },
  ]);
  assert.strictEqual(out.previousStop, 'hard');
  assert.strictEqual(out.previousStopReason, null);
});

test('recordBoot : après un arrêt tracé, mesure la fenêtre d’indisponibilité', () => {
  const now = Date.parse('2026-08-26T12:00:00.000Z');
  useTempJournal([
    { event: 'boot', at: '2026-08-26T11:00:00.000Z' },
    { event: 'stop', at: '2026-08-26T11:59:30.000Z', reason: 'restart' },
  ]);
  const entry = journal.recordBoot({ version: '1.129.0', now });
  assert.strictEqual(entry.event, 'boot');
  assert.strictEqual(entry.previousStop, 'graceful');
  assert.strictEqual(entry.previousStopReason, 'restart');
  assert.strictEqual(entry.downtimeMs, 30000);
  assert.strictEqual(entry.version, '1.129.0');
  assert.strictEqual(journal.readEntries().length, 3);
});

test('recordBoot : sans arrêt tracé, pas de durée d’indisponibilité inventée', () => {
  useTempJournal([{ event: 'boot', at: '2026-08-26T11:00:00.000Z' }]);
  const entry = journal.recordBoot({ now: Date.parse('2026-08-26T12:00:00.000Z') });
  assert.strictEqual(entry.previousStop, 'hard');
  assert.strictEqual(entry.downtimeMs, null);
});

test('recordStop : un seul enregistrement d’arrêt par process', () => {
  useTempJournal();
  assert.ok(journal.recordStop('restart'));
  assert.strictEqual(journal.recordStop('SIGTERM'), null);
  const entries = journal.readEntries();
  assert.strictEqual(entries.length, 1);
  assert.strictEqual(entries[0].reason, 'restart');
});

test('recordCrash : tronque le message et n’écrase pas un arrêt déjà tracé', () => {
  useTempJournal();
  const entry = journal.recordCrash('uncaughtException', new Error('x'.repeat(500)));
  assert.strictEqual(entry.kind, 'uncaughtException');
  assert.strictEqual(entry.message.length, 300);
  assert.strictEqual(journal.recordStop('SIGTERM'), null);
});

test('readEntries : une ligne tronquée (arrêt brutal en pleine écriture) est ignorée', () => {
  const file = useTempJournal([{ event: 'boot', at: '2026-08-26T10:00:00.000Z' }]);
  fs.appendFileSync(file, '{"event":"stop","at":"2026-08\n', 'utf8');
  const entries = journal.readEntries();
  assert.strictEqual(entries.length, 1);
  assert.strictEqual(entries[0].event, 'boot');
});

test('summarizeBootJournal : compte par nature et ignore hors fenêtre', () => {
  const now = Date.parse('2026-08-26T12:00:00.000Z');
  const iso = (minutesAgo) => new Date(now - minutesAgo * 60000).toISOString();
  useTempJournal([
    { event: 'stop', at: iso(60 * 40), reason: 'restart' }, // hors fenêtre 24 h
    { event: 'stop', at: iso(300), reason: 'restart' },
    { event: 'boot', at: iso(299), previousStop: 'graceful', downtimeMs: 60000 },
    { event: 'stop', at: iso(200), reason: 'SIGTERM' },
    { event: 'stop', at: iso(180), reason: 'env_invalid' },
    { event: 'boot', at: iso(150), previousStop: 'graceful', downtimeMs: 40000 },
    { event: 'boot', at: iso(30), previousStop: 'hard', downtimeMs: null },
  ]);
  const s = journal.summarizeBootJournal({ now });
  assert.strictEqual(s.counts.deployRestarts, 1);
  assert.strictEqual(s.counts.hostStops, 1);
  assert.strictEqual(s.counts.startupFailures, 1);
  assert.strictEqual(s.counts.boots, 3);
  assert.strictEqual(s.counts.hardKills, 1);
  assert.strictEqual(s.counts.crashes, 0);
  assert.strictEqual(s.downtime.samples, 2);
  assert.strictEqual(s.downtime.totalMs, 100000);
  assert.strictEqual(s.downtime.averageMs, 50000);
});

test("summarizeBootJournal : un refus de démarrage n'est pas compté comme arrêt hébergeur", () => {
  const now = Date.now();
  useTempJournal([
    { event: 'stop', at: new Date(now - 120000).toISOString(), reason: 'env_invalid' },
    { event: 'stop', at: new Date(now - 60000).toISOString(), reason: 'listen_error' },
  ]);
  const s = journal.summarizeBootJournal({ now });
  assert.strictEqual(s.counts.startupFailures, 2);
  assert.strictEqual(s.counts.hostStops, 0);
  assert.strictEqual(s.verdict, 'startup_failures');
  assert.match(s.advice, /\.env/);
});

test('summarizeBootJournal : un crash prime sur toute autre cause', () => {
  const now = Date.now();
  useTempJournal([
    { event: 'crash', at: new Date(now - 60000).toISOString(), kind: 'unhandledRejection' },
    { event: 'boot', at: new Date(now - 59000).toISOString(), previousStop: 'crash' },
  ]);
  const s = journal.summarizeBootJournal({ now });
  assert.strictEqual(s.verdict, 'crashes');
  assert.match(s.advice, /bug applicatif/);
});

test('summarizeBootJournal : deux process tués sans signal -> verdict mémoire/LVE', () => {
  const now = Date.now();
  useTempJournal([
    { event: 'boot', at: new Date(now - 300000).toISOString(), previousStop: 'hard' },
    { event: 'boot', at: new Date(now - 100000).toISOString(), previousStop: 'hard' },
  ]);
  const s = journal.summarizeBootJournal({ now });
  assert.strictEqual(s.verdict, 'hard_kills');
  assert.match(s.advice, /LVE/);
});

test("summarizeBootJournal : arrêts hébergeur répétés -> verdict host_idle_stops, conseil sur l'attente", () => {
  const now = Date.now();
  const entries = [];
  for (let i = 1; i <= 4; i += 1) {
    entries.push({
      event: 'stop',
      at: new Date(now - i * 600000).toISOString(),
      reason: 'SIGTERM',
    });
  }
  useTempJournal(entries);
  const s = journal.summarizeBootJournal({ now });
  assert.strictEqual(s.verdict, 'host_idle_stops');
  assert.match(s.advice, /SIGTERM/);
  assert.match(s.advice, /AUTO_DEPLOY_KEEPALIVE_INTERVAL/);
  assert.doesNotMatch(s.advice, /ticket|inactivité/i);
  assert.ok(s.advice.length <= 600, `${s.advice.length} caractères`);
});

test('summarizeBootJournal : déploiements en rafale -> verdict deploy_churn', () => {
  const now = Date.now();
  const entries = [];
  for (let i = 1; i <= 5; i += 1) {
    entries.push({
      event: 'stop',
      at: new Date(now - i * 300000).toISOString(),
      reason: 'restart',
    });
  }
  useTempJournal(entries);
  const s = journal.summarizeBootJournal({ now });
  assert.strictEqual(s.verdict, 'deploy_churn');
});

test('summarizeBootJournal : journal calme -> stable', () => {
  const now = Date.now();
  useTempJournal([
    { event: 'stop', at: new Date(now - 3600000).toISOString(), reason: 'restart' },
    { event: 'boot', at: new Date(now - 3590000).toISOString(), previousStop: 'graceful' },
  ]);
  assert.strictEqual(journal.summarizeBootJournal({ now }).verdict, 'stable');
});

test('recordBoot : le journal est borné (compactage au démarrage)', () => {
  process.env.FORETMAP_BOOT_JOURNAL_MAX_ENTRIES = '50';
  const lines = [];
  for (let i = 0; i < 200; i += 1) {
    lines.push({ event: 'boot', at: new Date(Date.now() - (200 - i) * 1000).toISOString() });
  }
  useTempJournal(lines);
  journal.recordBoot({});
  assert.strictEqual(journal.readEntries().length, 51);
});

test('journal désactivé sous NODE_ENV=test sans chemin explicite', () => {
  const previousEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = 'test';
  delete process.env.FORETMAP_BOOT_JOURNAL_FILE;
  try {
    assert.strictEqual(journal.isBootJournalEnabled(), false);
    assert.strictEqual(journal.recordBoot({}), null);
  } finally {
    if (previousEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousEnv;
  }
});

test('FORETMAP_BOOT_JOURNAL=0 coupe l’écriture même avec un chemin défini', () => {
  useTempJournal();
  process.env.FORETMAP_BOOT_JOURNAL = '0';
  assert.strictEqual(journal.isBootJournalEnabled(), false);
  assert.strictEqual(journal.recordBoot({}), null);
});

test('summarizeBootJournal : un redémarrage depuis l’IHM admin n’est pas un arrêt hébergeur', () => {
  const now = Date.now();
  const iso = (secondsAgo) => new Date(now - secondsAgo * 1000).toISOString();
  useTempJournal([
    { event: 'stop', at: iso(600), reason: 'restart-gui' },
    { event: 'boot', at: iso(590), previousStop: 'graceful', previousStopReason: 'restart-gui' },
    { event: 'stop', at: iso(300), reason: 'restart-gui' },
    { event: 'boot', at: iso(290), previousStop: 'graceful', previousStopReason: 'restart-gui' },
    { event: 'stop', at: iso(120), reason: 'restart-gui' },
  ]);
  const s = journal.summarizeBootJournal({ now });
  assert.strictEqual(s.counts.deployRestarts, 3);
  // Sans cette distinction, trois redémarrages volontaires suffisaient à rendre le
  // verdict `host_idle_stops` et à donner le conseil des arrêts de l'hébergeur, inutile.
  assert.strictEqual(s.counts.hostStops, 0);
  assert.notStrictEqual(s.verdict, 'host_idle_stops');
});

test('summarizeBootJournal : `recent` ne sort pas de la fenêtre demandée', () => {
  const now = Date.now();
  const hoursAgo = (h) => new Date(now - h * 3600 * 1000).toISOString();
  useTempJournal([
    { event: 'stop', at: hoursAgo(72), reason: 'SIGTERM' },
    { event: 'boot', at: hoursAgo(71), previousStop: 'graceful' },
    { event: 'stop', at: hoursAgo(0.5), reason: 'restart' },
  ]);
  const s = journal.summarizeBootJournal({ now, windowHours: 1 });
  assert.strictEqual(s.recent.length, 1);
  assert.strictEqual(s.recent[0].reason, 'restart');
  assert.strictEqual(s.entriesBeforeWindow, 2);
});

test('summarizeBootJournal : fenêtre sans évènement -> recent vide, historique signalé', () => {
  const now = Date.now();
  useTempJournal([
    { event: 'stop', at: new Date(now - 72 * 3600 * 1000).toISOString(), reason: 'restart' },
  ]);
  const s = journal.summarizeBootJournal({ now, windowHours: 24 });
  assert.deepStrictEqual(s.recent, []);
  assert.strictEqual(s.entriesBeforeWindow, 1);
  assert.strictEqual(s.verdict, 'stable');
});

test('resolveStopReason : un signal qui suit un touch de tmp/restart.txt est un redémarrage voulu', () => {
  // Roue de secours du cron sans DEPLOY_SECRET (scripts/auto-deploy-cron.sh, restart_app) :
  // Passenger arrête l'app par un signal quand tmp/restart.txt change.
  const file = path.join(tmpRoot, `restart-${Date.now()}.txt`);
  const startedAtMs = Date.now() - 60 * 60 * 1000;
  const now = Date.now();
  // Pas de fichier : arrêt ordinaire.
  assert.strictEqual(journal.resolveStopReason('SIGTERM', { file, now, startedAtMs }), 'SIGTERM');

  fs.writeFileSync(file, '');
  const touchedAt = new Date(now - 30 * 1000);
  fs.utimesSync(file, touchedAt, touchedAt);
  assert.strictEqual(
    journal.resolveStopReason('SIGTERM', { file, now, startedAtMs }),
    'restart-file',
  );
  assert.strictEqual(
    journal.resolveStopReason('SIGINT', { file, now, startedAtMs }),
    'restart-file',
  );
  // Motif déjà connu : rendu tel quel.
  assert.strictEqual(journal.resolveStopReason('restart', { file, now, startedAtMs }), 'restart');

  // Touché avant le démarrage de ce process : déjà consommé par un redémarrage précédent.
  assert.strictEqual(
    journal.resolveStopReason('SIGTERM', { file, now, startedAtMs: now - 10 * 1000 }),
    'SIGTERM',
  );
  // Touché il y a trop longtemps : sans lien avec ce signal.
  const old = new Date(now - 60 * 60 * 1000 + 1000);
  fs.utimesSync(file, old, old);
  assert.strictEqual(journal.resolveStopReason('SIGTERM', { file, now, startedAtMs }), 'SIGTERM');
});

test('summarizeBootJournal : un redémarrage par tmp/restart.txt n’est pas un arrêt hébergeur', () => {
  const now = Date.now();
  const iso = (secondsAgo) => new Date(now - secondsAgo * 1000).toISOString();
  useTempJournal([
    { event: 'stop', at: iso(600), reason: 'restart-file' },
    { event: 'boot', at: iso(590), previousStop: 'graceful', previousStopReason: 'restart-file' },
    { event: 'stop', at: iso(300), reason: 'restart-file' },
    { event: 'boot', at: iso(290), previousStop: 'graceful', previousStopReason: 'restart-file' },
    { event: 'stop', at: iso(120), reason: 'restart-file' },
  ]);
  const s = journal.summarizeBootJournal({ now });
  assert.strictEqual(s.counts.deployRestarts, 3);
  assert.strictEqual(s.counts.hostStops, 0);
  assert.notStrictEqual(s.verdict, 'host_idle_stops');
});

test('summarizeBootJournal : causes par jour et arrêts brutaux par heure (heure du serveur)', () => {
  const at = (y, mo, d, h, mi = 0) => new Date(y, mo - 1, d, h, mi).getTime();
  const now = at(2026, 11, 11, 12);
  const iso = (ms) => new Date(ms).toISOString();
  useTempJournal([
    { event: 'boot', at: iso(at(2026, 11, 9, 23, 6)), previousStop: 'hard' },
    { event: 'boot', at: iso(at(2026, 11, 10, 3, 8)), previousStop: 'hard' },
    { event: 'stop', at: iso(at(2026, 11, 10, 13, 34)), reason: 'restart' },
    { event: 'boot', at: iso(at(2026, 11, 10, 13, 35)), previousStop: 'graceful' },
    { event: 'boot', at: iso(at(2026, 11, 11, 3, 18)), previousStop: 'hard' },
    { event: 'rss', at: iso(at(2026, 11, 11, 4)), rssMb: 140 },
  ]);
  const s = journal.summarizeBootJournal({ now, windowHours: 168 });
  assert.strictEqual(s.windowHours, 168);
  assert.deepStrictEqual(Object.keys(s.byDay).sort(), ['2026-11-09', '2026-11-10', '2026-11-11']);
  assert.strictEqual(s.byDay['2026-11-09'].hardKills, 1);
  assert.strictEqual(s.byDay['2026-11-10'].hardKills, 1);
  assert.strictEqual(s.byDay['2026-11-10'].deployRestarts, 1);
  assert.strictEqual(s.byDay['2026-11-10'].boots, 2);
  assert.strictEqual(s.byDay['2026-11-11'].hardKills, 1);
  assert.strictEqual(s.hardKillsByHour.length, 24);
  assert.strictEqual(s.hardKillsByHour[3], 2);
  assert.strictEqual(s.hardKillsByHour[23], 1);
  assert.strictEqual(
    s.hardKillsByHour.reduce((a, b) => a + b, 0),
    s.counts.hardKills,
  );
});
