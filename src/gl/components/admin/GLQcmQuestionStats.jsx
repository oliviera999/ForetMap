import { useEffect, useState } from 'react';
import { apiGL } from '../../services/apiGL.js';
import { AdminSection } from '../../../shared/components/AdminSection.jsx';
import { GLButton } from '../ui/GLButton.jsx';

const SIGNAUX = [
  ['reussite_faible', 'Rarement réussie'],
  ['attracteur', 'Un choix attire plus que la bonne réponse'],
  ['discrimination_negative', 'Les élèves les plus à l’aise la ratent plus que les autres'],
];

function pourcent(value) {
  return `${Number(value).toLocaleString('fr-FR', { maximumFractionDigits: 0 })} %`;
}

function remarqueDuChoix(stat, choix) {
  if (choix.correcte) return ' — bonne réponse';
  if (stat.attracteurs?.includes(choix.lettre)) return ' — attire plus que la bonne réponse';
  if (stat.distracteurs_morts?.includes(choix.lettre)) return ' — presque jamais choisi';
  return '';
}

function LigneQuestion({ stat, minimum }) {
  return (
    <tr className={stat.suspect ? 'is-active-row' : undefined}>
      <td>
        <strong>{stat.question_code}</strong>
        <p>{stat.question}</p>
        {stat.suspect ? (
          <p>
            <strong>À relire :</strong>{' '}
            {SIGNAUX.filter(([cle]) => stat.signaux?.[cle])
              .map(([, libelle]) => libelle)
              .join(' ; ')}
          </p>
        ) : null}
      </td>
      <td>{stat.attempts}</td>
      {stat.assez_de_reponses ? (
        <>
          <td>{pourcent(stat.success_rate * 100)}</td>
          <td>
            {stat.repartition?.length ? (
              <>
                <ul className="gl-qcm-stats__choix">
                  {stat.repartition.map((choix) => (
                    <li key={choix.lettre}>
                      {choix.lettre}. {choix.texte} : {pourcent(choix.pourcentage)} (
                      {choix.effectif}){remarqueDuChoix(stat, choix)}
                    </li>
                  ))}
                </ul>
                {stat.choix_connus < stat.attempts ? (
                  <p className="gl-hint">
                    Sur {stat.choix_connus} réponses à la version actuelle dont le choix est connu.
                  </p>
                ) : null}
              </>
            ) : (
              <span className="gl-hint">Choix connu pour trop peu de réponses.</span>
            )}
          </td>
        </>
      ) : (
        <td colSpan={2} className="gl-hint">
          Trop peu de réponses pour juger (il en faut {minimum}).
        </td>
      )}
    </tr>
  );
}

/**
 * Statistiques par question (T7) : quelles questions relire. Écran du prof, chiffres par
 * question seulement — jamais par élève ni par équipe.
 */
export function GLQcmQuestionStats({ adminBasePath, sectionId }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let actif = true;
    apiGL(`${adminBasePath}/question-stats`)
      .then((payload) => {
        if (!actif) return;
        setData(payload || {});
        setError('');
      })
      .catch((err) => {
        if (actif) setError(err?.message || 'Statistiques indisponibles.');
      });
    return () => {
      actif = false;
    };
  }, [adminBasePath, tick]);

  const stats = Array.isArray(data?.stats) ? data.stats : [];
  const minimum = data?.min_attempts_for_flag ?? 5;
  const total = data?.questions_repondues ?? stats.length;
  const aRelire = data?.questions_a_relire ?? 0;

  let bilan = null;
  if (data && !stats.length) {
    bilan = 'Aucune réponse enregistrée pour l’instant.';
  } else if (data && !stats.some((s) => s.assez_de_reponses)) {
    bilan = `Trop tôt pour juger : aucune question n’a encore reçu ${minimum} réponses.`;
  } else if (data) {
    bilan =
      aRelire > 0
        ? `Questions à relire : ${aRelire}. Elles sont en tête.`
        : 'Aucune question à relire pour l’instant.';
  }

  return (
    <AdminSection id={sectionId} title={<h3>Réponses par question</h3>}>
      <p className="gl-hint">
        Une question que presque tout le monde rate est souvent mal formulée. Les réponses comptées
        sont celles données depuis un compte d’élève, ou par le prof pour une équipe. Celles des
        tablettes d’équipe et les questions de zone et de lecture ne sont pas enregistrées ici.
      </p>
      {error ? <p className="gl-error">{error}</p> : null}
      {bilan ? <p>{bilan}</p> : null}
      <GLButton type="button" variant="secondary" onClick={() => setTick((t) => t + 1)}>
        Actualiser
      </GLButton>
      {stats.length ? (
        <div className="fm-table-wrap gl-admin-table-wrap">
          <table className="fm-table fm-table--wrap gl-admin-table">
            <thead>
              <tr>
                <th scope="col">Question</th>
                <th scope="col">Réponses</th>
                <th scope="col">Réussite</th>
                <th scope="col">Choix des élèves</th>
              </tr>
            </thead>
            <tbody>
              {stats.map((stat) => (
                <LigneQuestion key={stat.question_code} stat={stat} minimum={minimum} />
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {total > stats.length ? (
        <p className="gl-hint">
          Les {stats.length} premières questions sur {total}.
        </p>
      ) : null}
    </AdminSection>
  );
}
