# Lot `icones-1` — Des icônes peintes à la place des émojis

Couloir `coherence` · vague 2 · attend : `mascottes-2` · banc : fumée · migration : — · Opus, effort moyen.
Décision : `DEC-164`. Audit : `claude/Audit_coherence_interface_GL_2026-12-16.md`, C7.

## Constat

- Côté élève, des émojis (❓ 👑 ✨ 🎲 📜 🦋 ⚠ ✓, et ceux des sorts : champ d'émoji de `data/gl/tenir/sorts.json`)
  côtoient les pictos peints (gemme `GL_icone_gemme`, plumes, symboles du chemin, icônes des onglets). La règle
  existe déjà pour la gemme (décision 38 : l'image peinte, l'émoji seulement en repli).

## Étapes

1. **Un composant** `GLPicto` (ou l'extension de `GLIconePeinte`) : `cle` de médiathèque + `repli` (l'émoji actuel) ;
   l'image si la clé se résout, sinon le repli ; `alt` vide quand un texte suit, sinon le nom.
2. **Les sorts** : clé `GL_icone_sort_<id du sort>` ; partout où un sort affiche son émoji côté élève (grimoire de la
   tablette, « Mon sac », Marché, récapitulatif), `GLPicto` avec l'émoji en repli. Le catalogue garde son émoji.
3. **Les autres émojis côté élève** : inventaire (grep dans `src/gl/components/**` hors administration et console) ;
   pour chacun, une clé `GL_icone_<nom>` et le repli. ✓ et ⚠ dans un retour de vérification : garde-les en texte si
   aucun picto n'existe, mais à la couleur du thème.
4. **La liste des images à faire** : `data/gl/medias-table/ICONES_A_FAIRE.md` (clé, sujet en une ligne, taille
   d'affichage), pour la production des images par Claude et Oliv avec Gemini (une conversation, la gemme peinte comme
   référence, fond blanc puis détourage). **Ce lot ne produit aucune image** : tout fonctionne avec les replis.
5. Tests (repli quand la clé manque ; image quand elle existe) ; captures.

## Fichiers

`src/gl/components/**` (côté élève), un composant nouveau, `data/gl/medias-table/ICONES_A_FAIRE.md`, tests,
`changelog.d/`, ton rapport.
