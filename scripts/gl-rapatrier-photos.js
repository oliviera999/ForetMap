#!/usr/bin/env node
'use strict';

/**
 * Copie locale des photos des espèces G&L : `gl_species.photo_url` (Wikimedia) → WebP de 500 px
 * dans `uploads/gl_species/<species_code>.webp`, adresse écrite dans `gl_species.photo_locale`
 * (migration 422). `photo_url`, le crédit et la licence ne changent pas.
 *
 * Pourquoi : passées par le relais, les vignettes d'un biome dépassent les quotas du relais et
 * ceux de Wikimedia. Une copie faite une fois, lentement, suffit.
 *
 * - **À blanc par défaut** : liste ce qui serait fait, ne télécharge rien, n'écrit rien.
 * - `--apply` : une image toutes les 3 s (`--delai=<ms>`, jamais moins de 3 000), `Retry-After`
 *   respecté. Trois refus 429/503 de suite sur la même image : arrêt propre, à relancer.
 * - **Reprise** : une espèce dont la copie existe et correspond à la source actuelle est passée.
 * - L'agent utilisateur porte une adresse de contact, exigée par Wikimedia
 *   (https://w.wiki/4wJS ; sans elle, réponse 429) : `--contact=<adresse ou page>` ou
 *   `FORETMAP_MEDIA_CONTACT` dans `.env`. `--apply` refuse de partir sans.
 * - Jamais lancé au démarrage du serveur. N'en choisit aucune : les espèces sans photo sont listées.
 *
 * Usage :
 *   node scripts/gl-rapatrier-photos.js                              # à blanc
 *   node scripts/gl-rapatrier-photos.js --apply --contact=…          # écrit
 *   node scripts/gl-rapatrier-photos.js --apply --limite=10          # dix copies au plus
 *   node scripts/gl-rapatrier-photos.js --apply --sauf=SP0012,SP0040 # passe des images qui bloquent
 */

const path = require('node:path');
const fs = require('node:fs');
const { UPLOADS_DIR } = require('../lib/uploads');
const {
  LARGEUR_PHOTO,
  adressesARapatrier,
  cheminRelatifPhoto,
  photoLocaleAJour,
  valeurPhotoLocale,
} = require('../lib/glSpeciesPhoto');

const DELAI_MIN_MS = 3000;
const ATTENTE_PAR_DEFAUT_MS = 60_000;
/** Au-delà, mieux vaut arrêter et relancer plus tard que garder un terminal ouvert. */
const ATTENTE_MAX_MS = 15 * 60_000;
const ESSAIS_MAX = 3;
const DELAI_REQUETE_MS = 30_000;
const TAILLE_MAX = 40 * 1024 * 1024;

const attendre = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function lireOptions(argv, env = process.env) {
  const valeur = (nom) => {
    const trouve = argv.find((a) => a.startsWith(`--${nom}=`));
    return trouve ? trouve.slice(nom.length + 3).trim() : '';
  };
  const delai = parseInt(valeur('delai'), 10);
  const limite = parseInt(valeur('limite'), 10);
  return {
    apply: argv.includes('--apply'),
    delaiMs: Number.isFinite(delai) ? Math.max(DELAI_MIN_MS, delai) : DELAI_MIN_MS,
    limite: Number.isFinite(limite) && limite > 0 ? limite : Infinity,
    sauf: valeur('sauf')
      .split(',')
      .map((code) => code.trim())
      .filter(Boolean),
    contact: valeur('contact') || String(env.FORETMAP_MEDIA_CONTACT || '').trim(),
  };
}

/** `Retry-After` en secondes ou en date HTTP → millisecondes ; une minute sinon. */
function lireRetryAfter(valeur, maintenant = Date.now()) {
  const texte = String(valeur || '').trim();
  if (/^\d+$/.test(texte)) return Number(texte) * 1000;
  const date = Date.parse(texte);
  return Number.isFinite(date) ? Math.max(0, date - maintenant) : ATTENTE_PAR_DEFAUT_MS;
}

/** Arrêt demandé par la source : la suite attendra une autre relance. */
class SourceSature extends Error {}

