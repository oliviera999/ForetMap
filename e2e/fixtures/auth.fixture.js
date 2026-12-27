const { expect } = require('@playwright/test');

/**
 * Création des comptes élèves e2e — par l'API d'administration, comme en production.
 *
 * En production `ui.auth.allow_register` vaut `false` : le bouton « Créer un compte » n'existe
 * pas, et les comptes naissent d'un import de liste de classe fait par un enseignant
 * (`POST /api/students/import`). Tant que les fixtures passaient par le formulaire public, la
 * suite e2e vérifiait une configuration que personne ne sert — et échouait en cascade dès
 * qu'on la lançait sur une base réelle (audit `AUDIT_CHARGE_VOLUMETRIE_REELLE_2026-09-17.md` § 7).
 *
 * `e2e/global-setup.js` force donc le réglage à `false` pour toute la suite, et le formulaire
 * public garde sa couverture dans son unique spec dédiée (`auth-registration.spec.js`), qui
 * l'ouvre puis le referme.
 */

/** Groupe accordant l'accès n3beur, partagé par tous les comptes e2e (créé une fois). */
const E2E_N3BEUR_GROUP_SLUG = 'e2e-n3beur';
const E2E_N3BEUR_GROUP_NAME = 'E2E n3beur';

/** Colonnes du modèle d'import élèves (`lib/studentRouteHelpers.js`, `TEMPLATE_COLUMNS`). */
const IMPORT_COLUMNS = [
  'Rôle',
  'Prénom',
  'Nom',
  'Mot de passe',
  'Groupes (noms/slugs | chemin Parent>Enfant)',
  'Pseudo (optionnel)',
  'Email (optionnel)',
  'Description (optionnel)',
];

function csvCell(value) {
  const s = String(value ?? '');
  return s.includes(';') || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s;
}

async function loginAsTeacherAdminApi(page) {
  const teacherEmail = process.env.TEACHER_ADMIN_EMAIL || 'admin.test@foretmap.local';
  const teacherPassword = process.env.TEACHER_ADMIN_PASSWORD || 'admin1234';
  const loginResp = await page.request.post('/api/auth/login', {
    data: { identifier: teacherEmail, password: teacherPassword },
  });
  if (!loginResp.ok()) {
    const snippet = await loginResp.text().catch(() => '');
    throw new Error(
      `Connexion admin e2e impossible (HTTP ${loginResp.status()}). ${snippet.slice(0, 200)}`,
    );
  }
  const loginBody = await loginResp.json();
  const token = loginBody?.authToken;
  if (!token) throw new Error('Connexion admin e2e : authToken absent');
  return token;
}

/** Identifiant du profil « n3beur novice », que le groupe e2e confère à ses membres. */
async function fetchNoviceRoleId(page, headers) {
  const resp = await page.request.get('/api/rbac/profiles', { headers });
  if (!resp.ok()) {
    const snippet = await resp.text().catch(() => '');
    throw new Error(
      `Lecture des profils e2e impossible (HTTP ${resp.status()}). ${snippet.slice(0, 200)}`,
    );
  }
  const body = await resp.json().catch(() => ({}));
  const novice = (body?.roles || []).find((r) => String(r.slug || '') === 'eleve_novice');
  if (!novice?.id) throw new Error('Profil eleve_novice introuvable pour le groupe e2e.');
  return novice.id;
}

/**
 * Groupe n3beur partagé : réutilisé s'il existe déjà (la suite tourne sur une base persistante).
 * Il confère « n3beur novice » à ses membres (politique « le plus élevé l'emporte ») ; un groupe
 * déjà présent sans ce profil par défaut (base antérieure) est réaligné.
 */
async function ensureE2eN3beurGroup(page, token) {
  const headers = { Authorization: `Bearer ${token}` };
  const noviceRoleId = await fetchNoviceRoleId(page, headers);
  const listResp = await page.request.get('/api/groups/options', { headers });
  if (listResp.ok()) {
    const body = await listResp.json().catch(() => ({}));
    const found = (body?.groups || []).find(
      (g) => String(g.slug || '').toLowerCase() === E2E_N3BEUR_GROUP_SLUG,
    );
    if (found) {
      const patchResp = await page.request.patch(`/api/groups/${encodeURIComponent(found.id)}`, {
        headers,
        data: { default_role_id: noviceRoleId },
      });
      if (!patchResp.ok()) {
        const snippet = await patchResp.text().catch(() => '');
        throw new Error(
          `Profil par défaut du groupe e2e impossible (HTTP ${patchResp.status()}). ${snippet.slice(0, 200)}`,
        );
      }
      return found;
    }
  }
  const groupResp = await page.request.post('/api/groups', {
    headers,
    data: {
      name: E2E_N3BEUR_GROUP_NAME,
      slug: E2E_N3BEUR_GROUP_SLUG,
      kind: 'class',
      default_role_id: noviceRoleId,
    },
  });
  if (!groupResp.ok()) {
    const snippet = await groupResp.text().catch(() => '');
    throw new Error(
      `Création groupe e2e impossible (HTTP ${groupResp.status()}). ${snippet.slice(0, 200)}`,
    );
  }
  return groupResp.json();
}

/**
 * Crée un compte élève par l'import d'administration et le rattache au groupe n3beur.
 * Le rattachement recalcule le profil effectif (`lib/effectiveRole.js`) : le visiteur importé
 * reçoit le profil conféré par le groupe, donc pas de reconnexion à vide.
 */
async function createStudentViaAdminImport(page, profile) {
  const token = await loginAsTeacherAdminApi(page);
  await ensureE2eN3beurGroup(page, token);

  const row = [
    'visiteur',
    profile.firstName,
    profile.lastName,
    profile.password,
    E2E_N3BEUR_GROUP_SLUG,
    profile.pseudo || '',
    profile.email || '',
    'Compte e2e (import administration).',
  ];
  const csv = `${IMPORT_COLUMNS.map(csvCell).join(';')}\r\n${row.map(csvCell).join(';')}\r\n`;

  const importResp = await page.request.post('/api/students/import', {
    headers: { Authorization: `Bearer ${token}` },
    data: {
      fileName: 'e2e-eleves.csv',
      fileDataBase64: Buffer.from(csv, 'utf8').toString('base64'),
    },
  });
  if (!importResp.ok()) {
    const snippet = await importResp.text().catch(() => '');
    throw new Error(
      `Import élève e2e refusé (HTTP ${importResp.status()}). ${snippet.slice(0, 240)}`,
    );
  }
  const { report } = await importResp.json();
  if (report?.totals?.created !== 1) {
    throw new Error(
      `Import élève e2e sans création (créés=${report?.totals?.created}). ` +
        `Erreurs: ${JSON.stringify(report?.errors || []).slice(0, 240)}`,
    );
  }
  return profile;
}

function buildE2eStudentProfile({ withPseudo = false } = {}) {
  const nonce = `${Date.now()}-${Math.floor(Math.random() * 1e9)}`;
  const safeNonce = String(nonce).replace(/[^a-zA-Z0-9]/g, '_');
  return {
    firstName: `E2E${nonce}`,
    lastName: 'Eleve',
    password: '12345678',
    pseudo: withPseudo ? `e2e_${safeNonce}` : '',
    email: `e2e_${safeNonce}@example.com`,
  };
}

async function loginAsNewStudent(page) {
  const profile = await createStudentViaAdminImport(page, buildE2eStudentProfile());
  await page.goto('/');
  await markAllDiscoveryToursSeen(page);
  await loginByIdentifier(page, profile.email, profile.password);
  return profile;
}

async function createStudentWithProfileViaAdmin(page) {
  const profile = await createStudentViaAdminImport(
    page,
    buildE2eStudentProfile({ withPseudo: true }),
  );
  await page.goto('/');
  await markAllDiscoveryToursSeen(page);
  await loginByIdentifier(page, profile.email, profile.password);
  await dismissProfilePromotionModalIfPresent(page);
  return profile;
}

