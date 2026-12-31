import { describe, expect, it } from 'vitest';
import {
  CARACTERES,
  ECART_DES_DEPARTS_MS,
  ETATS_RESERVES,
  GESTES_SIMULTANES,
  ID_OISEAU,
  REPERTOIRE_DE_LOISEAU,
  REPOS_MAX_MS,
  REPOS_MIN_MS,
  caracteresDesMascottes,
  departsEntre,
  dureeDuGeste,
  etatsDuPack,
  gesteDuPack,
  gestesPossibles,
  partitionDuPlateau,
  peutPartir,
  reactionsNouvelles,
  tirerGeste,
} from '../../src/gl/utils/glMascottesVivantes.js';
import { etatsDuPlateau, rythmeDeLaMascotte } from '../../src/gl/utils/glGestesDuPlateau.js';
import { KRAA_ETATS_DU_PACK } from '../../src/gl/components/tenir/GLKraaWitness.jsx';

/** Les 33 états d'un pack publié, avec leurs cadences. */
const FPS = {
  idle: 3, walking: 8, running: 12, talk: 6, inspect: 3, map_read: 2, surprise: 5, alert: 2,
  angry: 4, spin: 8, happy: 6, happy_jump: 7, celebrate: 6, wave: 6, point: 3, sleep: 2, dance: 6,
  eat: 4, search: 3, sad: 3, love: 4, scared: 5, eureka: 3, idle_back: 2, idle_side: 2, dig: 5,
  climb: 5, build: 5, forage: 3, campfire: 3, play: 4, examine: 2, treasure: 3,
}; // prettier-ignore
const entreeDe = (etats) => ({
  spriteCut: {
    stateFrames: Object.fromEntries(
      etats.map((e) => [e, { srcs: ['a', 'b', 'c', 'd'], fps: FPS[e] }]),
    ),
  },
});
const COMPLET = entreeDe(Object.keys(FPS));
/** Zeph : treize états seulement. */
const ZEPH = entreeDe([
  'idle', 'walking', 'running', 'talk', 'inspect', 'map_read', 'surprise', 'alert', 'angry',
  'spin', 'happy', 'happy_jump', 'celebrate',
]); // prettier-ignore

const T0 = Date.UTC(2026, 11, 30, 9);
const HEURES = 6 * 3600 * 1000;

const mascottes = (n) => Array.from({ length: n }, (_, i) => ({ id: i + 1, groupe: i % 3 }));

const PLATEAUX = [1, 2, 3, 4, 5, 6, 7, 8, 9].flatMap((n) => [
  [`${n} mascotte(s), personne ne joue`, n, null],
  [`${n} mascotte(s), l'équipe 1 joue`, n, 1],
]);

