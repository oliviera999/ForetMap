/**
 * Ce qu'une question garde d'une réponse envoyée : l'énoncé et le texte du choix, pour le relire
 * au-dessus du retour une fois la question fermée. `null` sans énoncé.
 *
 * @param {{ question?: string, choices?: Array<{ id: string, text: string }> }|null} question
 * @param {string|null} choiceId
 * @returns {{ enonce: string, choix: string }|null}
 */
export function reponseDonnee(question, choiceId) {
  const enonce = String(question?.question || '').trim();
  if (!enonce) return null;
  const choix = (question.choices || []).find((c) => c.id === choiceId);
  return { enonce, choix: String(choix?.text || '').trim() };
}