/** Télécharge la première adresse qui répond une image. `null` + code si aucune. */
async function telecharger(photoUrl, { chercher, dormir, agent, delaiMs }) {
  let dernier = 'adresse illisible';
  const adresses = adressesARapatrier(photoUrl);
  for (const [rang, adresse] of adresses.entries()) {
    if (rang > 0) await dormir(delaiMs);
    for (let essai = 1; ; essai += 1) {
      let reponse;
      let corps = null;
      try {
        reponse = await chercher(adresse, {
          headers: { 'User-Agent': agent, Accept: 'image/*' },
          signal: AbortSignal.timeout(DELAI_REQUETE_MS),
        });
        if (reponse.ok) corps = Buffer.from(await reponse.arrayBuffer());
      } catch (err) {
        dernier = `source injoignable (${err?.cause?.code || err?.name || 'erreur'})`;
        break;
      }
      if (reponse.status === 429 || reponse.status === 503) {
        dernier = `code ${reponse.status}`;
        const pause = lireRetryAfter(reponse.headers.get('retry-after'));
        if (essai >= ESSAIS_MAX || pause > ATTENTE_MAX_MS) {
          throw new SourceSature(
            `la source répond ${reponse.status} (attente demandée : ${Math.round(pause / 1000)} s)`,
          );
        }
        await dormir(Math.max(pause, delaiMs));
        continue;
      }
      if (!reponse.ok) {
        dernier = `code ${reponse.status}`;
        break;
      }
      if (!/^image\//i.test(String(reponse.headers.get('content-type') || ''))) {
        dernier = 'réponse qui n’est pas une image';
        break;
      }
      if (corps.length > TAILLE_MAX) {
        dernier = 'image trop lourde';
        break;
      }
      return { image: corps };
    }
  }
  return { image: null, raison: dernier };
}

async function enWebp(image) {
  const sharp = require('sharp');
  return sharp(image, { failOn: 'error' })
    .rotate()
    .resize({ width: LARGEUR_PHOTO, withoutEnlargement: true })
    .webp({ quality: 80 })
    .toBuffer();
}

function ecrire(absolu, octets) {
  fs.mkdirSync(path.dirname(absolu), { recursive: true });
  const provisoire = `${absolu}.${process.pid}.tmp`;
  fs.writeFileSync(provisoire, octets);
  fs.renameSync(provisoire, absolu);
}

/**
 * @param {{ queryAll: Function, execute: Function }} db
 * @param {{ apply?: boolean, delaiMs?: number, limite?: number, sauf?: string[], contact?: string }} options
 * @param {{ chercher?: typeof fetch, dormir?: Function, dossier?: string, dire?: Function }} [outils]
 */