describe('partition du plateau : les départs sur six heures', () => {
  it.each(PLATEAUX)('%s', (_nom, n, activeId) => {
    for (const graine of ['28', '29', 'x']) {
      const partition = partitionDuPlateau({ graine, mascottes: mascottes(n), activeId });
      const departs = departsEntre(partition, T0, T0 + HEURES);
      expect(departs.length).toBeGreaterThan((HEURES / REPOS_MAX_MS) * n * 0.95);
      const vus = new Map();
      departs.forEach((d, i) => {
        if (i) expect(d.t - departs[i - 1].t).toBeGreaterThanOrEqual(ECART_DES_DEPARTS_MS - 1);
        if (vus.has(d.id)) {
          const repos = d.t - vus.get(d.id).t;
          expect(repos).toBeGreaterThanOrEqual(REPOS_MIN_MS - 1);
          expect(repos).toBeLessThanOrEqual(REPOS_MAX_MS + 1);
          expect(d.rang).toBe(vus.get(d.id).rang + 1);
          expect(d.avant).toBe(vus.get(d.id).t);
        }
        vus.set(d.id, d);
        // La durée permise finit toujours avant le troisième départ.
        const troisieme = departs[i + GESTES_SIMULTANES];
        if (troisieme) expect(d.t + d.maximum).toBeLessThan(troisieme.t);
        expect(d.maximum).toBeGreaterThan(2 * ECART_DES_DEPARTS_MS - 150);
      });
    }
  });

  it('les départs ne battent pas la mesure : le repos varie et l’ordre change', () => {
    const partition = partitionDuPlateau({ graine: '28', mascottes: mascottes(5) });
    const departs = departsEntre(partition, T0, T0 + HEURES);
    const repos = departs
      .filter((d) => d.id === 2)
      .map((d) => d.t - d.avant)
      .slice(1);
    expect(Math.max(...repos) - Math.min(...repos)).toBeGreaterThan(4000);
    const ordres = new Set();
    for (let i = 0; i + 5 <= departs.length; i += 5) {
      ordres.add(
        departs
          .slice(i, i + 5)
          .map((d) => d.id)
          .join(),
      );
    }
    expect(ordres.size).toBeGreaterThan(3);
  });

  it('l’équipe qui joue fait deux fois plus de gestes que les autres', () => {
    const partition = partitionDuPlateau({ graine: '28', mascottes: mascottes(5), activeId: 3 });
    const departs = departsEntre(partition, T0, T0 + HEURES);
    const n = (id) => departs.filter((d) => d.id === id).length;
    expect(Math.round((n(3) / n(1)) * 10)).toBe(20);
  });

  it('deux équipes d’une même case se suivent', () => {
    const partition = partitionDuPlateau({
      graine: '28',
      activeId: 1,
      mascottes: [
        { id: 1, groupe: 10 },
        { id: 2, groupe: 12 },
        { id: 3, groupe: 10 },
        { id: 4, groupe: 14 },
        { id: ID_OISEAU },
      ],
    });
    expect(partition.places.slice(0, 2).map((p) => p.id)).toEqual([1, 3]);
  });

  it('même graine, même instant : la tablette et le tableau montrent la même chose', () => {
    const plan = (ordre) => {
      const partition = partitionDuPlateau({ graine: 28, mascottes: ordre, activeId: '2' });
      return departsEntre(partition, T0, T0 + 60000).map((d) => [
        String(d.id),
        d.t,
        tirerGeste({
          graine: '28',
          ...d,
          candidats: gestesPossibles({ peuple: 'gnome' }, etatsDuPack(COMPLET)),
        }),
      ]);
    };
    const a = plan(mascottes(4));
    // Les équipes arrivent dans un autre ordre, et l'écran s'est ouvert plus tard.
    expect(plan([...mascottes(4)].reverse())).toEqual(a);
    const autre = partitionDuPlateau({ graine: 29, mascottes: mascottes(4), activeId: '2' });
    expect(departsEntre(autre, T0, T0 + 60000).map((d) => d.t)).not.toEqual(a.map((g) => g[1]));
  });
});