async function logoutToAuth(page) {
  await page.getByRole('button', { name: /Déconnexion/ }).click();
  // « Se connecter » est toujours là ; l'onglet « Connexion » n'existe que si l'inscription
  // est ouverte (accueil à deux portes, audit UI/UX du 19/11/2026, U3).
  // La déconnexion peut demander confirmation (« mode borne » qui efface le stockage du site,
  // ou action hors ligne en attente) : on l'accepte si le dialogue paraît. Attente bornée
  // (T9, audit G&L du 03/12 : sans borne, le test restait suspendu jusqu'à son délai de 10 min).
  // `exact: true` sur les deux noms : sans lui, « Se connecter » attrape « Se déconnecter ».
  const loginButton = page.getByRole('button', { name: 'Se connecter', exact: true });
  const confirmDialog = page.getByRole('dialog', { name: 'Confirmation' });
  await expect(loginButton.or(confirmDialog)).toBeVisible({ timeout: 15_000 });
  if (await confirmDialog.isVisible().catch(() => false)) {
    await confirmDialog.getByRole('button', { name: 'Se déconnecter', exact: true }).click();
  }
  await loginButton.waitFor({ state: 'visible', timeout: 15_000 });
  await page
    .waitForFunction(
      () => !localStorage.getItem('foretmap_session') && !localStorage.getItem('foretmap_student'),
      null,
      { timeout: 15_000 },
    )
    .catch(() => {});
}

/**
 * La modale « nouveau palier » (progression auto) est au-dessus de la carte et bloque les clics e2e.
 */
async function dismissProfilePromotionModalIfPresent(page) {
  const cta = page.locator('.profile-promo-card__cta');
  if (await cta.isVisible({ timeout: 1200 }).catch(() => false)) {
    await cta.click();
    await cta.waitFor({ state: 'detached', timeout: 8000 }).catch(() => {});
  }
}

/** Clés d'onglets du tour de découverte (`foretmap_discovery_seen_v1`). */
const DISCOVERY_TOUR_TAB_KEYS = [
  'welcome',
  'map',
  'tasks',
  'plants',
  'visit',
  'stats',
  'quiz',
  'glossary',
  'foodweb',
  'notebook',
  'forum',
  'tuto',
  'profiles',
  'settings',
  'fresque',
];

async function markAllDiscoveryToursSeen(page) {
  await page.evaluate((keys) => {
    try {
      const seen = {};
      for (const key of keys) seen[key] = true;
      localStorage.setItem('foretmap_discovery_seen_v1', JSON.stringify(seen));
    } catch (_) {
      /* ignore */
    }
  }, DISCOVERY_TOUR_TAB_KEYS);
}

/** Ferme le coach mark s'il recouvre la page (PIN, carte, modales). */
async function dismissDiscoveryTourIfPresent(page) {
  const tour = page.locator('.discovery-tour');
  for (let i = 0; i < 8; i += 1) {
    if (!(await tour.isVisible({ timeout: 800 }).catch(() => false))) return;
    const skip = tour.getByRole('button', { name: /Passer|Fermer/i }).first();
    const next = tour.getByRole('button', { name: /Suivant|Terminer/i }).first();
    if (await skip.isVisible().catch(() => false)) {
      await skip.click();
    } else if (await next.isVisible().catch(() => false)) {
      await next.click();
    } else {
      await page.keyboard.press('Escape').catch(() => {});
    }
    await tour.waitFor({ state: 'hidden', timeout: 4000 }).catch(() => {});
  }
}

async function loginByIdentifier(page, identifier, password) {
  await page.getByLabel('Identifiant (pseudo ou email)').fill(identifier);
  await page.getByLabel('Mot de passe').fill(password);
  const loginResp = page.waitForResponse(
    (r) => r.url().includes('/api/auth/login') && r.request().method() === 'POST',
    { timeout: 90_000 },
  );
  await page.getByRole('button', { name: 'Se connecter' }).click();
  const resp = await loginResp;
  if (!resp.ok()) {
    const snippet = await resp.text().catch(() => '');
    throw new Error(`Connexion refusée (HTTP ${resp.status()}). ${snippet.slice(0, 240)}`);
  }
  const body = await resp.json().catch(() => ({}));
  const perms = Array.isArray(body?.auth?.permissions) ? body.auth.permissions : [];
  const roleSlug = String(body?.auth?.roleSlug || '').toLowerCase();
  const hasTaskPerms = perms.includes('tasks.assign_self') || perms.includes('tasks.unassign_self');
  const hasTeacherAccess = perms.includes('teacher.access');
  const okStudentRole = roleSlug && roleSlug !== 'visiteur';
  if (!hasTaskPerms && !hasTeacherAccess && !okStudentRole) {
    throw new Error(`Connexion sans droits tâches (role=${roleSlug || 'inconnu'}).`);
  }
  if (!body?.authToken) {
    throw new Error('Connexion : authToken absent dans la réponse serveur.');
  }
  await page
    .getByRole('button', { name: /Déconnexion/ })
    .waitFor({ state: 'visible', timeout: 60_000 });
  await page.waitForFunction(
    (expectedToken) => {
      try {
        const raw = localStorage.getItem('foretmap_session');
        if (!raw) return false;
        const session = JSON.parse(raw);
        if (session?.token !== expectedToken) return false;
        const b64 = String(expectedToken).split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
        const pad = '='.repeat((4 - (b64.length % 4)) % 4);
        const claims = JSON.parse(atob(b64 + pad));
        return claims.elevated !== true;
      } catch (_) {
        return false;
      }
    },
    body.authToken,
    { timeout: 45_000 },
  );
  await page.evaluate(() => {
    try {
      const raw = localStorage.getItem('foretmap_student');
      if (!raw) return;
      const student = JSON.parse(raw);
      if (!student || typeof student !== 'object') return;
      delete student.elevationStudentToken;
      localStorage.setItem('foretmap_student', JSON.stringify(student));
    } catch (_) {
      /* ignore */
    }
  });
  await syncStudentSessionToken(page);
  await markAllDiscoveryToursSeen(page);
  await dismissProfilePromotionModalIfPresent(page);
  await dismissDiscoveryTourIfPresent(page);
}

/**
 * Passe l'application en « mode professeur ». L'élévation par PIN a été supprimée : on se connecte
 * désormais avec un vrai compte professeur (admin de test) via la modale « Connexion professeur »
 * ouverte par le bouton 🔑 de l'en-tête. La signature reste stable (2ᵉ/3ᵉ arguments ignorés) pour
 * ne pas toucher les nombreux specs appelants.
 */
