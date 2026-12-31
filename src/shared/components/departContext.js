import { createContext } from 'react';

/**
 * Le composant qui efface en douceur une fenêtre de `DialogShell` (`DepartEnDouceur`), ou `null` :
 * elle se ferme alors d'un coup. Chaque application choisit. ForêtMap le donne à toutes ses
 * fenêtres (`AppProviders`) ; Gnomes & Licornes pose le sien fenêtre par fenêtre (`GLDepart`),
 * parce que rien ne doit rester au-dessus d'une question.
 */
export const DepartContext = createContext(null);
