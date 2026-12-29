import { useEffect, useState } from 'react';
import { apiGL } from '../../services/apiGL.js';

const enQuestions = (n) => `${n} question${n > 1 ? 's' : ''}`;

/** Ce que le compte recouvre : dit au prof, pour que la liste ne promette pas plus. */
function precision({ questions, sans_notion: sansNotion }) {
  const phrases = [
    `${enQuestions(questions)} de science ${questions > 1 ? 'posées' : 'posée'} dans la partie, toutes équipes ensemble.`,
    'Une question peut compter pour plusieurs notions.',
  ];
  if (sansNotion > 0) {
    phrases.push(`${enQuestions(sansNotion)} sans notion du programme.`);
  }
  phrases.push('Les questions du récit et de lecture ne comptent pas.');
  return phrases.join(' ');
}

/**
 * Bilan du prof : notions du programme des questions posées, pour la partie entière. Ni élève, ni
 * équipe, ni réussite ; l'ordre est celui du programme, pas un classement. Lu à l'ouverture.
 */
export function GLNotionsTravaillees({ gameId, ouvert = false }) {
  const [deplie, setDeplie] = useState(ouvert);
  const [bilan, setBilan] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!deplie || !gameId) return undefined;
    let annule = false;
    setError('');
    apiGL(`/api/gl/games/${gameId}/notions-travaillees`)
      .then((data) => {
        if (!annule) setBilan(data);
      })
      .catch((err) => {
        if (!annule) setError(err.message || 'Chargement impossible');
      });
    return () => {
      annule = true;
    };
  }, [deplie, gameId]);

  const notions = Array.isArray(bilan?.notions) ? bilan.notions : [];
  return (
    <details
      className="gl-gameplay-block gl-notions-travaillees"
      open={deplie}
      onToggle={(e) => setDeplie(e.currentTarget.open)}
    >
      <summary>Ce que la partie a fait travailler</summary>
      {error ? <p className="gl-error">{error}</p> : null}
      {notions.length > 0 ? (
        <ul>
          {notions.map((n) => (
            <li key={n.id}>
              {n.notion} <span className="gl-hint">({n.niveau_label})</span> :{' '}
              <strong>{enQuestions(n.questions)}</strong>
            </li>
          ))}
        </ul>
      ) : null}
      {bilan ? (
        <p className="gl-hint">
          {bilan.questions > 0
            ? precision(bilan)
            : 'Aucune question de science posée dans cette partie.'}
        </p>
      ) : null}
    </details>
  );
}