async function enableTeacherMode(page, _legacyPin, _legacyOptions = {}) {
  const teacherEmail = process.env.TEACHER_ADMIN_EMAIL || 'admin.test@foretmap.local';
  const teacherPassword = process.env.TEACHER_ADMIN_PASSWORD || 'admin1234';
  await dismissProfilePromotionModalIfPresent(page);
  await dismissDiscoveryTourIfPresent(page);
  await page.locator('header').waitFor({ state: 'visible', timeout: 25_000 });

  // Déjà en session professeur (JWT teacher.access) : rien à faire.
  const alreadyTeacher = await page.evaluate(() => {
    try {
      const raw = localStorage.getItem('foretmap_session') || '';
      const token = raw ? JSON.parse(raw)?.token : null;
      if (!token || String(token).split('.').length < 2) return false;
      const b64 = String(token).split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      const pad = '='.repeat((4 - (b64.length % 4)) % 4);
      const json = JSON.parse(atob(b64 + pad));
      return Array.isArray(json.permissions) && json.permissions.includes('teacher.access');
    } catch (_) {
      return false;
    }
  });
  if (!alreadyTeacher) {
    const loginBtn = page
      .locator('header button.lock-btn[aria-label="Connexion professeur"]')
      .first();
    await loginBtn.waitFor({ state: 'attached', timeout: 25_000 });
    await loginBtn.scrollIntoViewIfNeeded().catch(() => {});
    await loginBtn.evaluate((el) => el.click());
    await page.locator('.pin-card').waitFor({ state: 'visible', timeout: 25_000 });
    const pinCard = page.locator('.pin-card');
    await pinCard.getByLabel('Email n3boss').fill(teacherEmail);
    await pinCard.getByRole('textbox', { name: 'Mot de passe', exact: true }).fill(teacherPassword);
    const [loginResp] = await Promise.all([
      page.waitForResponse(
        (r) => r.url().includes('/api/auth/login') && r.request().method() === 'POST',
        { timeout: 90_000 },
      ),
      page
        .locator('.pin-card')
        .getByRole('button', { name: 'Se connecter' })
        .click({ force: true }),
    ]);
    if (!loginResp.ok()) {
      const snippet = await loginResp.text().catch(() => '');
      throw new Error(
        `Connexion professeur e2e refusée (HTTP ${loginResp.status()}). Vérifier TEACHER_ADMIN_EMAIL / TEACHER_ADMIN_PASSWORD. ${snippet.slice(0, 240)}`,
      );
    }
    await page
      .locator('.pin-card')
      .waitFor({ state: 'detached', timeout: 30_000 })
      .catch(() => {});
  }

  await dismissProfilePromotionModalIfPresent(page);
  // Attendre un JWT professeur en stockage (teacher.access).
  await page.waitForFunction(
    () => {
      try {
        const raw = localStorage.getItem('foretmap_session') || '';
        const token = raw ? JSON.parse(raw)?.token : null;
        if (!token || String(token).split('.').length < 2) return false;
        const b64 = String(token).split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
        const pad = '='.repeat((4 - (b64.length % 4)) % 4);
        const json = JSON.parse(atob(b64 + pad));
        return Array.isArray(json.permissions) && json.permissions.includes('teacher.access');
      } catch (_) {
        return false;
      }
    },
    null,
    { timeout: 90_000 },
  );
  await dismissProfilePromotionModalIfPresent(page);
  await dismissDiscoveryTourIfPresent(page);
  // `.first()` : la navigation prof porte DEUX barres depuis les 3 pôles (`teacher-nav__poles`
  // et `top-tabs--secondary`), et le mode strict de Playwright refuse un locator ambigu.
  // `clickTasksTab` filtrait déjà de la sorte ; ce point-ci avait été oublié.
  await page
    .locator('.teacher-main .top-tabs')
    .first()
    .waitFor({ state: 'attached', timeout: 45_000 });
  await page
    .locator('.teacher-main .loader')
    .waitFor({ state: 'hidden', timeout: 90_000 })
    .catch(() => {});
}

/**
 * Quitte le « mode professeur » et **rend la session élève**.
 *
 * Il n'y a plus de désélévation (session unique) : `enableTeacherMode` remplace la session
 * élève par celle du compte admin, et en sortir passe par une déconnexion. Les specs
 * appelantes, elles, enchaînent toutes sur un geste d'élève (onglet Tâches, carte de visite) —
 * leur rendre l'écran d'authentification les fait expirer sur un bouton qui n'existe pas pour
 * un visiteur anonyme. Passer le profil rendu par `loginAsNewStudent` reconnecte donc l'élève.
 *
 * Sans profil, le comportement historique est conservé : déconnexion seule.
 *
 * @param {import('@playwright/test').Page} page
 * @param {{ email: string, password: string } | null} [student] profil à reconnecter
 */
async function disableTeacherMode(page, student = null) {
  if (page.isClosed()) {
    throw new Error('Page fermée avant disableTeacherMode');
  }
  await logoutToAuth(page).catch(() => {});
  if (student?.email && student?.password) {
    await page.goto('/');
    await markAllDiscoveryToursSeen(page);
    await loginByIdentifier(page, student.email, student.password);
  }
}

/** Réaligne token + profil élève après désélévation (JWT / localStorage / droits tâches). */
async function syncStudentSessionToken(page) {
  const sync = await page.evaluate(async () => {
    const decodeJwt = (token) => {
      try {
        const b64 = String(token).split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
        const pad = '='.repeat((4 - (b64.length % 4)) % 4);
        return JSON.parse(atob(b64 + pad));
      } catch (_) {
        return null;
      }
    };
    const readStudent = () => {
      try {
        return JSON.parse(localStorage.getItem('foretmap_student') || 'null');
      } catch (_) {
        return null;
      }
    };
    const readSession = () => {
      try {
        return JSON.parse(localStorage.getItem('foretmap_session') || 'null');
      } catch (_) {
        return null;
      }
    };
    const session = readSession();
    let token = session?.token || null;
    const student = readStudent() || session?.student || null;
    if (!token && student?.authToken) token = student.authToken;
    if (!token) return { ok: false, reason: 'token absent' };
    let claims = decodeJwt(token);
    if (claims?.elevated === true) {
      const fallback =
        (typeof student?.elevationStudentToken === 'string' &&
          student.elevationStudentToken.trim()) ||
        (typeof student?.authToken === 'string' && student.authToken.trim()) ||
        null;
      if (fallback && decodeJwt(fallback)?.elevated !== true) {
        token = fallback;
        claims = decodeJwt(token);
      }
    }
    const me = await fetch('/api/auth/me', { headers: { Authorization: `Bearer ${token}` } });
    if (!me.ok) return { ok: false, reason: 'auth/me refusé', status: me.status };
    const meBody = await me.json().catch(() => ({}));
    const finalToken = meBody?.refreshedToken || token;
    const mergedStudent = {
      ...(student && typeof student === 'object' ? student : {}),
      auth: meBody?.auth || student?.auth || null,
    };
    delete mergedStudent.elevationStudentToken;
    // Clé unique (audit RGPD S-5) : le jeton ne vit que dans `foretmap_session.token`.
    delete mergedStudent.authToken;
    const nextSession = {
      ...(session && typeof session === 'object' ? session : {}),
      token: finalToken,
      student: mergedStudent,
      user: {
        id: mergedStudent.auth?.canonicalUserId || mergedStudent.id || session?.user?.id || null,
        userType: 'student',
        displayName:
          mergedStudent.pseudo ||
          `${mergedStudent.first_name || ''} ${mergedStudent.last_name || ''}`.trim() ||
          session?.user?.displayName ||
          'Utilisateur',
        email: mergedStudent.email || session?.user?.email || null,
        avatar_path:
          mergedStudent.avatar_path ??
          mergedStudent.avatarPath ??
          session?.user?.avatar_path ??
          null,
      },
    };
    localStorage.setItem('foretmap_session', JSON.stringify(nextSession));
    const perms = Array.isArray(meBody?.auth?.permissions) ? meBody.auth.permissions : [];
    const roleSlug = String(meBody?.auth?.roleSlug || claims?.roleSlug || '').toLowerCase();
    const finalClaims = decodeJwt(finalToken);
    if (finalClaims?.elevated === true) {
      return {
        ok: false,
        reason: 'token encore élevé',
        roleSlug,
        permissions: perms.filter((p) => p.startsWith('tasks.')),
      };
    }
    if (roleSlug === 'visiteur') {
      return {
        ok: false,
        reason: 'role visiteur',
        roleSlug,
        permissions: perms.filter((p) => p.startsWith('tasks.')),
      };
    }
    return {
      ok: perms.includes('tasks.assign_self') || perms.includes('tasks.unassign_self'),
      roleSlug: meBody?.auth?.roleSlug || null,
      permissions: perms.filter((p) => p.startsWith('tasks.')),
    };
  });
  if (!sync?.ok) {
    throw new Error(`Session élève non prête pour les tâches (${JSON.stringify(sync)}).`);
  }
}

/**
 * Affecte l’élève courant à une tâche (JWT professeur).
 * Après `enableTeacherMode`, la session élève a disparu du localStorage : passer le profil
 * renvoyé par `loginAsNewStudent` (firstName / lastName / email) pour le retrouver via l’API.
 */
