/* Fichier généré par scripts/sync-visit-pack-server-lib.js — ne pas éditer. */
/* Source : src/utils/visitMascotDialogEvents.js — régénérer avec `npm run sync:visit-pack-lib`. */
/**
 * Clés stables des bulles de dialogue mascotte visite (pack v2 / réglages site) : schémas Zod et
 * lecture du JSON. Les constantes et le nettoyage vivent dans `visitMascotDialogEventsCore.js`
 * (sans Zod), réexporté ici tel quel : les importeurs de ce fichier ne changent pas.
 */
import { z } from 'zod';
import {
  DIALOG_LINE_MAX,
  DIALOG_LINES_MAX,
  isAcceptableDialogKey,
  sanitizeDialogProfile,
} from './visitMascotDialogEventsCore.js';

export * from './visitMascotDialogEventsCore.js';

const dialogLinesSchema = z.array(z.string().max(DIALOG_LINE_MAX)).max(DIALOG_LINES_MAX);

/**
 * Schéma data-driven : événements connus **ou** clés personnalisées (validées par
 * format), chaque valeur = lignes de bulle. Remplace l'ancienne énumération figée
 * (`.strict()`), pour des comportements personnalisés extensibles.
 */
export function buildDialogProfileSchema() {
  return z.record(z.string(), dialogLinesSchema).superRefine((obj, ctx) => {
    for (const key of Object.keys(obj || {})) {
      if (!isAcceptableDialogKey(key)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [key],
          message: `Clé de dialogue invalide « ${key} » (événement connu ou clé personnalisée a-z0-9_-).`,
        });
      }
    }
  });
}

export const dialogProfileSchema = buildDialogProfileSchema();

/**
 * @param {unknown} raw
 * @returns {{ ok: true, profile: Record<string, string[]> } | { ok: false, error: string }}
 */
export function parseDialogProfileJson(raw) {
  let candidate = raw;
  if (typeof candidate === 'string') {
    const trimmed = candidate.trim();
    if (!trimmed) return { ok: true, profile: {} };
    try {
      candidate = JSON.parse(trimmed);
    } catch (_) {
      return { ok: false, error: 'JSON invalide pour le profil de dialogue.' };
    }
  }
  if (candidate == null) return { ok: true, profile: {} };
  const parsed = dialogProfileSchema.safeParse(candidate);
  if (!parsed.success) {
    const msg =
      parsed.error.issues.map((i) => i.message).join(' ; ') || 'Profil de dialogue invalide.';
    return { ok: false, error: msg };
  }
  return { ok: true, profile: sanitizeDialogProfile(parsed.data) };
}

const catalogOverridesSchema = z.record(z.string().max(80), dialogProfileSchema);

/**
 * @param {unknown} raw
 * @returns {{ ok: true, overrides: Record<string, Record<string, string[]>> } | { ok: false, error: string }}
 */
export function parseCatalogDialogOverridesJson(raw) {
  let candidate = raw;
  if (typeof candidate === 'string') {
    const trimmed = candidate.trim();
    if (!trimmed) return { ok: true, overrides: {} };
    try {
      candidate = JSON.parse(trimmed);
    } catch (_) {
      return { ok: false, error: 'JSON invalide pour les surcharges catalogue.' };
    }
  }
  if (candidate == null) return { ok: true, overrides: {} };
  const parsed = catalogOverridesSchema.safeParse(candidate);
  if (!parsed.success) {
    const msg =
      parsed.error.issues.map((i) => i.message).join(' ; ') || 'Surcharges catalogue invalides.';
    return { ok: false, error: msg };
  }
  const overrides = {};
  for (const [catalogId, profile] of Object.entries(parsed.data)) {
    const id = String(catalogId || '').trim();
    if (!id) continue;
    const cleaned = sanitizeDialogProfile(profile);
    if (Object.keys(cleaned).length > 0) overrides[id] = cleaned;
  }
  return { ok: true, overrides };
}
