// @vitest-environment node
//
// Sources uniques de l'identité et du retour de connexion (audit du 20/12/2026, E9) : une copie
// locale finit par diverger — c'est ainsi que les accents du retour Google ont été abîmés
// dans certains produits et pas dans d'autres (B7).

import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';

import { describe, expect, it } from 'vitest';

const SRC = resolve(process.cwd(), 'src');

const SOURCES = readdirSync(SRC, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile() && /\.jsx?$/.test(entry.name))
  .map((entry) => {
    const path = join(entry.parentPath, entry.name);
    return { file: relative(SRC, path).split(sep).join('/'), code: readFileSync(path, 'utf8') };
  });

const filesMatching = (pattern) =>
  SOURCES.filter(({ code }) => pattern.test(code))
    .map(({ file }) => file)
    .sort();

describe('une seule copie dans src/', () => {
  it('décodage base64url', () => {
    expect(filesMatching(/\.replace\(\/-\/g, '\+'\)/)).toEqual([
      'shared/platform/base64UrlJson.js',
    ]);
  });

  it('lecture du retour OAuth dans le fragment', () => {
    expect(filesMatching(/\.get\('oauth_error'\)/)).toEqual([
      'gl/utils/glAppShellHelpers.js', // G&L : bascule prévue en vague B du même chantier
      'shared/platform/oauthHash.js',
    ]);
  });

  it('clé de compte de la session stockée (repli « token:… » écarté)', () => {
    const readsSession = new Set(
      filesMatching(/import \{[^}]*\bgetStoredSessionAccountKey\b[^}]*\} from/),
    );
    expect(
      filesMatching(/startsWith\('token:'\)/).filter((file) => readsSession.has(file)),
    ).toEqual(['utils/sessionAccountIdentity.js']);
  });
});