describe('tirage du geste', () => {
  const SITUATIONS = [
    { peuple: 'gnome' },
    { peuple: 'unicorn' },
    { peuple: 'gnome', sonTour: true },
    { peuple: 'unicorn', ensemble: true },
    { peuple: 'gnome', presDuVoile: true },
    { peuple: 'unicorn', attenteLongue: true },
    { auCamp: true },
    { oiseau: true },
  ];

  it('jamais deux fois de suite le même geste, même si la situation change', () => {
    for (const entree of [COMPLET, ZEPH]) {
      const etats = etatsDuPack(entree);
      let dernier = null;
      for (let rang = 0; rang < 4000; rang += 1) {
        const situation = SITUATIONS[Math.floor(rang / 7) % (SITUATIONS.length - 1)];
        const candidats = gestesPossibles(situation, etats);
        const etat = tirerGeste({ graine: 'g', id: 4, rang, candidats, dernier });
        if (etat) {
          expect(etat).not.toBe(dernier);
          expect(etats.has(etat)).toBe(true);
        }
        dernier = etat;
      }
    }
  });

  it('à situation constante, la mémoire ne change rien : un écran ouvert en route suit', () => {
    const candidats = gestesPossibles({ peuple: 'gnome' }, etatsDuPack(COMPLET));
    let dernier = null;
    for (let rang = 0; rang < 500; rang += 1) {
      const avec = tirerGeste({ graine: 'g', id: 1, rang, candidats, dernier });
      expect(tirerGeste({ graine: 'g', id: 1, rang, candidats })).toBe(avec);
      dernier = avec;
    }
  });

  it('au repos, jamais un geste qui ressemble à un évènement du jeu', () => {
    for (const situation of SITUATIONS) {
      const etats = gestesPossibles(situation, etatsDuPack(COMPLET)).map((c) => c.etat);
      expect(etats.length).toBeGreaterThan(2);
      expect(etats.filter((e) => ETATS_RESERVES.includes(e))).toEqual([]);
    }
  });

  it('chaque situation a ses gestes', () => {
    const de = (s) => gestesPossibles(s, etatsDuPack(COMPLET)).map((c) => c.etat);
    expect(de({ peuple: 'gnome' })).toEqual(expect.arrayContaining(['build', 'forage']));
    expect(de({ peuple: 'gnome' })).not.toContain('sleep');
    expect(de({ peuple: 'gnome', attenteLongue: true })).toContain('sleep');
    expect(de({ peuple: 'unicorn' })).toEqual(expect.arrayContaining(['dance', 'examine']));
    expect(de({ sonTour: true })).toEqual(['wave', 'inspect', 'map_read']);
    expect(de({ sonTour: true, attenteLongue: true })).not.toContain('sleep');
    expect(de({ ensemble: true })).toEqual(expect.arrayContaining(['wave', 'talk']));
    expect(de({})).not.toContain('talk');
    expect(de({ presDuVoile: true })).toContain('scared');
    expect(de({})).not.toContain('scared');
    expect(de({ auCamp: true, presDuVoile: true })).toEqual(['campfire', 'sleep', 'play', 'wave']);
  });

  it('près du voile, le frisson reste rare', () => {
    const c = gestesPossibles({ peuple: 'gnome', presDuVoile: true }, etatsDuPack(COMPLET));
    const total = c.reduce((n, g) => n + g.poids, 0);
    expect(c.find((g) => g.etat === 'scared').poids / total).toBeLessThan(0.15);
  });

  it('un état absent du pack sort du tirage ; un pack sans image ne fait que respirer', () => {
    const zeph = gestesPossibles({ peuple: 'unicorn' }, etatsDuPack(ZEPH));
    expect(zeph.map((c) => c.etat)).toEqual(['map_read', 'inspect']);
    const seule = zeph.slice(0, 1);
    const vus = [0, 1, 2, 3].map((rang) =>
      tirerGeste({ graine: 'g', id: 1, rang, candidats: seule }),
    );
    expect(vus).toEqual(['map_read', null, 'map_read', null]);
    expect(etatsDuPack(null).size).toBe(0);
    expect(tirerGeste({ graine: 'g', id: 1, rang: 0, candidats: [] })).toBeNull();
  });
});