async function assignStudentToTaskAsTeacher(page, taskId, studentHint = null) {
  const result = await page.evaluate(
    async ({ id, hint }) => {
      const pickToken = () => {
        const elevated = localStorage.getItem('foretmap_teacher_token');
        if (elevated) return elevated;
        try {
          const session = JSON.parse(localStorage.getItem('foretmap_session') || 'null');
          return session?.token || null;
        } catch (_) {
          return null;
        }
      };
      let student = null;
      try {
        student = JSON.parse(localStorage.getItem('foretmap_session') || 'null')?.student || null;
      } catch (_) {
        student = null;
      }
      const token = pickToken();
      if (!token) {
        return { ok: false, status: 0, error: 'jeton professeur absent' };
      }
      const firstName = student?.first_name || hint?.first_name || hint?.firstName || '';
      const lastName = student?.last_name || hint?.last_name || hint?.lastName || '';
      let studentId = student?.id || hint?.id || null;
      if (!studentId && (hint?.email || firstName)) {
        // Pas de GET /api/students générique : la liste d’affectation porte id + noms.
        const listResp = await fetch('/api/tasks/assignable-students', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (listResp.ok) {
          const body = await listResp.json().catch(() => null);
          const rows = Array.isArray(body) ? body : body?.students || [];
          const emailHint = String(hint?.email || '').toLowerCase();
          const match = rows.find(
            (s) =>
              (emailHint && String(s.email || '').toLowerCase() === emailHint) ||
              (firstName &&
                lastName &&
                String(s.first_name || '') === firstName &&
                String(s.last_name || '') === lastName),
          );
          if (match?.id) studentId = match.id;
        }
      }
      if (!studentId || !firstName) {
        return {
          ok: false,
          status: 0,
          error: 'session prof/élève incomplète pour affectation',
        };
      }
      const r = await fetch(`/api/tasks/${id}/assign`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          firstName,
          lastName,
          studentId,
        }),
      });
      const text = await r.text();
      return { ok: r.ok, status: r.status, error: text.slice(0, 240) };
    },
    { id: taskId, hint: studentHint },
  );
  if (!result.ok) {
    throw new Error(
      `Affectation prof→élève refusée (HTTP ${result.status}). ${result.error || ''}`,
    );
  }
}

/** Attend qu'une tâche assignée soit visible côté élève (GET /api/tasks). */
async function waitForStudentAssignedTask(page, taskTitle) {
  await syncStudentSessionToken(page);
  await expect
    .poll(
      async () => {
        const result = await page.evaluate(async (title) => {
          const readToken = () => {
            try {
              const session = JSON.parse(localStorage.getItem('foretmap_session') || 'null');
              if (session?.user?.userType === 'student' && session?.token) return session.token;
            } catch (_) {
              /* ignore */
            }
            try {
              const student = JSON.parse(localStorage.getItem('foretmap_student') || 'null');
              return student?.authToken || null;
            } catch (_) {
              return null;
            }
          };
          const token = readToken();
          if (!token) return false;
          // Enveloppe paginée `{ items, hasMore, … }` depuis l'audit du 26/11 (P1), 200 tâches par
          // page : sur une base qui en accumule (après `npm test`), la tâche de l'élève peut être
          // au-delà de la première page. On les parcourt toutes (tableau nu accepté aussi).
          for (let offset = 0, garde = 0; garde < 50; garde += 1) {
            const r = await fetch(`/api/tasks?limit=500&offset=${offset}`, {
              headers: { Authorization: `Bearer ${token}` },
            });
            if (!r.ok) return false;
            const body = await r.json().catch(() => []);
            const tasks = Array.isArray(body) ? body : body?.items;
            if (!Array.isArray(tasks)) return false;
            if (tasks.some((t) => String(t?.title || '').includes(title))) return true;
            if (Array.isArray(body) || !body.hasMore || tasks.length === 0) return false;
            offset += tasks.length;
          }
          return false;
        }, taskTitle);
        return result;
      },
      { timeout: 60_000 },
    )
    .toBe(true);
}

/** Vue tâches prof (split desktop ou onglet Tâches seul). */
function teacherTasksViewLocator(page) {
  return page.locator(
    '.teacher-main .tasks-view, .teacher-main .desktop-split-pane--tasks .tasks-view',
  );
}

function teacherNewTaskButton(page) {
  return teacherTasksViewLocator(page)
    .locator('button')
    .filter({ hasText: /Nouvelle tâche/ })
    .first();
}

async function waitForTeacherMapReady(page) {
  await dismissProfilePromotionModalIfPresent(page);
  await dismissDiscoveryTourIfPresent(page);
  await page.locator('img[alt^="Plan "]').first().waitFor({ state: 'visible', timeout: 45_000 });
  await page
    .locator('.map-view-root .loader')
    .first()
    .waitFor({ state: 'hidden', timeout: 90_000 })
    .catch(() => {});
  await page
    .waitForResponse(
      (r) => r.url().includes('/api/zones') && r.request().method() === 'GET' && r.ok(),
      { timeout: 45_000 },
    )
    .catch(() => {});
  await page
    .locator('.map-zone-hit')
    .first()
    .waitFor({ state: 'attached', timeout: 45_000 })
    .catch(() => {});
}

/** Le premier `.map-zone-hit` peut être sous un repère : le clic ouvre la mauvaise modale. */
async function openFirstZoneModalFromMap(page) {
  await waitForTeacherMapReady(page);
  const errBanner = page.getByText('Une erreur s’est produite.');
  const zoneDlg = page.getByRole('dialog', { name: /^Zone / });
  const maxAttempts = 24;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    if (await errBanner.isVisible().catch(() => false)) {
      throw new Error('Application en erreur (ErrorBoundary) sur la carte');
    }
    const count = await page.locator('.map-zone-hit').count();
    if (count === 0) break;
    const idx = attempt % count;
    const hit = page.locator('.map-zone-hit').nth(idx);
    const poly = hit.locator('polygon').first();
    if (await poly.count()) {
      await poly.click({ force: true, timeout: 10_000 });
    } else {
      await hit.click({ force: true, timeout: 10_000 });
    }
    if (!(await zoneDlg.isVisible().catch(() => false))) {
      await hit.evaluate((el) => {
        el.dispatchEvent(
          new MouseEvent('click', { bubbles: true, cancelable: true, view: window }),
        );
      });
    }
    if (
      await zoneDlg
        .waitFor({ state: 'visible', timeout: 2_500 })
        .then(() => true)
        .catch(() => false)
    ) {
      return;
    }
    await page.keyboard.press('Escape');
    const close = page.locator('.modal-close').first();
    if (await close.isVisible({ timeout: 400 }).catch(() => false)) await close.click();
  }
  throw new Error('Aucune modale zone ouverte depuis la carte');
}

/**
 * Ouvre la fiche d'une zone **nommée** depuis la carte prof.
 *
 * Cliquer le bouton accessible qui porte le nom de la zone n'ouvre pas la fiche : la cible
 * cliquable est le `polygon` du `.map-zone-hit`, et il faut parfois retomber sur un `MouseEvent`
 * distribué à la main — c'est déjà ce que fait `openFirstZoneModalFromMap`, qui ne savait pas
 * viser une zone précise. `teacher-zone-contour-edit` cliquait le bouton et attendait en vain.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} zoneName nom exact de la zone
 */
async function openZoneModalByName(page, zoneName) {
  await waitForTeacherMapReady(page);
  const zoneDlg = page.getByRole('dialog', {
    name: new RegExp(`^Zone ${escapeForRegExp(zoneName)}`),
  });
  // Le `<g class="map-zone-hit">` **est** le bouton : rôle, `aria-label` et `onKeyDown` sont
  // portés par le groupe lui-même (`ZonePolygonsLayer.jsx`), pas par un enfant. D'où deux
  // pièges : un `filter({ has: … })` ne trouve rien, et un clic « forcé » vise le centre de la
  // boîte englobante du groupe — qui, pour un polygone, peut tomber hors de la forme ou sur une
  // zone voisine. `Enter` sur le groupe focalisé passe outre tout le test de survol.
  const zoneButton = page.getByRole('button', { name: zoneName, exact: true }).first();
  await zoneButton.waitFor({ state: 'attached', timeout: 20_000 });
  for (let attempt = 0; attempt < 3; attempt += 1) {
    await zoneButton.focus().catch(() => {});
    await zoneButton.press('Enter').catch(() => {});
    if (
      await zoneDlg
        .waitFor({ state: 'visible', timeout: 3_000 })
        .then(() => true)
        .catch(() => false)
    ) {
      return zoneDlg;
    }
    await zoneButton.locator('polygon').first().click({ force: true, timeout: 5_000 });
    if (
      await zoneDlg
        .waitFor({ state: 'visible', timeout: 3_000 })
        .then(() => true)
        .catch(() => false)
    ) {
      return zoneDlg;
    }
    await page.keyboard.press('Escape');
  }
  throw new Error(`Fiche de la zone « ${zoneName} » non ouverte depuis la carte`);
}