async function rapatrier(db, options, outils = {}) {
  const { apply = false, delaiMs = DELAI_MIN_MS, limite = Infinity, contact = '' } = options;
  const sauf = new Set(options.sauf || []);
  const { chercher = fetch, dormir = attendre, dossier = UPLOADS_DIR, dire = () => {} } = outils;
  if (apply && !contact) {
    throw new Error(
      'Adresse de contact absente : --contact=<adresse ou page> ou FORETMAP_MEDIA_CONTACT dans .env (Wikimedia répond 429 sans elle).',
    );
  }
  const agent = `ForetMap/1.0 (copie des photos d'espèces ; ${contact})`.replace(
    /[^\x20-\x7e]/g,
    '',
  );
  const especes = await db.queryAll(
    `SELECT species_code, nom_commun, photo_url, photo_locale
       FROM gl_species WHERE statut = 'actif' ORDER BY species_code ASC`,
  );
  const bilan = {
    apply,
    especes: especes.length,
    dejaLa: 0,
    aFaire: 0,
    faites: 0,
    echecs: [],
    sansPhoto: [],
    codeRefuse: [],
    arret: null,
  };
  const aFaire = [];
  for (const e of especes) {
    const relatif = cheminRelatifPhoto(e.species_code);
    if (!String(e.photo_url || '').trim()) {
      bilan.sansPhoto.push({ code: e.species_code, nom: e.nom_commun });
    } else if (!relatif) {
      bilan.codeRefuse.push(e.species_code);
    } else if (photoLocaleAJour(e) && fs.existsSync(path.join(dossier, relatif))) {
      bilan.dejaLa += 1;
    } else if (!sauf.has(e.species_code)) {
      aFaire.push({ ...e, relatif });
    }
  }
  bilan.aFaire = aFaire.length;
  if (!apply) return bilan;

  /** Deux espèces peuvent montrer la même photo : une seule demande à la source. */
  const dejaPrises = new Map();
  let premiere = true;
  for (const e of aFaire) {
    // Seules les copies réussies comptent : des échecs en tête ne bloquent pas la suite.
    if (bilan.faites >= limite) break;
    try {
      let webp = dejaPrises.get(e.photo_url);
      if (!webp) {
        if (!premiere) await dormir(delaiMs);
        premiere = false;
        const { image, raison } = await telecharger(e.photo_url, {
          chercher,
          dormir,
          agent,
          delaiMs,
        });
        if (!image) {
          bilan.echecs.push({ code: e.species_code, raison });
          dire(`${e.species_code} : ${raison}`);
          continue;
        }
        webp = await enWebp(image);
        dejaPrises.set(e.photo_url, webp);
      }
      ecrire(path.join(dossier, e.relatif), webp);
      // La source a pu changer pendant la copie : la ligne ne s'écrit que sur la même.
      const ecriture = await db.execute(
        'UPDATE gl_species SET photo_locale = ? WHERE species_code = ? AND photo_url = ?',
        [valeurPhotoLocale(e.species_code, e.photo_url), e.species_code, e.photo_url],
      );
      if (ecriture?.affectedRows === 0) {
        bilan.echecs.push({ code: e.species_code, raison: 'la photo a changé pendant la copie' });
        continue;
      }
      bilan.faites += 1;
      dire(`${e.species_code} : copiée (${Math.round(webp.length / 1024)} Ko)`);
    } catch (err) {
      if (err instanceof SourceSature) {
        bilan.arret = `${e.species_code} : ${err.message}`;
        break;
      }
      bilan.echecs.push({ code: e.species_code, raison: err?.message || 'erreur' });
      dire(`${e.species_code} : ${err?.message}`);
    }
  }
  return bilan;
}

function phrasesDuBilan(bilan, { delaiMs = DELAI_MIN_MS } = {}) {
  const lignes = [
    `${bilan.especes} espèces actives · ${bilan.dejaLa} déjà copiées · ${bilan.aFaire} à copier · ${bilan.sansPhoto.length} sans photo`,
  ];
  if (bilan.apply) {
    lignes.push(`Copiées cette fois : ${bilan.faites} · en échec : ${bilan.echecs.length}`);
    for (const e of bilan.echecs) lignes.push(`  - ${e.code} : ${e.raison}`);
    if (bilan.arret)
      lignes.push(
        `Arrêt : ${bilan.arret}. Relancez plus tard : la copie reprend là (ou passez cette image avec --sauf=<code>).`,
      );
  } else {
    lignes.push(
      `À blanc : rien n'est téléchargé ni écrit. Durée avec --apply : ${Math.ceil((bilan.aFaire * delaiMs) / 60_000)} min au moins.`,
    );
  }
  if (bilan.codeRefuse.length) lignes.push(`Codes refusés : ${bilan.codeRefuse.join(', ')}`);
  if (bilan.sansPhoto.length) {
    lignes.push('Sans photo (à choisir par le prof) :');
    for (const e of bilan.sansPhoto) lignes.push(`  - ${e.code} : ${e.nom}`);
  }
  return lignes;
}

async function main() {
  require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
  const options = lireOptions(process.argv.slice(2));
  const db = require('../database');
  try {
    const bilan = await rapatrier(db, options, { dire: (ligne) => console.log(ligne) });
    console.log(phrasesDuBilan(bilan, options).join('\n'));
    if (bilan.arret || bilan.echecs.length) process.exitCode = 2;
  } finally {
    if (typeof db.endPool === 'function') await db.endPool().catch(() => {});
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err?.message || String(err));
    process.exitCode = 1;
  });
}

module.exports = { lireOptions, lireRetryAfter, phrasesDuBilan, rapatrier };
