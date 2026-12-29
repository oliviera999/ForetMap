# Qui mange qui au jardin ? — avis de licence

Textes et dessins **originaux de l'établissement**, tous droits réservés. Aucune photo, aucun
dessin et aucun texte de tiers : les images sont écrites par
`scripts/fresques/generer_cartes_jardin.js` à partir de `deck.json` et de
`scripts/fresques/dessins_jardin.js`.

## Sources des flèches

Chaque flèche de `correction.json` porte sa référence (`source`) et le numéro de la relation dans la
base (`interactionId`, table `species_interactions`, niveau de preuve « bibliographie »). Une flèche
sans référence n'entre pas dans la correction : elle peut rester un lien « à discuter » (`hints.json`).

## Modifier le jeu

Corriger un texte : modifier `deck.json`, relancer le script, vérifier les images. Ajouter ou retirer
une carte ou une flèche change le jeu en cours des élèves : créer un nouveau dossier (`…-v2`).