/** Échappe une chaîne destinée à une `RegExp` (noms de zones e2e horodatés). */
function escapeForRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Réinitialise les filtres liste tâches (évite les listes vides e2e après vue élève + filtres carte/statut). */
async function resetTaskFiltersInTasksView(page) {
  let openedFiltersSheet = false;
  try {
    // Écran compact : les champs vivent dans la feuille de filtres, à ouvrir d'abord.
    const filtersToggle = page.locator('.task-filters-toggle');
    if (
      (await page.locator('.task-filters select').count()) === 0 &&
      (await filtersToggle.isVisible({ timeout: 400 }).catch(() => false))
    ) {
      await filtersToggle.click().catch(() => {});
      openedFiltersSheet = await page
        .locator('.task-filters-sheet')
        .isVisible({ timeout: 1000 })
        .catch(() => false);
    }
    const filters = page.locator('.task-filters select');
    const n = await filters.count();
    if (n === 0) return;
    await filters.nth(0).selectOption('all', { timeout: 5000 });
    if (n > 1) await filters.nth(1).selectOption('');
    if (n > 2) await filters.nth(2).selectOption('');
    if (n > 3) await filters.nth(3).selectOption('');
  } catch (_) {
    /* pas de barre de filtres */
  } finally {
    if (openedFiltersSheet) {
      await page
        .locator('.task-filters-sheet')
        .getByRole('button', { name: /Voir/ })
        .click({ timeout: 2000 })
        .catch(() => {});
    }
  }
  const search = page.getByPlaceholder('Rechercher une tâche…');
  if (await search.isVisible({ timeout: 2500 }).catch(() => false)) {
    await search.fill('', { timeout: 8000, force: true }).catch(() => {});
  }
}

/**
 * Navigation prof en 3 pôles (audit D-4) : ouvre le pôle demandé s'il existe, pour rendre
 * visibles ses onglets avant de les cliquer. Sans effet côté élève (pas de pôles).
 */
/**
 * Ouvre un pôle de la navigation prof (« Contenus », « Suivi », « Administration »).
 *
 * L'appariement est **préfixe, pas exact** : un pôle qui porte un badge de travail à faire
 * s'appelle « Suivi 9 à valider » côté nom accessible, et un `exact: true` n'y correspondait
 * jamais — le clic était silencieusement sauté (`.catch`), et les specs échouaient bien plus
 * loin, sur un onglet qu'on n'avait en réalité jamais demandé.
 */
async function openTeacherPole(page, poleName) {
  const pole = page
    .locator('.teacher-nav__poles')
    .getByRole('button', { name: new RegExp(`^${poleName}\\b`) })
    .first();
  if ((await pole.count()) > 0) {
    await pole.click({ timeout: 15_000 }).catch(() => {});
  }
}

/**
 * Pôles de la barre élève et libellés de leurs onglets (`STUDENT_NAV_POLES` et
 * `STUDENT_NAV_POLE_BY_TAB`, lot 6 de l'audit UI/UX du 19/11/2026). Cliquer un pôle ouvre son
 * premier onglet : on vise donc directement le bon pôle plutôt que de les parcourir.
 */
const STUDENT_POLE_TAB_LABELS = {
  Terrain: [
    'Cartes & tâches',
    'Cartes & tâches · tuto',
    'Carte',
    'Tâches',
    'Tâches · tuto',
    'Visite',
  ],
  Vivant: ['Biodiversité', 'Clés', 'Réseau', 'Groupes', 'Individus'],
  Apprendre: ['Quiz', 'Glossaire', 'Séances', 'Tuto', 'Fresque'],
  Moi: ['Carnet', 'Forum', 'Stats', 'Classe', 'Profils', 'À propos'],
};

function studentPoleOf(name) {
  const matches = (label) => (typeof name === 'string' ? label === name : name.test(label));
  const poles = Object.keys(STUDENT_POLE_TAB_LABELS);
  return poles.find((pole) => STUDENT_POLE_TAB_LABELS[pole].some(matches)) || null;
}

/**
 * Ouvre un onglet de la navigation élève, quelle que soit la disposition :
 *  - ordinateur : la barre basse montre les QUATRE PÔLES et les seuls onglets du pôle actif —
 *    on ouvre le pôle de l'onglet s'il n'est pas déjà affiché ;
 *  - compact (sous 1024px ou pointeur grossier) : primaires + « Plus », dont la feuille
 *    « Navigation » range tous les onglets par pôle.
 *
 * @param {import('@playwright/test').Page} page
 * @param {RegExp|string} name nom de l'onglet (chaîne = correspondance exacte)
 */
