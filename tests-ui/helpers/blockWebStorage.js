/**
 * Simule un navigateur qui refuse le stockage du site : lire `window.localStorage` ou
 * `window.sessionStorage` lève une `SecurityError` (l'accès lui-même, pas `getItem`).
 * @returns {() => void} rétablit le stockage d'origine
 */
export function blockWebStorage() {
  const names = ['localStorage', 'sessionStorage'];
  const originals = names.map((name) => Object.getOwnPropertyDescriptor(window, name));
  for (const name of names) {
    Object.defineProperty(window, name, {
      configurable: true,
      get() {
        throw new DOMException(`Accès à ${name} refusé`, 'SecurityError');
      },
    });
  }
  return () => {
    names.forEach((name, i) => {
      if (originals[i]) Object.defineProperty(window, name, originals[i]);
      else delete window[name];
    });
  };
}
