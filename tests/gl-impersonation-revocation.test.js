'use strict';

/**
 * Révocation d'une prise de contrôle GL.
 *
 * `POST /api/gl/admin/impersonate` vérifie que l'acteur est un staff GL actif — mais
 * seulement au moment où il délivre le jeton. Les requêtes suivantes ne relisaient que
 * l'identité du **joueur** contrôlé : un MJ désactivé, supprimé, ou rétrogradé hors du
 * staff gardait donc le contrôle du compte jusqu'à l'expiration du JWT (90 min à 7 jours),
 * alors que ses propres droits, eux, étaient bien révoqués à la requête suivante.
 *
 * Côté ForetMap, `hydrateAuthFromTokenClaims` revérifie `admin.impersonate` à chaque
 * requête : c'est ce contrat qui est repris ici (audit B6).
 */

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { actorStillMayImpersonate, hydrateGlAuthFromClaims } = require('../lib/auth/glHydration');

const PLAYER_CLAIMS = {
  product: 'gl',
  userType: 'gl_player',
  userId: '42',
  impersonating: true,
  actorUserType: 'gl_admin',
  actorUserId: '9',
  actorRoleSlug: 'gl_mj',
};

/** `queryOne` factice : répond à la lecture de l'acteur puis à celle du joueur. */
function depsWithActor(actorRow) {
  // Le staff GL est un enseignant ForetMap actif porteur de `teacher.access` (CDG-12) ; la
  // ligne factice porte ce lien par défaut, les cas de révocation le retirent.
  const linked = {
    foretmap_user_id: 't9',
    user_is_active: 1,
    token_epoch: 0,
    teacher_access: 1,
    ...actorRow,
  };
  return {
    queryOne: async (sql) => {
      if (/FROM gl_admins/i.test(String(sql))) return linked;
      if (/FROM gl_players/i.test(String(sql))) {
        return { id: 42, class_id: 1, team_id: null, is_active: 1, password_must_reset: 0 };
      }
      return null;
    },
  };
}

describe('actorStillMayImpersonate', () => {
  it('laisse passer une session ordinaire (pas de prise de contrôle)', async () => {
    assert.equal(
      await actorStillMayImpersonate({ userType: 'gl_player' }, depsWithActor(null)),
      true,
    );
  });

  it('accepte un staff GL actif (admin ou mj)', async () => {
    for (const role of ['admin', 'mj', 'MJ']) {
      assert.equal(
        await actorStillMayImpersonate(PLAYER_CLAIMS, depsWithActor({ id: 9, role, is_active: 1 })),
        true,
        `rôle ${role}`,
      );
    }
  });

  it('refuse un acteur désactivé', async () => {
    assert.equal(
      await actorStillMayImpersonate(
        PLAYER_CLAIMS,
        depsWithActor({ id: 9, role: 'mj', is_active: 0 }),
      ),
      false,
    );
  });

  it('refuse un acteur supprimé', async () => {
    assert.equal(await actorStillMayImpersonate(PLAYER_CLAIMS, depsWithActor(null)), false);
  });

  it('refuse un acteur rétrogradé hors du staff', async () => {
    assert.equal(
      await actorStillMayImpersonate(
        PLAYER_CLAIMS,
        depsWithActor({ id: 9, role: 'observateur', is_active: 1 }),
      ),
      false,
    );
  });

  it('refuse des claims d’acteur incomplets ou d’un autre type', async () => {
    assert.equal(
      await actorStillMayImpersonate(
        { ...PLAYER_CLAIMS, actorUserId: null },
        depsWithActor({ id: 9, role: 'mj', is_active: 1 }),
      ),
      false,
    );
    assert.equal(
      await actorStillMayImpersonate(
        { ...PLAYER_CLAIMS, actorUserType: 'teacher' },
        depsWithActor({ id: 9, role: 'mj', is_active: 1 }),
      ),
      false,
    );
  });
});

