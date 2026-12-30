'use strict';

/**
 * Libellés lisibles des évènements « Tenir à deux » (journal de partie, projection, console).
 * Garde-fous : le Souffle n'est jamais personnifié (un voile, des pages qui pâlissent), l'oiseau
 * n'est jamais nommé, l'erreur ne punit jamais. Les évènements privés (`private: true`) arrivent
 * ici déjà expurgés (`publicKeys`) : les corps ne lisent que les clés publiques.
 */

/** Les mots affichés à l'écran (`PHASE_ELEVE`, src/gl/constants/tenirPhases.js) : même liste. */
const PHASE_LABELS = {
  ouverture: 'Le tour s’ouvre',
  jeu: 'À vous de jouer',
  souffle: 'Le voile avance',
  clos: 'Tour terminé',
};

/** « : « texte » » en fin de phrase ; le point final seulement si le texte n'en porte pas. */
function citationFinale(texte) {
  if (!texte) return '.';
  return ` : « ${texte} »${/[.!?…]$/.test(texte) ? '' : '.'}`;
}

const { numeroCase } = require('./shared/glCaseNumeroCore');

/** Libellés des types d'effet de sort (`spell_effect.type`, cf. lib/glSpellEffects.js). */
const { libelleHonneur } = require('./glHonneursLibelles');

/**
 * Ce qu'une marche de l'escalier du chapitre 1 ouvre (ensemble unifié, M8) — dit à la classe,
 * dans l'ordre de la marche. Les sorts d'une marche sans module « sorts » se disent à part.
 */
const ESCALIER_LABELS = {
  tenir: 'tenir une page',
  erreur_du_jour: 'l’erreur du jour d’Olu',
  voile: 'le voile',
  page_temoin: 'la page témoin',
  sorts: 'trois sorts',
  lumiere: 'la jauge de Lumière',
  marche: 'le Marché',
};

const SPELL_EFFECT_LABELS = {
  move_delta: 'le pion se déplace',
  reroll: 'le jet est annulé, l’équipe rejette les dés',
  mascotte_danse: 'une mascotte danse',
  heritage: 'un héritage est légué pour le monde suivant',
  reveler_zone: 'une page se révèle',
  apercu_cases: 'les six cases suivantes s’affichent',
  move_delta_cible: 'une autre équipe avance de trois cases',
  fouilles_bonus: 'chaque équipe gagne une fouille ce tour',
  ignorer_prochaine_case_souffle: 'la prochaine case Souffle n’aura pas d’effet',
  abri: 'une équipe est à l’abri ce tour',
  rejoindre_case_lanceur: 'l’équipe la plus en retard rejoint le lanceur',
  cordee: 'au prochain tour, les deux équipes avanceront du meilleur de leurs jets',
  lumiere: 'la Lumière est demandée',
  reparer_zone: 'une page pâlie peut être réparée',
  lettre: 'une page est à écrire, en marge du carnet',
  mentorat: 'deux minutes devant la classe sont prévues',
};

/** Tonalités de case (`marker_effect.tonalite`). */
const TONALITE_LABELS = {
  trame: 'une case Trame',
  souffle: 'une case Souffle',
  positif: 'une case favorable',
  negatif: 'une case difficile',
  neutre: 'une case',
};

function caseSuffix(payload) {
  const idx = num(payload.index ?? payload.pathIndex ?? payload.rang);
  const numero = numeroCase(idx);
  return numero != null ? ` jusqu’à la case ${numero}` : '';
}

/** Gemmes d'un don (M1 : un ancien don en cœurs se dit en gemmes). */
function donGemmes(payload) {
  return num(payload.gemmes) + num(payload.coeurs);
}

/** Deltas d'une case ou d'un geste, sans jamais nommer un élève. */
function deltaText(payload) {
  const parts = [];
  // Une seule monnaie (M1) : le journal ne nomme que des gemmes. Un évènement d'avant la
  // conversion portait des cœurs — ils sont devenus des gemmes, et se disent ainsi.
  const p = num(payload.powerDelta) + num(payload.healthDelta);
  const m = num(payload.moveDelta);
  if (p) parts.push(`${p > 0 ? '+' : ''}${p} ${plural(Math.abs(p), 'gemme', 'gemmes')}`);
  if (m) parts.push(`${m > 0 ? '+' : ''}${m} ${plural(Math.abs(m), 'case', 'cases')}`);
  if (payload.passTurn === true) parts.push('tour passé');
  if (payload.unDe === true) parts.push('un seul dé au prochain tour');
  return parts.join(', ');
}

function str(value) {
  if (value == null) return '';
  const s = String(value).trim();
  return s;
}