describe('le caractère de chaque mascotte', () => {
  const equipe = (id, mascotte, peuple, entree = COMPLET) => ({
    id,
    peuple,
    entree: { id: mascotte, ...entree },
  });
  const EQUIPES = [
    equipe(11, 'srv-a', 'gnome'),
    equipe(12, 'srv-b', 'unicorn'),
    equipe(13, 'srv-a', 'gnome'),
    equipe(14, 'srv-c', 'unicorn'),
    equipe(15, 'srv-d', 'gnome'),
  ];
  const part = (situation, etat) => {
    const c = gestesPossibles(situation, etatsDuPack(COMPLET));
    return c.find((g) => g.etat === etat).poids / c.reduce((n, g) => n + g.poids, 0);
  };

  it('quatre équipes, quatre caractères, les mêmes sur tous les écrans', () => {
    const caracteres = caracteresDesMascottes(EQUIPES);
    expect(new Set([...caracteres.values()].slice(0, 4)).size).toBe(4);
    const autreOrdre = caracteresDesMascottes([...EQUIPES].reverse());
    for (const { id } of EQUIPES) {
      expect(Object.keys(CARACTERES)).toContain(caracteres.get(String(id)));
      expect(autreOrdre.get(String(id))).toBe(caracteres.get(String(id)));
    }
    // Une équipe qui arrive ne change pas le caractère des autres.
    const avant = caracteresDesMascottes(EQUIPES.slice(0, 3));
    for (const [id, caractere] of avant) expect(caracteres.get(id)).toBe(caractere);
  });

  it('une mascotte seule garde son caractère d’une partie à l’autre', () => {
    const seule = (id) => [...caracteresDesMascottes([equipe(id, 'srv-b', 'unicorn')]).values()];
    expect(seule(7)).toEqual(seule(840));
  });

  it('un pack aux gestes rares reçoit un caractère qui se voit', () => {
    for (let i = 0; i < 40; i += 1) {
      const [caractere] = caracteresDesMascottes([equipe(1, `srv-${i}`, 'unicorn', ZEPH)]).values();
      const gestes = gestesPossibles({ peuple: 'unicorn' }, etatsDuPack(ZEPH));
      expect(gestes.some((g) => g.etat in CARACTERES[caractere])).toBe(true);
    }
  });

  it('il fait revenir ses gestes préférés, sans en ajouter ni en écraser un seul', () => {
    expect(part({ peuple: 'gnome', caractere: 'remuant' }, 'build')).toBeGreaterThan(
      2 * part({ peuple: 'gnome' }, 'build'),
    );
    const situations = [
      ...['gnome', 'unicorn'].flatMap((peuple) => [
        { peuple },
        { peuple, sonTour: true },
        { peuple, ensemble: true },
        { peuple, presDuVoile: true },
        { peuple, attenteLongue: true },
      ]),
      { auCamp: true },
    ];
    for (const caractere of Object.keys(CARACTERES)) {
      for (const situation of situations) {
        const sans = gestesPossibles(situation, etatsDuPack(COMPLET));
        const avec = gestesPossibles({ ...situation, caractere }, etatsDuPack(COMPLET));
        expect(avec.map((g) => g.etat)).toEqual(sans.map((g) => g.etat));
        for (const { etat } of avec)
          expect(part({ ...situation, caractere }, etat)).toBeLessThan(0.7);
      }
    }
  });

  it('l’oiseau garde son répertoire', () => {
    const etats = etatsDuPack(COMPLET);
    expect(gestesPossibles({ oiseau: true, caractere: 'joueur' }, etats)).toEqual(
      gestesPossibles({ oiseau: true }, etats),
    );
  });
});

describe('l’oiseau témoin', () => {
  it('ne joue aucun état de verdict, de vol, ni rien qui désigne un endroit', () => {
    const interdits = [
      ...Object.values(KRAA_ETATS_DU_PACK),
      ...['running', 'walking', 'climb', 'vol'],
      ...['point', 'wave', 'inspect', 'examine', 'forage', 'map_read', 'talk', 'love'],
    ];
    const joues = gestesPossibles({ oiseau: true, sonTour: true }, etatsDuPack(COMPLET));
    expect(joues.map((c) => c.etat)).toEqual(Object.keys(REPERTOIRE_DE_LOISEAU));
    expect(joues.filter((c) => interdits.includes(c.etat))).toEqual([]);
  });
});

describe('durée et rythme', () => {
  it('chaque mascotte a son départ et sa vitesse, à ± 12 %', () => {
    const rythmes = Array.from({ length: 200 }, (_, i) => rythmeDeLaMascotte('28', i));
    for (const { phase, vitesse } of rythmes) {
      expect(phase).toBeGreaterThanOrEqual(0);
      expect(phase).toBeLessThan(1);
      expect(Math.abs(vitesse - 1)).toBeLessThanOrEqual(0.12);
    }
    expect(new Set(rythmes.map((r) => r.phase)).size).toBe(200);
    expect(rythmeDeLaMascotte('28', 3)).toEqual(rythmeDeLaMascotte(28, '3'));
  });

  it('un geste dure un nombre entier de boucles et tient dans le maximum', () => {
    expect(dureeDuGeste(COMPLET, 'map_read')).toBe(4000);
    expect(dureeDuGeste(COMPLET, 'map_read', { maximum: 3000 })).toBe(2000);
    expect(dureeDuGeste(COMPLET, 'examine', { maximum: 1500 })).toBe(1500);
    expect(dureeDuGeste(COMPLET, 'examine', { vitesse: 1.1 })).toBe(1818);
  });
});

