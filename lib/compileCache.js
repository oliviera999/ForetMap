'use strict';

/**
 * Cache de compilation de Node pour le démarrage de l'application (`app.js`).
 *
 * Pourquoi : Passenger arrête l'application une vingtaine de fois par jour (`passenger-stdin`,
 * docs/EXPLOITATION.md) et chaque retour recharge plus de mille modules. Node sait garder leur
 * code compilé sur disque et le relire au démarrage suivant
 * (https://nodejs.org/api/module.html#module-compile-cache).
 *
 * Règle absolue : **rien ici ne peut empêcher l'application de démarrer**. Dossier absent, non
 * inscriptible, disque plein, fichier de cache abîmé, API absente (Node < 22.1) : on démarre sans
 * cache. `NODE_DISABLE_COMPILE_CACHE=1` le coupe sans redéployer (Setup Node.js App).
 *
 * Taille : Node range ses fichiers dans un sous-dossier par version de Node, un fichier par module
 * (un module modifié réécrit le sien). Le dossier ne grossit donc que par les modules renommés et
 * les changements de version de Node : `pruneCompileCache` retire les sous-dossiers des autres
 * versions, et vide celui en cours au-delà de `MAX_FILES` (le démarrage suivant le remplit).
 *
 * N'importer ici que des modules de Node : ce fichier est chargé avant le cache.
 */

const fs = require('node:fs');
const path = require('node:path');
const nodeModule = require('node:module');

/** Un remplissage compte environ 1 400 fichiers (5 à 8 Mo) : la borne en laisse trois et demi. */
const MAX_FILES = 5000;
/** Sous-dossiers d'autres versions retirés au plus par démarrage. */
const MAX_STALE_DIRS = 20;
/** Laisse passer la requête qui a réveillé l'application avant d'écrire (écriture synchrone). */
const FLUSH_DELAY_MS = 3000;

function reasonOf(err) {
  return String(err?.message || err)
    .split('\n')[0]
    .slice(0, 200);
}

function countFiles(dir) {
  try {
    return fs.readdirSync(dir).length;
  } catch {
    return 0;
  }
}

/**
 * Active le cache dans `dir`. Ne lève jamais.
 * @param {string} dir Dossier du cache (créé par Node s'il manque).
 * @param {{ api?: object }} [options] `api` : module `node:module` (tests).
 * @returns {{ active: boolean, reason: string|null, dir: string, current: string|null, filesAtStart: number }}
 *   `current` : sous-dossier de la version de Node en cours.
 */
function enableCompileCache(dir, { api = nodeModule } = {}) {
  const off = (reason) => ({ active: false, reason, dir, current: null, filesAtStart: 0 });
  try {
    if (typeof api.enableCompileCache !== 'function')
      return off(`absent de Node ${process.version}`);
    const result = api.enableCompileCache(dir);
    const current = typeof api.getCompileCacheDir === 'function' ? api.getCompileCacheDir() : null;
    if (!current) return off(reasonOf(result?.message || 'refusé par Node'));
    return { active: true, reason: null, dir, current, filesAtStart: countFiles(current) };
  } catch (err) {
    return off(reasonOf(err));
  }
}

/** Ligne de `startup.log` : `filesAtStart` à 0 = démarrage qui remplit le cache. */
function describeCompileCache(cache) {
  if (!cache?.active) return `cache de compilation: inactif (${cache?.reason || 'non chargé'})`;
  return `cache de compilation: actif, ${cache.filesAtStart} fichier(s) au départ (${cache.current})`;
}

/**
 * Nettoyage borné, limité au contenu de `cache.dir`. Ne fait rien si Node écrit ailleurs
 * (`NODE_COMPILE_CACHE` posé par l'hébergeur) ou si `dir` n'est pas un vrai dossier (lien
 * symbolique). Un lien trouvé dedans est retiré sans être suivi (`fs.rm`).
 * @returns {Promise<{ files: number, staleDirs: number, emptied: boolean }>}
 */
async function pruneCompileCache(cache, { maxFiles = MAX_FILES } = {}) {
  const out = { files: 0, staleDirs: 0, emptied: false };
  if (!cache?.active || path.dirname(cache.current) !== path.resolve(cache.dir)) return out;
  if (!(await fs.promises.lstat(cache.dir)).isDirectory()) return out;
  const keep = path.basename(cache.current);
  const stale = (await fs.promises.readdir(cache.dir)).filter((name) => name !== keep);
  for (const name of stale.slice(0, MAX_STALE_DIRS)) {
    await fs.promises.rm(path.join(cache.dir, name), { recursive: true, force: true });
    out.staleDirs += 1;
  }
  out.files = (await fs.promises.readdir(cache.current)).length;
  if (out.files > maxFiles) {
    await fs.promises.rm(cache.current, { recursive: true, force: true });
    out.emptied = true;
  }
  return out;
}

/**
 * Écrit le cache sur disque puis nettoie, une seule fois, hors du démarrage (minuterie `unref`).
 * Node l'écrit aussi à la sortie du processus : ceci couvre un arrêt brutal. Ne lève jamais.
 * @param {object} cache Résultat de `enableCompileCache`.
 * @param {{ api?: object, delayMs?: number, maxFiles?: number, onDone?: (line: string) => void }} [options]
 * @returns {boolean} `true` si l'écriture est programmée.
 */
function scheduleCompileCacheFlush(
  cache,
  { api = nodeModule, delayMs = FLUSH_DELAY_MS, maxFiles = MAX_FILES, onDone = () => {} } = {},
) {
  if (!cache?.active || cache.flushScheduled) return false;
  cache.flushScheduled = true;
  const run = async () => {
    try {
      const startedAt = performance.now();
      if (typeof api.flushCompileCache === 'function') api.flushCompileCache();
      const ms = Math.round(performance.now() - startedAt);
      const { files, staleDirs, emptied } = await pruneCompileCache(cache, { maxFiles });
      onDone(
        `cache de compilation: écrit en ${ms} ms, ${files} fichier(s)` +
          (emptied ? `, vidé (plus de ${maxFiles})` : '') +
          (staleDirs ? `, ${staleDirs} ancien(s) dossier(s) retiré(s)` : ''),
      );
    } catch (err) {
      try {
        onDone(`cache de compilation: écriture ou nettoyage en échec (${reasonOf(err)})`);
      } catch {
        // `startup.log` non inscriptible : rien à dire, l'application tourne.
      }
    }
  };
  setTimeout(run, delayMs).unref();
  return true;
}

module.exports = {
  MAX_FILES,
  enableCompileCache,
  describeCompileCache,
  pruneCompileCache,
  scheduleCompileCacheFlush,
};