async function openStudentTab(page, name) {
  const nav = page.locator('nav.bottom-nav');
  await nav.waitFor({ state: 'visible', timeout: 30_000 });
  const byName = (scope) =>
    scope.getByRole('button', typeof name === 'string' ? { name, exact: true } : { name }).first();
  const poles = nav.locator('.bottom-nav__poles');
  if ((await poles.count()) > 0) {
    const tabs = nav.locator('.bottom-nav__tabs');
    if (
      !(await byName(tabs)
        .isVisible({ timeout: 1000 })
        .catch(() => false))
    ) {
      const pole = studentPoleOf(name);
      if (pole) {
        await poles
          .getByRole('button', { name: new RegExp(`^${pole}\\b`) })
          .first()
          .click({ timeout: 15_000 });
      }
    }
    await byName(tabs).click({ timeout: 25_000 });
    return;
  }
  const direct = byName(nav);
  if (await direct.isVisible({ timeout: 2000 }).catch(() => false)) {
    await direct.click({ timeout: 25_000 });
    return;
  }
  await nav.getByRole('button', { name: /Plus d'onglets/ }).click({ timeout: 15_000 });
  const sheet = page.getByRole('dialog', { name: 'Navigation' });
  await sheet.waitFor({ state: 'visible', timeout: 15_000 });
  await byName(sheet).click({ timeout: 15_000 });
}

/**
 * Ouvre un onglet prof d'un pôle donné, quelle que soit la disposition.
 *
 * Desktop : les onglets du pôle s'étalent dans `.teacher-main .top-tabs`. Compact (≤ 640px ou
 * pointeur grossier) : ils vivent dans une feuille `BottomSheet` titrée du nom du pôle. Les
 * specs mobile et tablette cherchaient l'onglet dans la barre desktop et expiraient.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} poleName nom du pôle (« Contenus », « Suivi », « Administration »)
 * @param {RegExp|string} tabName nom de l'onglet à ouvrir
 */
async function openTeacherTabInPole(page, poleName, tabName) {
  await openTeacherPole(page, poleName);
  const sheet = page.getByRole('dialog', { name: poleName });
  if (await sheet.isVisible({ timeout: 2000 }).catch(() => false)) {
    await sheet
      .getByRole('button', { name: tabName })
      .first()
      .click({ force: true, timeout: 25_000 });
    return;
  }
  await page
    .locator('.teacher-main .top-tabs')
    .getByRole('button', { name: tabName })
    .first()
    .click({ force: true, timeout: 25_000 });
}

/**
 * Onglet Tâches : nav basse élève ou barre d’onglets prof (évite les boutons hors navigation).
 */
function tasksTabButton(page) {
  return page
    .locator('nav.bottom-nav')
    .getByRole('button', { name: /Tâches/i })
    .or(page.locator('.top-tabs').getByRole('button', { name: /Tâches/i }));
}

async function clickTasksTab(page) {
  await dismissProfilePromotionModalIfPresent(page);
  await page
    .locator('.teacher-main .top-tabs, nav.bottom-nav')
    .first()
    .waitFor({ state: 'attached', timeout: 30_000 })
    .catch(() => {});

  await openTeacherPole(page, 'Suivi');
  // Mode compact prof : les onglets du pôle sont dans une feuille BottomSheet.
  const poleSheet = page.getByRole('dialog', { name: 'Suivi' });
  if (await poleSheet.isVisible().catch(() => false)) {
    await poleSheet
      .getByRole('button', { name: /Tâches/i })
      .first()
      .click({ timeout: 25_000 });
    return;
  }
  const teacherTasksTab = page
    .locator('.teacher-main .top-tabs')
    .getByRole('button', { name: /Tâches/i })
    .first();
  if ((await teacherTasksTab.count()) > 0) {
    await teacherTasksTab.scrollIntoViewIfNeeded().catch(() => {});
    await teacherTasksTab.click({ force: true, timeout: 25_000 });
    return;
  }

  const topTab = page
    .locator('.top-tabs')
    .getByRole('button', { name: /Tâches/i })
    .first();
  if ((await topTab.count()) > 0) {
    await topTab.scrollIntoViewIfNeeded().catch(() => {});
    await topTab.click({ force: true, timeout: 25_000 });
    return;
  }

  const btn = tasksTabButton(page).first();
  await btn.waitFor({ state: 'visible', timeout: 25_000 });
  await btn.scrollIntoViewIfNeeded().catch(() => {});
  await btn.click({ force: true, timeout: 25_000 });
}

async function fillTaskTitle(dialog, title) {
  const byPlaceholder = dialog.getByPlaceholder('Ex: Arroser les tomates');
  if (await byPlaceholder.isVisible({ timeout: 3000 }).catch(() => false)) {
    await byPlaceholder.fill(title);
    return;
  }
  await dialog.getByLabel('Titre *').fill(title);
}

async function openVisitTab(page) {
  await dismissProfilePromotionModalIfPresent(page);
  await dismissDiscoveryTourIfPresent(page);
  await openTeacherPole(page, 'Contenus');
  const contentsSheet = page.getByRole('dialog', { name: 'Contenus' });
  if (await contentsSheet.isVisible().catch(() => false)) {
    const visitInSheet = contentsSheet.getByRole('button', { name: /Visite/i });
    if ((await visitInSheet.count()) > 0) {
      await visitInSheet.first().click({ timeout: 25_000 });
      return;
    }
  }
  const teacherVisit = page
    .locator('.teacher-main .top-tabs')
    .getByRole('button', { name: /Visite/i });
  if ((await teacherVisit.count()) > 0) {
    await teacherVisit.first().click({ timeout: 25_000 });
    return;
  }
  if ((await page.locator('nav.bottom-nav').count()) > 0) {
    await openStudentTab(page, 'Visite');
    return;
  }
  await page.getByRole('button', { name: 'Visite', exact: true }).click({ timeout: 25_000 });
}

async function openTeacherTasksTab(page) {
  await dismissProfilePromotionModalIfPresent(page);
  await dismissDiscoveryTourIfPresent(page);
  // `.first()` : même raison qu'à `enableTeacherMode` — la navigation prof porte deux barres
  // (`teacher-nav__poles` et `top-tabs--secondary`) et le mode strict refuse l'ambiguïté.
  await page
    .locator('.teacher-main .top-tabs')
    .first()
    .waitFor({ state: 'visible', timeout: 60_000 });
  const tasksView = teacherTasksViewLocator(page);
  if (!(await tasksView.isVisible().catch(() => false))) {
    // Deux dispositions, et l'onglet Tâches n'est pas au même endroit (`TeacherTopTabs.jsx`) :
    //  - desktop : un onglet fusionné « Cartes, tâches et tuto » (`maptasks`, pôle Contenus),
    //    visible seulement si `shouldUseDesktopSplit` ;
    //  - compact (≤ 640px ou pointeur grossier) : cet onglet fusionné n'existe pas, les tâches
    //    vivent dans le pôle **Suivi**, et ouvrir un pôle n'étale pas ses onglets dans
    //    `.top-tabs` — il ouvre une feuille `BottomSheet` titrée du nom du pôle.
    // La fixture ne connaissait que la disposition desktop : les specs mobile et tablette
    // cherchaient donc l'onglet dans une barre qui ne le contient jamais.
    await openTeacherPole(page, 'Contenus');
    const splitTab = page
      .locator('.teacher-main .top-tabs')
      .getByRole('button', { name: /Cartes.*tâches/i })
      .first();
    if ((await splitTab.count()) > 0) {
      await splitTab.scrollIntoViewIfNeeded().catch(() => {});
      await splitTab.click({ force: true, timeout: 25_000 });
    } else {
      // La feuille du pôle « Contenus » est modale : elle recouvre la barre des pôles, donc
      // cliquer « Suivi » sans la fermer ne fait rien (le clic est avalé par la surcouche).
      const openSheetClose = page
        .getByRole('dialog')
        .getByRole('button', { name: 'Fermer le menu' })
        .first();
      if (await openSheetClose.isVisible({ timeout: 2000 }).catch(() => false)) {
        await openSheetClose.click({ timeout: 10_000 }).catch(() => {});
        await page.getByRole('dialog', { name: 'Contenus' }).waitFor({
          state: 'hidden',
          timeout: 10_000,
        });
      }
      await openTeacherPole(page, 'Suivi');
      const poleSheet = page.getByRole('dialog', { name: 'Suivi' });
      if (await poleSheet.isVisible({ timeout: 2000 }).catch(() => false)) {
        await poleSheet
          .getByRole('button', { name: /Tâches/i })
          .first()
          .click({ force: true, timeout: 25_000 });
      } else {
        await clickTasksTab(page);
      }
    }
  }
  await tasksView.waitFor({ state: 'visible', timeout: 90_000 });
  await page
    .locator('.teacher-main .loader, .teacher-main .tasks-view .loader')
    .first()
    .waitFor({ state: 'hidden', timeout: 120_000 })
    .catch(() => {});
  await page
    .getByRole('heading', { name: 'Tâches' })
    .waitFor({ state: 'visible', timeout: 45_000 })
    .catch(() => {});
  await resetTaskFiltersInTasksView(page);
}

async function clickTeacherNewTaskDomFallback(page) {
  return page.evaluate(() => {
    const root =
      document.querySelector('.teacher-main .tasks-view') ||
      document.querySelector('.teacher-main .desktop-split-pane--tasks .tasks-view');
    if (!root) return { ok: false, reason: 'tasks-view absent' };
    const btn = [...root.querySelectorAll('button')].find((b) =>
      /Nouvelle tâche/.test(String(b.textContent || '')),
    );
    if (!btn) return { ok: false, reason: 'bouton absent dans tasks-view' };
    btn.scrollIntoView({ block: 'center', inline: 'nearest' });
    btn.click();
    return { ok: true };
  });
}

async function openStudentTasksTab(page) {
  await dismissProfilePromotionModalIfPresent(page);
  await page
    .locator('nav.bottom-nav')
    .waitFor({ state: 'visible', timeout: 15_000 })
    .catch(() => {});
  await clickTasksTab(page);
  const tasksHeading = page.getByRole('heading', { name: 'Tâches' });
  await tasksHeading.waitFor({ state: 'attached', timeout: 25_000 });
  await tasksHeading.scrollIntoViewIfNeeded().catch(() => {});
  await tasksHeading.waitFor({ state: 'visible', timeout: 25_000 });
  await resetTaskFiltersInTasksView(page);
}

/**
 * Le temps réel recrée le DOM ; le JWT élevé peut expirer entre scénarios (serveur e2e réutilisé).
 * Clic natif via evaluate pour éviter les boucles « detached » de Playwright.
 */
/** Remplit le champ description (RichTextEditor / contenteditable) dans une modale tâche. */
async function fillTaskDescription(dialog, text) {
  const surface = dialog.locator('.rich-text-editor-surface').first();
  await surface.waitFor({ state: 'visible', timeout: 15_000 });
  await surface.evaluate((el, value) => {
    el.textContent = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('blur', { bubbles: true }));
  }, text);
}

function isTaskCreateHttpResponse(response) {
  try {
    const method = response.request().method();
    if (method !== 'POST') return false;
    const path = new URL(response.url()).pathname.replace(/\/$/, '');
    if (path.endsWith('/api/tasks/proposals')) return response.ok();
    if (path.endsWith('/api/tasks')) return response.ok() && !path.includes('/import');
    return false;
  } catch (_) {
    return false;
  }
}

function parseCreatedTaskId(response) {
  return response
    .json()
    .then((body) => body?.id ?? body?.task?.id ?? body?.taskId ?? null)
    .catch(() => null);
}

async function unassignTaskByApi(page, taskId) {
  await syncStudentSessionToken(page);
  const result = await page.evaluate(async (id) => {
    const decodeJwt = (token) => {
      try {
        const b64 = String(token).split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
        const pad = '='.repeat((4 - (b64.length % 4)) % 4);
        return JSON.parse(atob(b64 + pad));
      } catch (_) {
        return null;
      }
    };
    const pickStudentAuth = () => {
      const mergeStudent = (base, extra) => ({
        ...(base && typeof base === 'object' ? base : {}),
        ...(extra && typeof extra === 'object' ? extra : {}),
      });
      try {
        const session = JSON.parse(localStorage.getItem('foretmap_session') || 'null');
        const legacy = JSON.parse(localStorage.getItem('foretmap_student') || 'null');
        if (session?.user?.userType === 'student' && session?.token) {
          const claims = decodeJwt(session.token);
          if (claims && claims.elevated !== true) {
            return { token: session.token, student: mergeStudent(legacy, session.student) };
          }
        }
      } catch (_) {
        /* ignore */
      }
      try {
        const student = JSON.parse(localStorage.getItem('foretmap_student') || 'null');
        const token = student?.authToken || student?.elevationStudentToken || '';
        if (token) {
          const claims = decodeJwt(token);
          if (claims && claims.elevated !== true) return { token, student };
        }
      } catch (_) {
        /* ignore */
      }
      return null;
    };
    const auth = pickStudentAuth();
    if (!auth?.token) return { ok: false, status: 0, error: 'JWT élève absent' };
    const student = auth.student || {};
    const claims = decodeJwt(auth.token);
    const studentId =
      claims?.userId != null
        ? String(claims.userId)
        : student?.id != null
          ? String(student.id)
          : undefined;
    const meResp = await fetch('/api/auth/me', {
      headers: { Authorization: `Bearer ${auth.token}` },
    });
    const meBody = meResp.ok ? await meResp.json().catch(() => null) : null;
    const r = await fetch(`/api/tasks/${id}/unassign`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${auth.token}` },
      body: JSON.stringify({
        firstName: student.first_name || '',
        lastName: student.last_name || '',
        ...(studentId ? { studentId } : {}),
      }),
    });
    const text = await r.text();
    return {
      ok: r.ok,
      status: r.status,
      error: text.slice(0, 240),
      debug: {
        roleSlug: meBody?.auth?.roleSlug || claims?.roleSlug || null,
        elevated: claims?.elevated === true,
        jwtUserId: claims?.userId ?? null,
        bodyStudentId: studentId || null,
        storedStudentId: student?.id ?? null,
        permissions: (meBody?.auth?.permissions || []).filter((p) => p.startsWith('tasks.')),
      },
    };
  }, taskId);
  if (!result.ok) {
    throw new Error(
      `Retrait tâche (API) refusé (HTTP ${result.status}). ${result.error || ''} ${JSON.stringify(result.debug || {})}`,
    );
  }
}

async function assignTaskByApi(page, taskId) {
  const result = await page.evaluate(async (id) => {
    const decodeJwt = (token) => {
      try {
        const b64 = String(token).split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
        const pad = '='.repeat((4 - (b64.length % 4)) % 4);
        return JSON.parse(atob(b64 + pad));
      } catch (_) {
        return null;
      }
    };
    const pickStudentAuth = () => {
      const mergeStudent = (base, extra) => ({
        ...(base && typeof base === 'object' ? base : {}),
        ...(extra && typeof extra === 'object' ? extra : {}),
      });
      try {
        const session = JSON.parse(localStorage.getItem('foretmap_session') || 'null');
        const legacy = JSON.parse(localStorage.getItem('foretmap_student') || 'null');
        if (
          session?.user?.userType === 'student' &&
          typeof session.token === 'string' &&
          session.token
        ) {
          const claims = decodeJwt(session.token);
          if (claims && claims.elevated !== true) {
            return { token: session.token, student: mergeStudent(legacy, session.student) };
          }
        }
      } catch (_) {
        /* ignore */
      }
      try {
        const student = JSON.parse(localStorage.getItem('foretmap_student') || 'null');
        const token =
          typeof student?.authToken === 'string' && student.authToken.trim()
            ? student.authToken.trim()
            : typeof student?.elevationStudentToken === 'string'
              ? student.elevationStudentToken.trim()
              : '';
        if (token) {
          const claims = decodeJwt(token);
          if (claims && claims.elevated !== true) return { token, student };
        }
      } catch (_) {
        /* ignore */
      }
      return null;
    };
    const auth = pickStudentAuth();
    if (!auth?.token) {
      return { ok: false, status: 0, error: 'JWT élève non élevé absent' };
    }
    const student = auth.student || {};
    const claims = decodeJwt(auth.token);
    const studentId =
      claims?.userId != null
        ? String(claims.userId)
        : student?.id != null
          ? String(student.id)
          : undefined;
    const meResp = await fetch('/api/auth/me', {
      headers: { Authorization: `Bearer ${auth.token}` },
    });
    const meBody = meResp.ok ? await meResp.json().catch(() => null) : null;
    const r = await fetch(`/api/tasks/${id}/assign`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${auth.token}` },
      body: JSON.stringify({
        firstName: student.first_name || '',
        lastName: student.last_name || '',
        ...(studentId ? { studentId } : {}),
      }),
    });
    const text = await r.text();
    return {
      ok: r.ok,
      status: r.status,
      error: text.slice(0, 240),
      debug: {
        roleSlug: claims?.roleSlug || meBody?.auth?.roleSlug || null,
        elevated: claims?.elevated === true,
        userId: claims?.userId || null,
        studentId: studentId || null,
        permissions: meBody?.auth?.permissions || claims?.permissions || [],
      },
    };
  }, taskId);
  if (!result.ok) {
    throw new Error(
      `Inscription tâche (API) refusée (HTTP ${result.status}). ${result.error || ''} ${JSON.stringify(result.debug || {})}`,
    );
  }
}

