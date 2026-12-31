import { typographieInsecable } from '../../utils/glGuillemets.js';
import { SOUS_TITRES_DE_LA_VEILLEE, TITRE_DE_LA_VEILLEE } from './veilleeTitres.js';

/**
 * Textes de la veillée et des défis de la Trame (chantier « recette », DEC-132, DEC-133, DEC-135),
 * **mot pour mot** de `docs/prompts/gl-recette/sources/textes.md`, section 4.
 *
 * Deux adresses : `vous` quand l'écran parle à l'équipe (tablette d'équipe, défi lancé par le
 * prof pour une équipe), `tu` quand il parle à un élève (son compte, « Mon sac »). Un écran ne
 * mélange pas les deux : l'adresse d'un défi se lit dans son mode (`adresseDuMode`).
 */

/** Adresse d'un écran de défi selon le mode du défi (`equipe` → vous, `individuel` → tu). */
export function adresseDuMode(mode) {
  return mode === 'equipe' ? 'vous' : 'tu';
}

const commun = Object.freeze({
  titre: TITRE_DE_LA_VEILLEE,
  defiDuSoir: 'Le défi du soir',
  commencer: 'Commencer',
  tiroir: 'Autres défis',
  prochainNiveau: (n) => `Prochain niveau : ${n} cartes`,
  compteurCartes: (n, total) => `${n} sur ${total} placées`,
  compteurFleches: (n) => (Number(n) === 1 ? '1 flèche posée' : `${n} flèches posées`),
  pasEncore: 'Pas encore.',
  manquent: (n) => (Number(n) === 1 ? 'Il manque encore un lien.' : `Il manque encore ${n} liens.`),
  coupDePouce: 'Besoin d’un coup de pouce ? Un indice ne coûte rien.',
  reussiteCourte: 'Défi réussi. La Trame se resserre.',
  etUnePiste: 'Et une page se révèle sur le paysage : elle dort encore.',
  lireLaPage: 'Lire la page',
  critere: (critere) => {
    const t = String(critere || '').trim();
    return t ? `Pour finir : ${t.charAt(0).toLocaleLowerCase('fr-FR')}${t.slice(1)}` : '';
  },
});

export const VEILLEE_TEXTES = Object.freeze({
  vous: Object.freeze({
    ...commun,
    sousTitre: SOUS_TITRES_DE_LA_VEILLEE.vous,
    rappel: 'Un défi réussi compte pour chaque membre présent de l’équipe.',
    verifier: 'Vérifier ensemble',
    attente: (s) => `Mettez-vous d’accord : le bouton s’allume dans ${s} s.`,
    toutPlacer: 'Placez toutes les cartes avant de vérifier.',
    reussite:
      'Défi réussi. La Trame se resserre : une page de veillée se révèle sur le paysage. Elle dort encore : trouvez-la !',
    pageGagnee: 'Une page rejoint votre carnet',
    consignes: Object.freeze({
      retisser:
        'Reliez les cartes : chaque flèche va de celui qui est mangé vers celui qui mange. Touchez une carte, puis celle qui la mange.',
      fils: 'Reliez chaque cause à son effet : touchez une carte, puis celle qu’elle provoque.',
      adaptation:
        'Reliez chaque contrainte du milieu au problème qu’elle pose, puis à l’espèce qui a la solution.',
      alteree:
        'La carte grisée a disparu de ce milieu. Pour chaque autre carte, dites ce qu’elle devient, puis vérifiez.',
      reparer:
        'Rangez les six espèces, lisez la leçon, puis choisissez ce qui protégerait deux espèces menacées.',
      'ranger:role': 'Rangez chaque être vivant selon son rôle dans la Trame.',
      'ranger:pays': 'Lisez l’indice de chaque carte, puis rangez-la dans le pays où elle vit.',
    }),
  }),
  tu: Object.freeze({
    ...commun,
    sousTitre: SOUS_TITRES_DE_LA_VEILLEE.tu,
    rappel:
      'À ton rythme : les indices sont gratuits, et rien n’est retiré si tu n’y arrives pas tout de suite.',
    verifier: 'Vérifier',
    attente: (s) => `Prends le temps : le bouton s’allume dans ${s} s.`,
    toutPlacer: 'Place toutes les cartes avant de vérifier.',
    reussite:
      'Défi réussi. La Trame se resserre : une page de veillée se révèle sur le paysage. Elle dort encore : ta caravane peut la trouver !',
    pageGagnee: 'Une page rejoint ton carnet',
    consignes: Object.freeze({
      retisser:
        'Relie les cartes : chaque flèche va de celui qui est mangé vers celui qui mange. Touche une carte, puis celle qui la mange.',
      fils: 'Relie chaque cause à son effet : touche une carte, puis celle qu’elle provoque.',
      adaptation:
        'Relie chaque contrainte du milieu au problème qu’elle pose, puis à l’espèce qui a la solution.',
      alteree:
        'La carte grisée a disparu de ce milieu. Pour chaque autre carte, dis ce qu’elle devient, puis vérifie.',
      reparer:
        'Range les six espèces, lis la leçon, puis choisis ce qui protégerait deux espèces menacées.',
      'ranger:role': 'Range chaque être vivant selon son rôle dans la Trame.',
      'ranger:pays': 'Lis l’indice de chaque carte, puis range-la dans le pays où elle vit.',
    }),
  }),
});