function num(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function plural(n, singulier, pluriel) {
  return n > 1 ? pluriel : singulier;
}

/** Le titre de la page ; sans lui « une page », jamais son code ni celui de sa zone (règles § 0). */
function pageLabel(payload) {
  const titre = str(payload.titre);
  return titre ? `« ${titre} »` : 'une page';
}

/**
 * États d'une partie en mots du voyage (règles § 1), pour le journal du jeu classique et celui de
 * « Tenir à deux ».
 */
const ETATS_DU_VOYAGE = Object.freeze({
  draft: 'Le voyage se prépare.',
  live: 'Le voyage est en cours.',
  paused: 'Le voyage est en pause.',
  ended: 'Le voyage est terminé.',
});

function etatDuVoyage(status) {
  return ETATS_DU_VOYAGE[String(status || '').toLowerCase()] || 'Le voyage a changé d’état.';
}

function teamName(teamId, resolveTeamLabel) {
  const label = resolveTeamLabel ? resolveTeamLabel(teamId) : null;
  return label ? `« ${label} »` : 'une équipe';
}

/**
 * Groupe nominal placé en cours de phrase : seule sa première lettre passe en minuscule
 * (« L’équipe « Équipe Gnomes 755 » » → « l’équipe « Équipe Gnomes 755 » »). Le nom de
 * l'équipe garde sa casse (recette du 15/12, `DEC-128`).
 * @param {string} groupe
 */
function enCoursDePhrase(groupe) {
  const texte = String(groupe || '');
  return texte ? texte.charAt(0).toLowerCase() + texte.slice(1) : texte;
}

/**
 * @param {string} eventType
 * @param {object} payload
 * @param {{ teamLabel?: string|null, forPlayer?: boolean, resolveTeamLabel?: (id:number)=>string|null }} ctx
 * @returns {{ title: string, body: string }|null} null si l'évènement n'est pas un évènement tenir.
 */
function presentTenirJournalEvent(eventType, payload = {}, ctx = {}) {
  const p = payload && typeof payload === 'object' ? payload : {};
  const equipe = ctx.teamLabel ? `L’équipe « ${ctx.teamLabel} »` : 'Une équipe';
  const resolveTeamLabel = ctx.resolveTeamLabel;
  const tour = num(p.roundNumber);
  const tourSuffix = tour ? ` (tour ${tour})` : '';

  switch (eventType) {
    case 'tour_ouvert':
      return {
        title: 'Tour ouvert',
        body: `Le tour ${tour || ''} commence : les équipes se préparent.`.replace('  ', ' '),
      };
    case 'tour_phase': {
      const phase = PHASE_LABELS[str(p.phase)] || str(p.phase) || 'suivante';
      const passeur = p.passeur && typeof p.passeur === 'object' ? str(p.passeur.titre) : '';
      const extra =
        passeur && str(p.phase) !== 'souffle' ? ` Page du passeur : « ${passeur} ».` : '';
      return { title: 'Phase du tour', body: `Le tour passe à « ${phase} ».${extra}` };
    }
    case 'round_start':
      return { title: 'Nouveau tour', body: `Le tour ${tour || ''} s’ouvre.`.replace('  ', ' ') };
    case 'tour_clos':
      return { title: 'Tour clos', body: `Le tour ${tour || ''} est clos.`.replace('  ', ' ') };
    case 'vent_caravane': {
      const cases = num(p.cases) || 0;
      return {
        title: 'Vent de la caravane',
        body: `${equipe} est portée par le vent : ${cases} ${plural(cases, 'case', 'cases')} en avant${tourSuffix}.`,
      };
    }
    case 'cartes_vers_cases': {
      const cartes = num(p.cartes) || 0;
      const cases = num(p.cases) || 0;
      return {
        title: 'Cartes vers cases',
        body: `${equipe} convertit ${cartes} ${plural(cartes, 'carte', 'cartes')} en ${cases} ${plural(cases, 'case', 'cases')}.`,
      };
    }
    case 'dice_roll': {
      const total = num(p.total) ?? num(p.cases);
      const faces = Array.isArray(p.faces) ? p.faces : Array.isArray(p.values) ? p.values : null;
      const facesText = faces && faces.length ? ` (${faces.join(' + ')})` : '';
      const beneficiaire = num(p.beneficiaryTeamId);
      const motif = str(p.motif);
      const cible =
        beneficiaire && resolveTeamLabel && resolveTeamLabel(beneficiaire) !== ctx.teamLabel
          ? ` Le jet profite à l’équipe ${teamName(beneficiaire, resolveTeamLabel)}.`
          : '';
      return {
        title: 'Jet de dés',
        body: `${equipe} avance de ${total ?? '?'} ${plural(total || 0, 'case', 'cases')}${facesText}.${cible}${motif ? ` Motif : ${motif}.` : ''}`,
      };
    }
    case 'avance_libre': {
      const cases = num(p.cases) || 0;
      const motif = str(p.motif);
      return {
        title: p.caravane ? 'La caravane repart' : 'Avance libre',
        body: `${equipe} avance de ${cases} ${plural(cases, 'case', 'cases')}${motif ? ` — ${motif}` : ''}.`,
      };
    }
    case 'des_saisie_attente': {
      const faces = Array.isArray(p.faces) ? p.faces.join(' + ') : '';
      return {
        title: 'Dés à valider',
        body: `${equipe} annonce ses dés${faces ? ` (${faces})` : ''} : en attente de validation.`,
      };
    }
    case 'des_saisie_refusee':
      return { title: 'Dés à relancer', body: `${equipe} relance ses dés : pas encore validés.` };
    case 'peripetie': {
      const titre = str(p.titre) || str(p.nom);
      return {
        title: 'Péripétie',
        body: `${equipe} vit une péripétie${titre ? ` : « ${titre} »` : ''}.`,
      };
    }
    case 'peripetie_passee':
      return { title: 'Péripétie passée', body: 'La péripétie est passée, le tour continue.' };
    case 'arrivee_camp':
      return {
        title: p.premiere ? 'Première arrivée au camp' : 'Arrivée au camp',
        body: p.premiere
          ? `${equipe} arrive la première au camp : ses prochains jets profitent à l’équipe la plus en retard.`
          : `${equipe} rejoint le camp.`,
      };
    case 'arrivee_suspendue': {
      const label = str(p.markerLabel);
      const numero = numeroCase(num(p.index));
      return {
        title: 'Jet en attente',
        body: `${equipe} fait ${num(p.total) || '?'} et arrive${numero != null ? ` case ${numero}` : ''}${label ? ` « ${label} »` : ''} : la case attend, l’équipe peut garder son jet ou lancer Relance.`,
      };
    }
    case 'arrivee_gardee': {
      const label = str(p.markerLabel);
      // Relance rendue au souffle : l'équipe n'a rien « gardé », elle retrouve son premier jet.
      if (str(p.motif) === 'relance_rendue') {
        return {
          title: 'Relance rendue',
          body: `${equipe} retrouve la case de son premier jet${label ? ` : « ${label} »` : ''}.`,
        };
      }
      return {
        title: 'Jet gardé',
        body: `${equipe} garde son jet${label ? ` : la case « ${label} » s’applique` : ' : la case s’applique'}.`,
      };
    }
    case 'jet_annule':
      return {
        title: 'Relance',
        body: `${equipe} annule son jet de ${num(p.total) || '?'} : la mascotte revient, la case ne s’applique pas, l’équipe rejette les dés.`,
      };
    case 'relance_bonus': {
      // Parties d'avant le 24/11/2026 : la bonne réponse rendait le dé (`relance: true`).
      if (p.relance === true) {
        return {
          title: 'Relance',
          body: `${equipe} a bien répondu : +1 case et une relance${tourSuffix}.`,
        };
      }
      // Une case de plus ; trois sous le voile (`cases`), et l'équipe en sort ou non.
      const gain =
        num(p.cases) === 3
          ? p.sortDuVoile === true
            ? 'trois cases de plus : l’équipe sort du voile'
            : 'trois cases de plus'
          : 'une case de plus';
      return {
        title: 'Bonne réponse',
        body: `${equipe} a bien répondu : ${gain}${tourSuffix}.`,
      };
    }
    case 'fouille': {
      const verdict = str(p.verdict);
      const verdictLabel =
        { froid: 'froid', tiede: 'tiède', chaud: 'chaud', zone: 'une page dort ici' }[verdict] ||
        verdict;
      return {
        title: p.flair ? 'Flair' : 'Fouille',
        body: `${equipe} fouille la carte${verdictLabel ? ` : ${verdictLabel}` : ''}.`,
      };
    }
    // La sonde (une par bonne réponse à une question de case) : chaud, tiède ou froid, rien de plus.
    case 'chasse_sonde': {
      const verdictLabel = { froid: 'froid', tiede: 'tiède', chaud: 'chaud' }[str(p.verdict)];
      return {
        title: 'Sonde',
        body: `${equipe} sonde le paysage${verdictLabel ? ` : ${verdictLabel}` : ''}.`,
      };
    }
    case 'sablier_regle': {
      const minutes = (s) => {
        const total = Math.max(0, Math.round(Number(s) || 0));
        const m = Math.floor(total / 60);
        const r = total % 60;
        return r ? `${m} min ${String(r).padStart(2, '0')}` : `${m} min`;
      };
      // `regle` dit ce que le prof vient de changer ; le reste du payload est l'état courant.
      let body = 'Le prof règle le sablier.';
      if (p.action === 'pause') body = 'Le sablier est en pause.';
      else if (p.action === 'reprise') body = 'Le sablier reprend.';
      else if (p.action === 'zero') body = 'Le sablier repart de zéro.';
      else if (p.regle === 'actif') {
        body = p.actif === false ? 'Le sablier est éteint.' : 'Le sablier est allumé.';
      } else if (p.regle === 'phase') {
        body =
          Number(p.phaseSecondes) > 0
            ? `Sablier du tour : ${minutes(p.phaseSecondes)}.`
            : 'Le tour se joue sans sablier.';
      } else if (p.regle === 'equipe') {
        body = `Sablier de l’équipe active : ${minutes(p.equipeSecondes)}.`;
      } else if (p.regle === 'auto') {
        body =
          p.phaseAuto === true
            ? 'À la fin du sablier, le tour passera au souffle.'
            : 'À la fin du sablier, le prof passera au souffle.';
      }
      return { title: 'Sablier', body };
    }
    case 'fouille_fenetre':
      return {
        title: 'Fenêtre de fouille',
        body: p.ouverte
          ? 'Le prof ouvre une fenêtre de fouille.'
          : 'La fenêtre de fouille se referme.',
      };
    case 'pas_encore': {
      const kind = str(p.kind);
      const quoi =
        kind === 'case'
          ? 'la question de la case'
          : kind === 'lecture'
            ? 'la question de lecture'
            : 'la question de la zone';
      return {
        title: 'Pas encore',
        body: `${equipe} n’a pas encore la bonne réponse à ${quoi} : rien ne se retire, la page attend encore.`,
      };
    }
    case 'page_revelee':
      return {
        title: 'Page révélée',
        body: `Une page se révèle ${str(p.via) === 'lanterne' ? 'à la lumière de la Lanterne' : 'sous les feuilles'}${str(p.titre) ? ` : ${pageLabel(p)}` : ''}. Pas encore trouvée.`,
      };
    case 'page_trouvee':
      return { title: 'Page trouvée', body: `${equipe} trouve ${pageLabel(p)}.` };
    case 'page_reparee':
      return {
        title: 'Page réparée',
        body: `${equipe} répare ${pageLabel(p)}${str(p.via) === 'nommer' ? ' en la nommant' : ''}.`,
      };
    case 'page_lue':
      return {
        title: 'Page lue',
        body: `${equipe} lit ${pageLabel(p)}${str(p.via) === 'veillee' ? ' en veillée' : ''}.`,
      };
    case 'page_tenue': {
      const decouvreuse = num(p.decouvreuseTeamId);
      const tenante = num(p.tenanteTeamId);
      const d = decouvreuse ? teamName(decouvreuse, resolveTeamLabel) : 'une équipe';
      const t = tenante ? teamName(tenante, resolveTeamLabel) : 'l’autre peuple';
      return {
        title: 'Page tenue à deux',
        body: `${str(p.titre) ? pageLabel(p) : 'Une page'} est tenue à deux : trouvée par ${d}, lue par ${t}. L’équipe qui l’a lue gagne ses gemmes.`,
      };
    }
    case 'page_offerte': {
      const titre = str(p.titre);
      return {
        title: 'Page offerte',
        body: `${equipe} offre une page à la caravane${titre ? ` : « ${titre} »` : ''}.`,
      };
    }
    case 'carnet_complet': {
      const recul = num(p.recul) || 0;
      return {
        title: 'Carnet complet',
        body: `Toutes les pages de ce monde sont tenues${recul ? ` : le voile recule de ${recul} ${plural(recul, 'case', 'cases')}` : ''}.`,
      };
    }
    case 'piste':
      // M20 : une piste ouverte par un défi de la Trame réussi.
      if (str(p.via) === 'defi_trame') {
        return {
          title: 'Piste',
          body: 'Un défi de la Trame réussi : une page endormie se révèle.',
        };
      }
      return { title: 'Piste de veillée', body: `Une piste s’ouvre vers ${pageLabel(p)}.` };
    case 'voile_avance': {
      // `from` / `to` sont des RANGS (0-based) : affichés en numéro humain (rang + 1), comme
      // le bandeau de l'écran du tour (lib/shared/glCaseNumeroCore.js).
      const from = numeroCase(num(p.from));
      const to = numeroCase(num(p.to));
      const palies = Array.isArray(p.pagesPalies) ? p.pagesPalies.length : num(p.pagesPalies) || 0;
      const sous = Array.isArray(p.teamsUnderVoile) ? p.teamsUnderVoile.length : 0;
      const parts = [];
      const depuis = from != null ? ` de la case ${from}` : '';
      if (to != null) parts.push(`Le voile avance${depuis} jusqu’à la case ${to}`);
      else parts.push('Le voile avance');
      if (sous) parts.push(`${sous} ${plural(sous, 'équipe', 'équipes')} sous le voile`);
      if (palies) parts.push(`${palies} ${plural(palies, 'page pâlit', 'pages pâlissent')}`);
      return { title: 'Le voile avance', body: `${parts.join(' ; ')}.` };
    }
    case 'voile_dort':
      return { title: 'Le voile dort', body: 'Le voile ne bouge pas ce tour.' };
    case 'voile_recul': {
      const cases = num(p.cases) || 0;
      const reason = str(p.reason);
      const motif =
        {
          lumiere: 'grâce à la Lumière',
          carnet_complet: 'le carnet est complet',
          sort: 'par un sort',
          defi_case: 'grâce à un défi relevé',
        }[reason] || '';
      return {
        title: 'Le voile recule',
        body: `Le voile recule de ${cases} ${plural(cases, 'case', 'cases')}${motif ? ` ${motif}` : ''}.`,
      };
    }
    case 'chapardeur':
      return {
        title: 'Chapardeur',
        body: p.ressource
          ? `Une bourse a été visitée : une gemme en moins${tourSuffix}.`
          : `Le chapardeur est passé dans la caravane${tourSuffix}.`,
      };
    case 'nid_rendu':
      // M26 (audit du 03/12) : au Seuil, le nid revient à l'élève chapardé — sans équipe, et
      // sans jamais dire qui (seul le motif est public).
      if (str(p.motif) === 'seuil') {
        return { title: 'Nid rendu', body: 'Au camp, le nid rend son butin.' };
      }
      return { title: 'Nid rendu', body: `Le nid rend son butin à ${enCoursDePhrase(equipe)}.` };
    case 'retrait':
      // M14 : à la clôture du tour, tous les retraits se lèvent d'office.
      if (p.tous === true) {
        return { title: 'Retrait', body: 'Fin du tour : chacun revient dans le voyage.' };
      }
      return {
        title: 'Retrait',
        body:
          str(p.entree) === 'false' || p.entree === false
            ? 'Une personne revient dans le voyage.'
            : 'Une personne se met en retrait.',
      };
    case 'presence_confirmee': {
      const count = num(p.count) || 0;
      return {
        title: 'Présences',
        body: count
          ? `${equipe} : ${count} ${plural(count, 'absent', 'absents')}${tourSuffix}.`
          : `${equipe} : tout le monde est là${tourSuffix}.`,
      };
    }
    case 'marche_au_nom_de':
      return {
        title: 'Marché depuis la tablette',
        body: `${equipe} : un geste au Marché depuis la tablette, au nom d’un membre présent.`,
      };
    case 'presence_arrivee':
      return {
        title: 'Quelqu’un vient d’arriver',
        body: `${equipe} : une personne rejoint le tour.`,
      };
    case 'roles_echanges':
      // Les rôles du jour (lot roles-1) : l'équipe, jamais un prénom.
      return {
        title: 'Rôles du jour',
        body: `${equipe} : deux rôles échangés${tourSuffix}.`,
      };
    case 'absences': {
      const count = num(p.count) || 0;
      return {
        title: 'Absences',
        body: count
          ? `${count} ${plural(count, 'absence enregistrée', 'absences enregistrées')}${tourSuffix}.`
          : `Aucune absence${tourSuffix}.`,
      };
    }
    case 'team_spirit':
      return { title: 'Team Spirit', body: `Les équipes font leur bilan${tourSuffix}.` };
    case 'lumiere_bilan': {
      // Le moment Lumière (lot cartes-1, DEC-158) : le total de la classe, jamais une équipe.
      const n = num(p.cartesGardees) || 0;
      return {
        title: 'Team Spirit',
        body: `La caravane garde ${n} ${plural(n, 'carte', 'cartes')}${tourSuffix}.`,
      };
    }
    case 'lumiere_palier': {
      const palier = num(p.palier);
      const recul = num(p.recul);
      return {
        title: 'Lumière',
        body: `La caravane atteint un palier de Lumière${palier ? ` (${palier})` : ''}${recul ? ` : le voile recule de ${recul}` : ''}.`,
      };
    }
    case 'lumiere_choix': {
      const libelle = str(p.libelle) || str(p.choix);
      return {
        title: 'Choix de Lumière',
        body: `La caravane choisit${libelle ? ` : « ${libelle} »` : ''}.`,
      };
    }
    case 'olu_erreur':
      return {
        title: 'Olu se trompe',
        body: str(p.texte) ? `Olu : « ${str(p.texte)} »` : 'Olu dit quelque chose d’étonnant…',
      };
    case 'olu_corrige': {
      const automatique = p.teamId == null && !ctx.teamLabel;
      if (automatique) {
        return {
          title: 'Olu se reprend',
          body: `Olu se reprend${citationFinale(str(p.correction))}`,
        };
      }
      return {
        title: 'Olu corrigé',
        body: `${ctx.teamLabel ? equipe : 'Une équipe'} corrige Olu${citationFinale(str(p.correction))}`,
      };
    }
    case 'spell_effect': {
      const nom = str(p.spellName) || str(p.spellCode) || 'un sort';
      const effet = SPELL_EFFECT_LABELS[str(p.type)] || '';
      const delta = num(p.delta);
      // Progression : le libellé dit le sens et le nombre de cases.
      const cases = Math.abs(delta);
      const precision =
        str(p.type) === 'move_delta' && delta
          ? ` : le pion ${delta > 0 ? 'avance' : 'recule'} ${cases === 1 ? 'd’une case' : `de ${cases} cases`}`
          : effet
            ? ` : ${effet}`
            : '';
      return {
        title: 'Effet de sort',
        body: `L’effet de « ${nom} » s’applique${precision}${p.aide ? ' (aide)' : ''}.`,
      };
    }
    case 'spell_cast': {
      const nom = str(p.spellName) || str(p.spellCode) || 'un sort';
      return { title: 'Sort lancé', body: `${equipe} lance « ${nom} ».` };
    }
    case 'spell_cast_request': {
      const nom = str(p.spellName) || str(p.spellCode) || 'un sort';
      return {
        title: 'Sort proposé',
        body: `${equipe} propose « ${nom} » : le prof décide.`,
      };
    }
    case 'move': {
      const label = str(p.markerLabel);
      const ou = label ? ` sur « ${label} »` : caseSuffix(p);
      if (p.bonus === true)
        return { title: 'Case bonus', body: `${equipe} avance d’une case${ou}.` };
      if (p.cordee === true) {
        return { title: 'Cordée', body: `${equipe} rattrape sa cordée${ou}.` };
      }
      if (str(p.spell)) {
        return { title: 'Déplacement de sort', body: `${equipe} est déplacée${ou} par un sort.` };
      }
      if (p.fromDice === true) {
        return { title: 'Déplacement', body: `${equipe} avance${ou}.` };
      }
      return { title: 'Déplacement', body: `${equipe} se déplace${ou}.` };
    }
    case 'marker_effect': {
      const label = str(p.markerLabel) || str(p.reason);
      const tonalite = TONALITE_LABELS[str(p.tonalite)] || 'une case';
      const delta = deltaText(p);
      const sentier = p.sentier === true ? ' Le Sentier en annule l’effet.' : '';
      return {
        title: 'Effet de case',
        body: `${equipe} arrive sur ${tonalite}${label ? ` « ${label} »` : ''}${delta ? ` : ${delta}` : ''}.${sentier}`,
      };
    }
    case 'marker_arrival': {
      const label = str(p.markerLabel);
      return { title: 'Arrivée', body: `${equipe} arrive${label ? ` sur « ${label} »` : ''}.` };
    }
    case 'tour_passe': {
      const label = str(p.markerLabel);
      return {
        title: 'Tour passé',
        body: `${equipe} passe son prochain jet${label ? ` (« ${label} »)` : ''} : elle fouille, lit et échange quand même.`,
      };
    }
    case 'un_de_pose': {
      // M3 (ensemble unifié) : case Souffle → au tour suivant, un seul dé.
      const label = str(p.markerLabel);
      return {
        title: 'Un seul dé',
        body: `${equipe} ne lancera qu’un dé au prochain tour${label ? ` (« ${label} »)` : ''}.`,
      };
    }
    case 'un_de_joue':
      return { title: 'Un seul dé', body: `${equipe} lance un seul dé ce tour.` };
    case 'olu_bourse_pleine':
      // E5 : dit à l'écran de l'équipe ; le journal n'en garde qu'une trace sobre (payload privé).
      return { title: 'Olu', body: `Olu glisse un mot à ${equipe}.` };
    case 'marker_question_presented': {
      const label = str(p.markerLabel);
      return {
        title: 'Question de case',
        body: `${equipe} tire une question${label ? ` sur « ${label} »` : ''}.`,
      };
    }
    case 'qcm_answer':
      return p.correct === true
        ? { title: 'Bonne réponse', body: `${equipe} répond juste.` }
        : { title: 'Pas encore', body: `${equipe} n’a pas encore trouvé : la case révèle.` };
    case 'coup_de_main': {
      // `DEC-192` : l'équipe de l'évènement est celle qui joue ; `aideNom`, celle qui aide.
      const nomAide = str(p.aideNom) || resolveTeamLabel?.(num(p.aideId));
      const aide = nomAide ? `L’équipe « ${nomAide} »` : 'Une équipe';
      return p.correct === true && num(p.cases) > 0
        ? {
            title: 'Coup de main',
            body: `${aide} donne un coup de main : ${enCoursDePhrase(equipe)} avance d’une case.`,
          }
        : { title: 'Coup de main', body: `${aide} a tenté un coup de main.` };
    }
    case 'coup_de_main_pose':
      return { title: 'Coup de main', body: `${equipe} répond pour donner un coup de main.` };
    case 'coup_de_main_refuse':
      return { title: 'Coup de main', body: `${equipe} continue sans coup de main.` };
    case 'score':
      return { title: 'Point', body: `${equipe} marque un point.` };
    case 'turn_change':
      // « Passer » : le prof passe la main avant que l'équipe ait fini (le motif, s'il y en a
      // un, n'arrive ici que pour le prof : payload privé).
      if (p.passe === true) {
        const motif = str(p.motif);
        return {
          title: 'Équipe suivante',
          body: `Le prof passe à l’équipe suivante : c’est au tour de ${enCoursDePhrase(equipe)}${motif ? ` — ${motif}` : ''}.`,
        };
      }
      return { title: 'Équipe suivante', body: `C’est au tour de ${enCoursDePhrase(equipe)}.` };
    case 'question_case_passee':
      // « Passer la question » : sans effet, rien ne se retire.
      return {
        title: 'Question passée',
        body: `${equipe} passe la question de la case : rien ne se retire.`,
      };
    case 'question_case_fermee':
      // « Fermer » sans répondre (audit du 01/12, J17) : la question reste due, à jouer.
      return {
        title: 'Question refermée',
        body: `${equipe} referme la question de la case sans répondre : rien ne se retire, elle reste à jouer.`,
      };
    case 'parure':
      return {
        title: 'Parure',
        body: `${equipe} porte une nouvelle parure${str(p.nom) ? ` : « ${str(p.nom)} »` : ''}.`,
      };
    case 'don':
      return {
        title: 'Don',
        body: p.feuilletCode
          ? 'Une page est offerte sur le Marché.'
          : `Un don est fait sur le Marché${donGemmes(p) ? ` (${donGemmes(p)} ${plural(donGemmes(p), 'gemme', 'gemmes')})` : ''}.`,
      };
    case 'annonce':
      return {
        title: 'Annonce',
        body: `Une annonce « ${str(p.type) || 'cherche'} » est publiée sur le Marché.`,
      };
    case 'vitality_change':
      return { title: 'Bourse ajustée', body: 'Le prof ajuste une bourse (geste exceptionnel).' };
    case 'action_request':
      return { title: 'Demande', body: `${equipe} fait une demande au prof.` };
    case 'action_resolved':
      return { title: 'Demande traitée', body: 'Le prof a répondu à une demande.' };
    case 'game_status':
      return {
        title: 'Voyage',
        body: etatDuVoyage(p.status),
      };
    case 'narration':
      return { title: 'Annonce du prof', body: str(p.text) || 'Le prof partage une annonce.' };
    case 'teams_composed':
      return { title: 'Équipes', body: 'Les équipes de ce monde sont formées.' };
    case 'feuillet_discovered':
      // Pages données à l'ouverture d'une partie, regroupées par `regrouperJournal`.
      if (str(p.source) === 'ouverture' && p.regroupe === true) {
        return { title: 'Carnet', body: 'Les équipes reçoivent les pages d’ouverture.' };
      }
    // falls through
    case 'feuillet_read':
    case 'feuillet_held':
    case 'feuillet_effaced':
      return {
        title: 'Carnet',
        body: `${equipe} fait vivre son carnet${pageLabel(p) !== 'une page' ? ` : ${pageLabel(p)}` : ''}.`,
      };
    case 'spell_effect_applied': {
      const nom = str(p.spellName) || 'un sort';
      return { title: 'Effet appliqué', body: `Le prof applique l’effet de « ${nom} ».` };
    }
    case 'defi_case_recu': {
      const titre = str(p.titre);
      return {
        title: 'Défi d’équipe',
        body: `${equipe} reçoit un défi à préparer pour la prochaine séance${titre ? ` : « ${titre} »` : ''}.`,
      };
    }
    case 'defi_trame_reussi': {
      const quoi = str(p.libelle) || 'Un défi de la Trame';
      const ou = str(p.biomeNom);
      return {
        title: 'Défi de la Trame réussi',
        body: `${equipe} : « ${quoi} » réussi${ou ? ` (${ou})` : ''}. La Trame se resserre.`,
      };
    }
    case 'defi_case_releve': {
      const titre = str(p.titre);
      const recul = num(p.recul) || 0;
      return {
        title: 'Défi relevé',
        body: `${equipe} relève son défi${titre ? ` « ${titre} »` : ''}${
          recul > 0 ? ` : le voile recule de ${recul} ${plural(recul, 'case', 'cases')}` : ''
        }.`,
      };
    }
    case 'defi_case_pas_encore': {
      const titre = str(p.titre);
      return {
        title: 'Défi : pas encore',
        body: `Pas encore pour le défi${titre ? ` « ${titre} »` : ''} de ${enCoursDePhrase(equipe)}. Rien n’est retiré.`,
      };
    }
    case 'surface_changee':
      return str(p.surface) === 'tableau'
        ? { title: 'Tout au tableau', body: 'Le prof reprend les gestes du tour au tableau.' }
        : { title: 'Les équipes reprennent la main', body: 'Chaque équipe rejoue sur son écran.' };
    case 'main_prise':
      // Lot moteur-5 : la première main gardée quand une équipe joue sur plusieurs écrans. C'est
      // l'évènement qui porte la ligne d'Olu `olu-pf-main` ; le journal en reprend les mots.
      return {
        title: 'Plusieurs écrans',
        body: `${equipe} joue sur plusieurs écrans : un seul écran joue à la fois.`,
      };
    case 'spell_refuse': {
      const nom = str(p.spellName) || str(p.spellCode) || 'Un sort';
      const mot = str(p.mot);
      return {
        title: 'Sort rendu par le prof',
        body: `« ${nom} » est rendu à ${enCoursDePhrase(equipe)} : rien n’est retiré.${mot ? ` Le mot du prof : « ${mot} »` : ''}`,
      };
    }
    case 'spell_rembourse': {
      const nom = str(p.spellName) || str(p.spellCode) || 'Un sort';
      const motif =
        str(p.motif) === 'page_reparee'
          ? ' : la page a été réparée entre-temps'
          : str(p.motif) === 'cordee'
            ? ' : la cordée ne s’est pas faite'
            : ['seance_suivante', 'seuil', 'cloture_tour'].includes(str(p.motif))
              ? ' : il n’a pas pu se faire à temps'
              : '';
      return {
        title: 'Sort rendu',
        body: `« ${nom} » est rendu à ${enCoursDePhrase(equipe)}${motif}. Rien n’est retiré.`,
      };
    }
    case 'spell_file': {
      const nom = str(p.spellName) || str(p.spellCode) || 'un sort';
      const effet = str(p.effetCourt);
      return {
        title: 'Sort dans la file du prof',
        body: `« ${nom} » attend le geste du prof${effet ? ` : ${effet}` : ''}.`,
      };
    }
    case 'heritage_recu':
      return { title: 'Héritage', body: 'Un Héritage de la classe est versé.' };
    case 'honneur': {
      const titre = str(p.titre) || libelleHonneur(str(p.honneur));
      return {
        title: p.double ? 'Honneur — Très Grands' : 'Honneur',
        body: `${equipe} reçoit l’honneur${titre ? ` « ${titre} »` : ''}.`,
      };
    }
    case 'mission_reussie':
      return {
        title: 'Mission réussie',
        body: `${equipe} accomplit sa mission${str(p.titre) ? ` : sceau « ${str(p.titre)} »` : ''}.`,
      };
    case 'badge':
      return {
        title: 'Badge',
        body: `Un badge est remis${str(p.nom) ? ` : « ${str(p.nom)} »` : ''}.`,
      };
    case 'chimere_validee':
      return {
        title: 'Chimère',
        body: `Une chimère entre au Bestiaire${str(p.nom) ? ` : « ${str(p.nom)} »` : ''}.`,
      };
    case 'plume_validee':
      // L7 : une Lettre validée est une page du voyageur, en marge du carnet de la classe.
      return {
        title: str(p.source) === 'lettre' ? 'Lettre' : 'Page du voyageur',
        body: `Une page écrite par un voyageur entre au carnet de la classe, en marge${str(p.titre) ? ` : « ${str(p.titre)} »` : ''}.`,
      };
    case 'mentorat_valide':
      return {
        title: 'Mentorat',
        body: 'Mentorat réussi : la caravane en sait plus.',
      };
    case 'seuil_clos':
      return {
        title: 'Le camp',
        body: 'La caravane s’arrête : ce monde est traversé, les honneurs sont remis.',
      };
    case 'tenir_profil':
      return {
        title: 'Profil de partie',
        body: `Profil « ${str(p.profil) || '?'} », surface « ${str(p.surface) || '?'} ».`,
      };
    case 'escalier_pas': {
      const modules = Array.isArray(p.modules) ? p.modules.map(str) : [];
      const quoi = modules.map((m) => ESCALIER_LABELS[m]).filter(Boolean);
      const sorts = Array.isArray(p.sorts) ? p.sorts.length : 0;
      if (sorts > 0 && !modules.includes('sorts')) {
        quoi.push(sorts > 1 ? `${sorts} sorts de plus` : 'un sort de plus');
      }
      return {
        title: `Séance ${num(p.pas) || '?'} : du nouveau`,
        body: quoi.length
          ? `Maintenant, vous pouvez découvrir : ${quoi.join(', ')}.`
          : 'La suite de ce monde est ouverte.',
      };
    }
    case 'page_temoin':
      return {
        title: 'La page témoin',
        body: 'Une zone a pâli. Les Gnomes savent la réparer : ils la fouillent, répondent à sa question, et elle revient.',
      };
    case 'projection':
      return { title: 'Projection', body: 'Un lien de projection est créé.' };
    // Les marges du copiste (lot contenu-6) : les deux gestes du prof, au camp puis en juin.
    case 'copiste_enveloppe':
      return { title: 'Les marges du copiste', body: "Le prof ouvre l'enveloppe du monde." };
    case 'copiste_double_fond':
      return { title: 'Les marges du copiste', body: 'Le prof ouvre le double fond de la boîte.' };
    // L'album d'Olu : ce que la classe y a mis ne passe pas par le journal.
    case 'olu_album':
      return { title: "L'album d'Olu", body: 'La classe remplit la dernière page.' };
    default:
      return null;
  }
}

const TENIR_EVENT_TYPES = [
  'round_start',
  'tour_ouvert',
  'tour_phase',
  'tour_clos',
  'vent_caravane',
  'cartes_vers_cases',
  'dice_roll',
  'avance_libre',
  'des_saisie_attente',
  'des_saisie_refusee',
  'peripetie',
  'peripetie_passee',
  'arrivee_camp',
  'relance_bonus',
  'arrivee_suspendue',
  'arrivee_gardee',
  'jet_annule',
  'fouille',
  'chasse_sonde',
  'fouille_fenetre',
  'sablier_regle',
  'pas_encore',
  'page_revelee',
  'page_trouvee',
  'page_reparee',
  'page_lue',
  'page_tenue',
  'page_offerte',
  'carnet_complet',
  'piste',
  'voile_avance',
  'voile_dort',
  'voile_recul',
  'chapardeur',
  'nid_rendu',
  'retrait',
  'absences',
  'presence_confirmee',
  'presence_arrivee',
  'roles_echanges',
  'team_spirit',
  'lumiere_bilan',
  'lumiere_palier',
  'lumiere_choix',
  'olu_erreur',
  'olu_corrige',
  'olu_bourse_pleine',
  'tour_passe',
  'un_de_pose',
  'un_de_joue',
  'spell_effect',
  'spell_file',
  'spell_rembourse',
  'spell_refuse',
  'surface_changee',
  'main_prise',
  'marche_au_nom_de',
  'defi_trame_reussi',
  'defi_case_recu',
  'defi_case_releve',
  'defi_case_pas_encore',
  'heritage_recu',
  'honneur',
  'mission_reussie',
  'badge',
  'chimere_validee',
  'plume_validee',
  'mentorat_valide',
  'seuil_clos',
  'tenir_profil',
  'escalier_pas',
  'page_temoin',
  'projection',
  // Types partagés avec le jeu classique, relibellés en partie tenir.
  'move',
  'spell_cast',
  'spell_cast_request',
  'spell_effect_applied',
  'marker_effect',
  'marker_arrival',
  'marker_question_presented',
  'qcm_answer',
  'question_case_passee',
  'question_case_fermee',
  'coup_de_main',
  'coup_de_main_pose',
  'coup_de_main_refuse',
  'score',
  'turn_change',
  'parure',
  'don',
  'annonce',
  'vitality_change',
  'action_request',
  'action_resolved',
  'game_status',
  'narration',
  'teams_composed',
  'feuillet_discovered',
  'feuillet_read',
  'feuillet_held',
  'feuillet_effaced',
  'copiste_enveloppe',
  'copiste_double_fond',
  'olu_album',
];

/** Deux lectures de la même page par la même équipe à moins de ce délai : une seule ligne. */
const LECTURES_REGROUPEES_MS = 60 * 1000;

/**
 * Journal d'une partie « Tenir » : ce qui se répète se dit une fois (correctifs de la partie 16).
 * - Les pages données à l'ouverture d'une partie (`feuillet_discovered`, `source: 'ouverture'`,
 *   une par page et par équipe) deviennent **une** ligne, à la place de la plus ancienne.
 * - Deux lectures de la même page par la même équipe (`page_lue`) à moins de 60 s ne font
 *   qu'une ligne : la première.
 * Fait à l'assemblage de la liste, pas à l'insertion : les évènements restent en base un par un
 * (replay, diagnostic, Olu). Pur ; l'ordre reçu est gardé, les autres évènements ne bougent pas.
 * @param {Array<{ id: number, teamId: number|null, eventType: string, payload: object,
 *   createdAt: Date|string }>} events
 * @returns {Array<object>}
 */
function regrouperJournal(events) {
  const liste = Array.isArray(events) ? events : [];
  const ouvertures = liste.filter(
    (e) => e?.eventType === 'feuillet_discovered' && str(e.payload?.source) === 'ouverture',
  );
  const premiere = ouvertures.reduce(
    (min, e) => (min == null || Number(e.id) < Number(min.id) ? e : min),
    null,
  );
  // Lectures, de la plus ancienne à la plus récente : on garde la première d'une rafale.
  const retirees = new Set();
  const derniere = new Map();
  const lectures = liste
    .filter((e) => e?.eventType === 'page_lue')
    .sort((a, b) => Number(a.id) - Number(b.id));
  for (const e of lectures) {
    const page = str(e.payload?.zoneKey) || str(e.payload?.feuilletCode);
    if (!page) continue;
    const cle = `${e.teamId ?? ''}|${page}`;
    const t = new Date(e.createdAt).getTime();
    const avant = derniere.get(cle);
    if (avant != null && Number.isFinite(t) && t - avant < LECTURES_REGROUPEES_MS) {
      retirees.add(e);
      continue;
    }
    if (Number.isFinite(t)) derniere.set(cle, t);
  }
  const out = [];
  for (const e of liste) {
    if (retirees.has(e)) continue;
    if (ouvertures.includes(e)) {
      if (e !== premiere) continue;
      out.push({
        ...e,
        teamId: null,
        payload: { source: 'ouverture', regroupe: true, pages: ouvertures.length },
      });
      continue;
    }
    out.push(e);
  }
  return out;
}

module.exports = {
  presentTenirJournalEvent,
  regrouperJournal,
  enCoursDePhrase,
  etatDuVoyage,
  TENIR_EVENT_TYPES,
};