/** Clic « Je m'en occupe » + attente POST /assign et bouton post-inscription. */
async function enrollOnTaskCard(page, taskCard, options = {}) {
  const { taskTitle, taskId } = options;
  await dismissProfilePromotionModalIfPresent(page);
  if (taskTitle) {
    await resetTaskFiltersInTasksView(page);
    const search = page.getByPlaceholder('Rechercher une tâche…');
    if (await search.isVisible({ timeout: 5000 }).catch(() => false)) {
      await search.fill(taskTitle, { force: true, timeout: 10_000 }).catch(() => {});
    }
    taskCard = page.locator('.task-card', { hasText: taskTitle }).first();
    await expect(taskCard).toBeVisible({ timeout: 45_000 });
  }
  const cardLocator = taskTitle
    ? page.locator('.task-card', { hasText: taskTitle }).first()
    : taskCard;
  const enrollBtn = cardLocator.getByRole('button', { name: /Je m['\u2019]en occupe/i });
  await expect(enrollBtn).toBeVisible({ timeout: 45_000 });
  await expect(enrollBtn).toBeEnabled({ timeout: 15_000 });
  await enrollBtn.scrollIntoViewIfNeeded().catch(() => {});

  const clickAndWaitAssign = async () => {
    const assignResp = page.waitForResponse(
      (r) => r.request().method() === 'POST' && /\/api\/tasks\/\d+\/assign/.test(r.url()),
      { timeout: 60_000 },
    );
    const btnNow = cardLocator.getByRole('button', { name: /Je m['\u2019]en occupe/i });
    await btnNow.evaluate((el) => el.click());
    return assignResp;
  };

  let resp;
  try {
    resp = await clickAndWaitAssign();
  } catch (firstErr) {
    await dismissProfilePromotionModalIfPresent(page);
    if (taskId) {
      await assignTaskByApi(page, taskId);
      resp = null;
    } else {
      await expect(enrollBtn).toBeVisible({ timeout: 15_000 });
      resp = await clickAndWaitAssign();
    }
  }
  if (resp && !resp.ok()) {
    const snippet = await resp.text().catch(() => '');
    throw new Error(`Inscription tâche refusée (HTTP ${resp.status()}). ${snippet.slice(0, 240)}`);
  }
  if (!resp && taskId) {
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page
      .getByRole('button', { name: /Déconnexion/ })
      .waitFor({ state: 'visible', timeout: 60_000 });
    await dismissProfilePromotionModalIfPresent(page);
    await openStudentTasksTab(page);
    if (taskTitle) {
      await resetTaskFiltersInTasksView(page);
      const search = page.getByPlaceholder('Rechercher une tâche…');
      if (await search.isVisible({ timeout: 5000 }).catch(() => false)) {
        await search.fill(taskTitle, { force: true, timeout: 10_000 }).catch(() => {});
      }
    }
  } else {
    await page
      .waitForResponse(
        (r) => r.url().includes('/api/tasks') && r.request().method() === 'GET' && r.ok(),
        { timeout: 60_000 },
      )
      .catch(() => {});
  }
  await dismissProfilePromotionModalIfPresent(page);
  const cardAfter = taskTitle
    ? page.locator('.task-card', { hasText: taskTitle }).first()
    : cardLocator;
  await expect
    .poll(
      async () =>
        await cardAfter.getByRole('button', { name: /Me retirer|Marquer terminée/i }).count(),
      { timeout: 90_000 },
    )
    .toBeGreaterThan(0);
}

/** Attend qu’une carte tâche portant ce titre soit visible (filtres + recherche). */
async function expectTaskCardWithTitle(page, taskTitle) {
  await resetTaskFiltersInTasksView(page);
  const search = page.getByPlaceholder('Rechercher une tâche…');
  if (await search.isVisible({ timeout: 5000 }).catch(() => false)) {
    await search.fill(taskTitle, { force: true, timeout: 10_000 }).catch(() => {});
  }
  await expect(page.locator('.task-card', { hasText: taskTitle }).first()).toBeVisible({
    timeout: 45_000,
  });
}

/**
 * Métier et format sont obligatoires à la création d'une tâche (migration 329) : sans
 * suggestion reconnue dans le titre (« E2E Cycle … »), choisir Jardinage et Flash. Sans effet
 * sur une proposition d'élève ou une modification (champs facultatifs, ou déjà remplis).
 */
async function chooseTaskTaxonomyIfRequired(dlg) {
  for (const [group, option] of [
    ['Métier de la tâche', /Jardinage/],
    ['Format de la tâche', /Flash/],
  ]) {
    const grid = dlg.getByRole('group', { name: group });
    if (!(await grid.isVisible().catch(() => false))) continue;
    const pressed = await grid.locator('button[aria-pressed="true"]').count();
    if (pressed > 0) continue;
    await grid.getByRole('button', { name: option }).first().click({ force: true });
  }
}

/** Soumet le formulaire « Nouvelle tâche » / proposition (évite scrollIntoView instable sur long formulaire). */
async function submitTaskFormDialog(page) {
  const dlg = page
    .locator(
      '[role="dialog"][aria-label="Nouvelle tâche"], [role="dialog"][aria-label="Dupliquer la tâche"], [role="dialog"][aria-label="Modifier la tâche"], [role="dialog"][aria-label="Proposer une tâche"]',
    )
    .first();
  await dlg.waitFor({ state: 'visible', timeout: 35_000 });
  await chooseTaskTaxonomyIfRequired(dlg);
  const createResp = page.waitForResponse(isTaskCreateHttpResponse, { timeout: 60_000 });
  /* Un seul `btn-full` primaire en bas de modale ; `force` évite les blocages « scroll / stable » Playwright. */
  await dlg.locator('button.btn-primary.btn-full').last().click({ force: true, timeout: 60_000 });
  const resp = await createResp;
  if (!resp.ok()) {
    const snippet = await resp.text().catch(() => '');
    throw new Error(`Création tâche refusée (HTTP ${resp.status()}). ${snippet.slice(0, 240)}`);
  }
  await dlg.waitFor({ state: 'hidden', timeout: 30_000 }).catch(() => {});
  await resetTaskFiltersInTasksView(page);
  return parseCreatedTaskId(resp);
}

async function createTeacherTaskViaApi(page, taskTitle) {
  const taskId = await page.evaluate(async (title) => {
    const pickToken = () => {
      const elevated = localStorage.getItem('foretmap_teacher_token');
      if (elevated) return elevated;
      try {
        const raw = localStorage.getItem('foretmap_session');
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed?.token) return parsed.token;
        }
      } catch (_) {
        /* ignore */
      }
      return localStorage.getItem('foretmap_auth_token');
    };
    const token = pickToken();
    if (!token) throw new Error('JWT prof absent pour création tâche');
    const r = await fetch('/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ title, required_students: 1 }),
    });
    const body = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(JSON.stringify(body).slice(0, 240));
    return body?.id ?? null;
  }, taskTitle);
  if (!taskId) throw new Error('Création tâche API : id absent dans la réponse');
  return taskId;
}

/** Crée une tâche côté prof (UI prioritaire, repli API si modale bloquée). */
async function createTeacherTask(page, taskTitle, options = {}) {
  const { skipReload = false } = options;
  try {
    await clickTeacherNewTask(page);
    await page.getByPlaceholder('Ex: Arroser les tomates').fill(taskTitle);
    const taskId = await submitTaskFormDialog(page);
    if (taskId) return taskId;
  } catch (_) {
    /* UI lente ou modale instable : repli API avec JWT élevé. */
  }
  const taskId = await createTeacherTaskViaApi(page, taskTitle);
  if (!skipReload) {
    if (page.isClosed()) {
      throw new Error('Page fermée avant reload après création tâche');
    }
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page
      .getByRole('button', { name: /Déconnexion/ })
      .waitFor({ state: 'visible', timeout: 60_000 });
    await dismissProfilePromotionModalIfPresent(page);
    await openTeacherTasksTab(page).catch(() => {});
    await resetTaskFiltersInTasksView(page);
  }
  return taskId;
}

async function clickTeacherNewTask(page) {
  await dismissProfilePromotionModalIfPresent(page);
  await dismissDiscoveryTourIfPresent(page);
  // `enableTeacherMode` est idempotent : no-op si déjà en session professeur.
  await enableTeacherMode(page);
  await openTeacherTasksTab(page);
  const dlg = page
    .locator(
      '[role="dialog"][aria-label="Nouvelle tâche"], [role="dialog"][aria-label="Dupliquer la tâche"], [role="dialog"][aria-label="Modifier la tâche"], [role="dialog"][aria-label="Proposer une tâche"]',
    )
    .first();
  if (await dlg.isVisible().catch(() => false)) return;
  const btn = teacherNewTaskButton(page);
  await btn.waitFor({ state: 'attached', timeout: 120_000 });
  await btn.scrollIntoViewIfNeeded().catch(() => {});
  if (!(await btn.isVisible().catch(() => false))) {
    const dom = await clickTeacherNewTaskDomFallback(page);
    if (!dom.ok) {
      throw new Error(`Bouton « + Nouvelle tâche » introuvable : ${dom.reason}`);
    }
  } else {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      await btn.click({ force: true, timeout: 15_000 }).catch(() => {});
      // Laisser la fiche s'ouvrir : un second clic trop tôt tombe sur son fond et la referme.
      const ouverte = await dlg
        .waitFor({ state: 'visible', timeout: 5_000 })
        .then(() => true)
        .catch(() => false);
      if (ouverte) return;
    }
  }
  await dlg.waitFor({ state: 'visible', timeout: 40_000 });
}

module.exports = {
  openStudentTab,
  loginAsNewStudent,
  openTeacherPole,
  openTeacherTabInPole,
  createStudentWithProfileViaAdmin,
  loginAsTeacherAdminApi,
  createStudentViaAdminImport,
  buildE2eStudentProfile,
  logoutToAuth,
  loginByIdentifier,
  dismissProfilePromotionModalIfPresent,
  dismissDiscoveryTourIfPresent,
  markAllDiscoveryToursSeen,
  openVisitTab,
  enableTeacherMode,
  disableTeacherMode,
  syncStudentSessionToken,
  waitForTeacherMapReady,
  openFirstZoneModalFromMap,
  openZoneModalByName,
  openTeacherTasksTab,
  openStudentTasksTab,
  teacherTasksViewLocator,
  clickTeacherNewTask,
  createTeacherTask,
  assignStudentToTaskAsTeacher,
  waitForStudentAssignedTask,
  assignTaskByApi,
  unassignTaskByApi,
  submitTaskFormDialog,
  chooseTaskTaxonomyIfRequired,
  fillTaskDescription,
  fillTaskTitle,
  expectTaskCardWithTitle,
  enrollOnTaskCard,
};