/** Les textes d'une adresse (`vous` | `tu`). */
export function textesVeillee(adresse) {
  return VEILLEE_TEXTES[adresse === 'vous' ? 'vous' : 'tu'];
}

/**
 * Ce que dit un défi réussi (chantier « pages », `DEC-183`, `textes.md` § 6) : la page gagnée au
 * carnet, la piste révélée sur le paysage, les deux, ou ni l'une ni l'autre. Une page sans titre
 * servi (un avertissement du Passeur) s'annonce sans titre.
 * @param {{ page?: boolean, pageGagnee?: { titre?: string|null }|null, piste?: string|null,
 *   message?: string|null }|null} reussite servie avec l'enregistrement
 * @param {'vous'|'tu'} adresse
 */
export function texteDeReussite(reussite, adresse) {
  const t = textesVeillee(adresse);
  const gagnee = reussite?.pageGagnee || (reussite?.page ? {} : null);
  let texte = reussite?.piste ? t.reussite : t.reussiteCourte;
  if (gagnee) {
    const titre = gagnee.titre ? ` : « ${gagnee.titre} »` : '';
    texte = `Défi réussi. ${t.pageGagnee}${titre}.${reussite.piste ? ` ${t.etUnePiste}` : ''}`;
  }
  return typographieInsecable(reussite?.message ? `${texte} ${reussite.message}` : texte);
}

/** Consigne d'un défi selon l'adresse ; repli : celle que sert le catalogue. */
export function consigneDuDefi(defi, adresse) {
  const t = textesVeillee(adresse);
  const cle = defi?.type === 'ranger' ? `ranger:${defi?.famille || 'role'}` : defi?.type;
  return t.consignes[cle] || defi?.consigne || '';
}

/**
 * Décode une fois les entités HTML d'un texte venu d'une fiche (crédit photo « A. Semadi,
 * &amp; B. Faye ») : `&amp;`, `&lt;`, `&gt;`, `&quot;`, `&#39;`, `&apos;`, `&nbsp;`, `&#NN;`,
 * `&#xNN;`. Un seul passage : `&amp;amp;` donne `&amp;`.
 */
export function decoderEntites(texte) {
  const nommees = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
  return String(texte ?? '').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, code) => {
    if (code[0] === '#') {
      const n = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : Number(code.slice(1));
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
    }
    return nommees[code.toLowerCase()] ?? m;
  });
}
