import { IconBrain, IconSearch } from '../icons.jsx';

/**
 * Badge (présentation) indiquant la source d'un champ proposé par la pré-saisie — commun à
 * ForetMap et G&L (T23). Affiche « OpenAI » (icône cerveau) pour les sources OpenAI
 * (`openai`/`openai_gap`) ou « <source> » (icône loupe) sinon. Ne rend rien quand aucune source n'est
 * fournie. Composant pur, sans état : toute la logique de sélection reste gérée par le parent.
 *
 * @param {object} props
 * @param {{ source?: string }} [props.sourceMeta] métadonnées du champ (clé `source`)
 */
export function PrefillSourceBadge({ sourceMeta }) {
  const src = String(sourceMeta?.source || '')
    .trim()
    .toLowerCase();
  if (!src) return null;
  const isOpenAi = src === 'openai' || src === 'openai_gap';
  return (
    <span
      className={`species-prefill__badge${isOpenAi ? ' species-prefill__badge--ia' : ''}`}
      title={
        isOpenAi
          ? 'Champ proposé par OpenAI à partir du contexte multi-sources'
          : `Champ proposé par la source ${src}`
      }
    >
      {isOpenAi ? <IconBrain size={12} /> : <IconSearch size={12} />}
      {isOpenAi ? 'OpenAI' : src}
    </span>
  );
}
