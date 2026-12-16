# Lot `mascottes-2` — Les vraies mascottes partout

Couloir `coherence` · vague 2 · attend : `coherence-1` · banc : fumée · migration : — · Opus, effort moyen.
Décision : `DEC-164`. Audit : `claude/Audit_coherence_interface_GL_2026-12-16.md`, C6.

## Constat

- Au choix d'équipe (`GLClassLinkEntry.jsx`, `GLMascotAvatar`), avant toute session, le catalogue des mascottes
  (`useGLMascotCatalog`) n'est pas chargé : l'écran montre les silhouettes de repli (`GLMascotFallbackSvg`), alors que
  la tablette montre les pions peints de la même équipe. « Mon sac » montre aussi une silhouette.

## Étapes

1. Une route publique en lecture (ou l'existante si elle l'est déjà ; vérifie) qui donne, pour les équipes d'un lien de
   classe ouvert, l'image d'idle de leur mascotte (pack publié seulement), en cache comme les autres images de pack
   (`reseau-1`). Aucune donnée d'élève, aucune bourse.
2. `GLClassLinkEntry` et l'attente l'utilisent ; la silhouette ne reste qu'en repli d'une image absente ou en erreur.
3. « Mon sac » : la mascotte de l'équipe en cours, peinte, au même endroit.
4. Tests (route publique sans fuite ; e2e choix d'équipe avec mascottes peintes) ; captures avant / après.

## Fichiers

Route G&L publique (`routes/gl/*`), `src/gl/components/tenir/GLClassLinkEntry.jsx`, `src/gl/components/GLMascotAvatar.jsx`,
`src/gl/components/GLSeuilView.jsx`, tests, `docs/API.md`, `changelog.d/`, ton rapport.
