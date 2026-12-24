'use strict';

/** Recherche de glossaire : noyau partagé avec le navigateur (miroir généré). */
const { glossaryTermMatchesQuery, variantLabels } = require('./shared/glossarySearchCore');

module.exports = {
  glossaryTermMatchesQuery,
  variantLabels,
};