describe('hydrateGlAuthFromClaims — prise de contrôle', () => {
  it('hydrate normalement tant que l’acteur reste un staff actif', async () => {
    const auth = await hydrateGlAuthFromClaims(
      PLAYER_CLAIMS,
      depsWithActor({ id: 9, role: 'mj', is_active: 1 }),
    );
    assert.ok(auth, 'auth attendue');
    assert.equal(auth.userType, 'gl_player');
    assert.equal(auth.impersonating, true);
    assert.equal(auth.impersonatedBy.userId, '9');
  });

  it('rend null dès que l’acteur est désactivé (session coupée à la requête suivante)', async () => {
    const auth = await hydrateGlAuthFromClaims(
      PLAYER_CLAIMS,
      depsWithActor({ id: 9, role: 'mj', is_active: 0 }),
    );
    assert.equal(auth, null);
  });

  it('rend null dès que le mot de passe de l’acteur a changé', async () => {
    const auth = await hydrateGlAuthFromClaims(
      { ...PLAYER_CLAIMS, actorTokenEpoch: 0 },
      depsWithActor({ id: 9, role: 'mj', is_active: 1, token_epoch: 3 }),
    );
    assert.equal(auth, null);
  });

  it('n’affecte pas une session de joueur ordinaire', async () => {
    const auth = await hydrateGlAuthFromClaims(
      { product: 'gl', userType: 'gl_player', userId: '42' },
      depsWithActor(null),
    );
    assert.ok(auth, 'auth attendue');
    assert.equal(auth.impersonating, undefined);
  });
});

describe('actorStillMayImpersonate — compte enseignant lié (CDG-12)', () => {
  it('refuse un acteur dont l’époque de jeton a changé (mot de passe modifié)', async () => {
    assert.equal(
      await actorStillMayImpersonate(
        { ...PLAYER_CLAIMS, actorTokenEpoch: 0 },
        depsWithActor({ id: 9, role: 'mj', is_active: 1, token_epoch: 2 }),
      ),
      false,
    );
    assert.equal(
      await actorStillMayImpersonate(
        { ...PLAYER_CLAIMS, actorTokenEpoch: 2 },
        depsWithActor({ id: 9, role: 'mj', is_active: 1, token_epoch: 2 }),
      ),
      true,
    );
  });

  it('refuse un acteur dont l’enseignant est désactivé ou privé de teacher.access', async () => {
    assert.equal(
      await actorStillMayImpersonate(
        PLAYER_CLAIMS,
        depsWithActor({ id: 9, role: 'mj', is_active: 1, user_is_active: 0 }),
      ),
      false,
    );
    assert.equal(
      await actorStillMayImpersonate(
        PLAYER_CLAIMS,
        depsWithActor({ id: 9, role: 'mj', is_active: 1, teacher_access: null }),
      ),
      false,
    );
  });
});

describe('actorStillMayImpersonate — compte d’émission de l’acteur (A21, audit du 02/12/2026)', () => {
  const actorRow = { id: 9, role: 'mj', is_active: 1 };

  it('`actorStaffUserId` égal au lien actuel → accepté', async () => {
    assert.equal(
      await actorStillMayImpersonate(
        { ...PLAYER_CLAIMS, actorStaffUserId: 't9' },
        depsWithActor(actorRow),
      ),
      true,
    );
  });

  it('`actorStaffUserId` différent du lien actuel (reprise) ou ligne détachée → refusé', async () => {
    assert.equal(
      await actorStillMayImpersonate(
        { ...PLAYER_CLAIMS, actorStaffUserId: 't8' },
        depsWithActor(actorRow),
      ),
      false,
    );
    assert.equal(
      await actorStillMayImpersonate(
        { ...PLAYER_CLAIMS, actorStaffUserId: 't9' },
        depsWithActor({ ...actorRow, foretmap_user_id: null, user_is_active: null }),
      ),
      false,
    );
  });

  it('`actorStaffUserId: null` → accepté sur une ligne sans lien, refusé sur une ligne liée', async () => {
    assert.equal(
      await actorStillMayImpersonate(
        { ...PLAYER_CLAIMS, actorStaffUserId: null },
        depsWithActor({ ...actorRow, foretmap_user_id: null, user_is_active: null }),
      ),
      true,
    );
    assert.equal(
      await actorStillMayImpersonate(
        { ...PLAYER_CLAIMS, actorStaffUserId: null },
        depsWithActor(actorRow),
      ),
      false,
    );
  });

  it('`actorStaffUserId` absent (jeton ancien) → ligne liée à époque égale, ou sans lien', async () => {
    assert.equal(await actorStillMayImpersonate(PLAYER_CLAIMS, depsWithActor(actorRow)), true);
    assert.equal(
      await actorStillMayImpersonate(
        PLAYER_CLAIMS,
        depsWithActor({ ...actorRow, foretmap_user_id: null, user_is_active: null }),
      ),
      true,
    );
  });
});