describe('pack qui déclare ses gestes réguliers', () => {
  it('les garde, à leur cadence, aux passages de sa mascotte', () => {
    const actions = [
      { state: 'dance', everyMs: 5000, durationMs: 900 },
      { state: 'sleep', everyMs: 60000, durationMs: 3000 },
    ];
    const partition = partitionDuPlateau({ graine: '28', mascottes: mascottes(4) });
    const joues = departsEntre(partition, T0, T0 + HEURES)
      .filter((d) => d.id === 1)
      .map((d) => gesteDuPack(actions, d.t, d.avant)?.state);
    expect(joues.filter((e) => e === 'sleep').length).toBeCloseTo(HEURES / 60000, -1);
    expect(joues.filter((e) => e == null)).toEqual([]);
    expect(gesteDuPack([{ state: 'dance', everyMs: 60000 }], T0 + 9000, T0 + 1000)).toBeNull();
    // Un coffre qui s'ouvre ferait croire à une page trouvée, même déclaré par le pack.
    expect(gesteDuPack([{ state: 'treasure', everyMs: 1000 }], T0 + 9000, T0 + 1000)).toBeNull();
  });
});

describe('contrôle d’un départ', () => {
  const g = (id, debut, fin) => ({ id, debut, fin });
  it('refuse un troisième geste, un départ trop proche, une mascotte qui sort d’un geste', () => {
    expect(peutPartir(10000, 3, [g(1, 5000, 11000), g(2, 7000, 11000)])).toBe(false);
    expect(peutPartir(10000, 3, [g(1, 5000, 11000), g(2, 7000, 9000)])).toBe(true);
    expect(peutPartir(10000, 3, [g(1, 9000, 9500)])).toBe(false);
    expect(peutPartir(10000, 3, [g('3', 5000, 6000)])).toBe(false);
    expect(peutPartir(14000, 3, [g('3', 5000, 6000)])).toBe(true);
  });
});

describe('réactions à l’évènement servi', () => {
  const e = (id, eventType, teamId = 1, payload = {}) => ({ id, eventType, teamId, payload });

  it('une par équipe, la plus récente, et seulement les nouvelles', () => {
    const evenements = [
      e(1, 'page_trouvee'),
      e(4, 'qcm_answer', 1, { correct: true }),
      e(5, 'pas_encore', 2),
      e(6, 'page_tenue', 1),
      e(7, 'dice_roll', 1),
      e(8, 'carnet_complet', null),
    ];
    expect(reactionsNouvelles(evenements, 1).map((r) => [r.teamId, r.evenementId])).toEqual([
      [1, 6],
    ]);
    expect(reactionsNouvelles(evenements, 8)).toEqual([]);
    expect(reactionsNouvelles(null, 0)).toEqual([]);
  });

  it('« pas encore » ne fait réagir personne : le plateau se voit de toute la classe', () => {
    for (let id = 1; id < 60; id += 1) {
      for (const [type, payload] of [
        ['pas_encore', {}],
        ['defi_case_pas_encore', {}],
        ['qcm_answer', { correct: false }],
      ]) {
        expect(reactionsNouvelles([e(id, type, 1, payload)], 0)).toEqual([]);
      }
      const [joie] = reactionsNouvelles([e(id, 'page_trouvee')], 0);
      expect(['happy_jump', 'celebrate', 'eureka']).toContain(joie.etats[0]);
    }
  });
});

describe('états à charger', () => {
  it('ne demande d’avance que ce que le plateau peut jouer', () => {
    const etats = etatsDuPlateau('gnome', [{ state: 'climb' }]);
    expect(etats).toEqual(expect.arrayContaining(['idle', 'walking', 'build', 'eureka', 'climb']));
    for (const absent of ['sad', 'angry', 'treasure', 'dig', 'love', 'examine']) {
      expect(etats).not.toContain(absent);
    }
  });
});
