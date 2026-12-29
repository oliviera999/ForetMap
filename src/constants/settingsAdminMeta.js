import { brandText } from '../shared/brand/brandText.js';
/**
 * Métadonnées d'affichage des réglages admin — extraites de `settings-admin-views.jsx` (O6).
 *
 * `SECTION_DEFS` : sections de la grille de paramètres (titre + ordre d'affichage).
 * `KEY_META` : libellé (statique ou dynamique selon la terminologie des rôles), section et ordre
 * de chaque clé connue ; les clés absentes retombent sur l'inférence par préfixe + humanisation.
 */

export const SECTION_DEFS = {
  auth: { title: 'Accueil & authentification', order: 10 },
  modules: { title: 'Modules UI', order: 20 },
  content: { title: 'Contenus du site', order: 22 },
  tasks: { title: 'Tâches & inscriptions n3beurs', order: 23 },
  routes: { title: 'Parcours guidés (Visite, carte, plans)', order: 24 },
  place_focus: { title: 'Zoom sur le lieu avant sa fiche (carte, Visite, plans)', order: 24.5 },
  visit: { title: 'Visite', order: 24.7 },
  progression: { title: 'Progression n3beurs', order: 25 },
  imports: { title: 'Imports de comptes', order: 28 },
  security: { title: 'Sécurité', order: 30 },
  privacy: { title: 'Confidentialité (RGPD)', order: 32 },
  operations: { title: 'Exploitation', order: 40 },
  mcp: { title: 'Connecteur Claude', order: 42 },
  other: { title: 'Autres paramètres', order: 90 },
};

/**
 * Clés retirées de la grille générique parce qu'un panneau dédié les édite mieux
 * (aperçu, cases à cocher, validation). Les laisser en double exposerait deux
 * éditeurs contradictoires pour le même réglage.
 */
export const KEYS_HANDLED_BY_PANEL = new Set([
  // Connecteur Claude (McpConnectorPanel) : valeur effective, source et verrou par variable
  // d'environnement — la grille générique ne sait pas afficher le verrou.
  'mcp.write_mode',
  'mcp.write_scope_policy',
  'mcp.api_bridge_enabled',
  'mcp.api_bridge_methods',
  'mcp.api_bridge_sensitive_auth',
  'mcp.domains_disabled',
  'mcp.sql_select_enabled',
  'mcp.sql_select_pool',
  'mcp.sql_write_enabled',
  'mcp.sql_ddl_enabled',
  'mcp.sql_max_affected_rows',
  'mcp.confirm_mode',
  'mcp.privacy_bypass',
  'mcp.privacy_bypass_ack',
  'mcp.privacy_reads_audit_details',
  'mcp.ops_enabled',
  'mcp.files_enabled',
  'mcp.max_rows',
  'mcp.max_output_chars',
  'mcp.tool_profile',
  'ui.visit.mascot.default_id',
  // Calendrier scolaire (SchoolCalendarPanel) : écrire la clé seule ne recalculerait pas les
  // jours déjà posés en base.
  'tasks.school_calendar_open_weekdays',
  'ui.map.show_tutorial_dots',
  'ui.map.heading_up_enabled',
  'ui.visit.heading_up_enabled',
  'ui.map.default_category_ids',
  'ui.visit.default_category_ids',
  'ui.foret.brand',
  'ui.plan.brand',
  'ui.plan.map_id',
  'ui.plan.title',
  'ui.plan.welcome_hint',
  'ui.plan.attribution',
  'ui.plan.public_base_url',
  'ui.plan.selectable_map_ids',
  'ui.plan.default_category_ids',
  'ui.plan.hidden_category_ids',
  'ui.plan.access_mode',
  'ui.plan.heading_up_enabled',
  'security.plan_access_code_hash',
  'security.plan_access_password_hash',
  'security.plan_access_pass_days',
  // Plan des personnels (StaffPlanSettingsPanel) — sans ça, la grille générique montrait un
  // champ texte pour `allowed_role_slugs` : le vider au blur fermait proflyautey à tout le monde.
  'ui.staff_plan.title',
  'ui.staff_plan.welcome_hint',
  'ui.staff_plan.attribution',
  'ui.staff_plan.selectable_map_ids',
  'ui.staff_plan.default_category_ids',
  'ui.staff_plan.hidden_category_ids',
  'ui.staff_plan.allowed_role_slugs',
  'ui.staff_plan.access_mode',
  'ui.staff_plan.code_role_slug',
  'security.staff_plan_access_code_hash',
  'security.staff_plan_access_password_hash',
  'security.staff_plan_access_pass_days',
  // Plan e-nov (EnovPlanSettingsPanel) : couleur, catégories et case à cocher n'ont pas
  // d'éditeur générique adapté (une couleur saisie en texte libre serait refusée).
  'ui.enov_plan.title',
  'ui.enov_plan.welcome_hint',
  'ui.enov_plan.attribution',
  'ui.enov_plan.selectable_map_ids',
  'ui.enov_plan.default_category_ids',
  'ui.enov_plan.hidden_category_ids',
  'ui.enov_plan.highlight_category_ids',
  'ui.enov_plan.highlight_color',
  'ui.enov_plan.secondary_category_ids',
  'ui.enov_plan.secondary_color',
  'ui.enov_plan.primary_label',
  'ui.enov_plan.secondary_label',
  'ui.enov_plan.badge_enabled',
  'ui.enov_plan.innovations_label',
  'ui.enov_plan.access_mode',
  'security.enov_plan_access_code_hash',
  'security.enov_plan_access_password_hash',
  'security.enov_plan_access_pass_days',
  'content.visit.mascot_dialog.defaults',
  'content.visit.mascot_dialog.catalog_overrides',
  'ops.visit_mascot_unrenderable_aligned_at',
  'learning.gating.enabled',
  'learning.gating.default_mode',
  'learning.gating.default_required_correct',
  'learning.gating.allowed_wrong_attempts',
  'learning.gating.retry_cooldown_hours',
  'learning.gating.lock_mode',
  'learning.gating.cooldown_scope',
  'learning.gating.max_questions_per_session',
  'learning.gating.reflection_seconds',
  'learning.gating.announce_on_button',
  'learning.gating.state_icons',
  'learning.gating.require_linked_tutorials_before_task_done',
  'integration.moodle.enabled',
  'integration.moodle.year_prefix',
  'integration.moodle.email_domains',
  'integration.moodle.policies',
  'integration.moodle.chapter_courses',
  'integration.moodle.threshold_create_pct',
  'integration.moodle.threshold_deactivate_pct',
  'integration.moodle.threshold_deactivate_abs',
  'integration.moodle.threshold_namematch_pct',
  'integration.moodle.threshold_outbound_remove_abs',
  'integration.lti.enabled',
  'integration.lti.unknown_user',
  'integration.lti.public_origin',
  'integration.lti.instructor_targets',
  'integration.lti.launch_bindings',
  'integration.lti.landing_options',
]);

export const KEY_META = {
  // Interrupteur général de création de comptes : décoché, il ferme aussi l'auto-inscription
  // Google ci-dessous (lot I de l'audit sécurité 2026-09-22, constat S11).
  'ui.auth.allow_register': {
    label: 'Autoriser la création de comptes (formulaire et première connexion Google)',
    section: 'auth',
    order: 10,
  },
  'ui.auth.allow_google_student': { section: 'auth', order: 20, dynamicLabel: 'googleStudent' },
  'ui.auth.allow_google_teacher': { section: 'auth', order: 30, dynamicLabel: 'googleTeacher' },
  'ui.auth.allow_google_auto_register': {
    label:
      'Créer un compte à la première connexion Google (désactivé = connexion seule ; ' +
      'sans effet si la création de comptes est fermée ci-dessus)',
    section: 'auth',
    order: 35,
  },
  'ui.auth.allow_guest_visit': {
    label: 'Afficher "Visiter sans compte"',
    section: 'auth',
    order: 40,
  },
  'ui.auth.default_mode': { label: 'Mode auth par défaut', section: 'auth', order: 50 },
  'ui.auth.welcome_message': {
    label: 'Message d’accueil',
    section: 'auth',
    order: 60,
    multiline: true,
  },
  'content.auth.title': { label: 'Titre écran de connexion', section: 'content', order: 10 },
  'content.auth.subtitle': {
    label: 'Sous-titre écran de connexion',
    section: 'content',
    order: 20,
    multiline: true,
  },
  'content.auth.login_tab': { label: 'Texte onglet connexion', section: 'content', order: 30 },
  'content.auth.register_tab': {
    label: 'Texte onglet création de compte',
    section: 'content',
    order: 40,
  },
  'content.auth.guest_visit_cta': {
    label: 'Bouton visite sans compte',
    section: 'content',
    order: 50,
  },
  'content.auth.credit_author': {
    label: 'Auteur (bas de l’écran de connexion et page À propos ; vide = masqué)',
    section: 'content',
    order: 52,
  },
  'content.auth.credit_contributor': {
    label: 'Contributeur(s) (bas de l’écran de connexion et page À propos ; vide = masqué)',
    section: 'content',
    order: 54,
  },
  'content.auth.credit_message': {
    label: 'Message au bas de l’écran de connexion (vide = masqué)',
    section: 'content',
    order: 56,
    multiline: true,
  },
  'content.app.loader': { label: 'Message global de chargement', section: 'content', order: 60 },
  'content.app.server_down_notice': {
    label: 'Message serveur indisponible',
    section: 'content',
    order: 70,
    multiline: true,
  },
  'content.app.retry_now': { label: 'Bouton réessayer', section: 'content', order: 80 },
  'content.app.footer_version_prefix': {
    label: 'Préfixe version footer',
    section: 'content',
    order: 90,
  },
  'content.visit.title': { label: 'Titre page visite', section: 'content', order: 100 },
  'content.visit.subtitle': {
    label: 'Sous-titre page visite',
    section: 'content',
    order: 110,
    multiline: true,
  },
  'content.visit.empty_selection': {
    label: 'Texte zone non sélectionnée',
    section: 'content',
    order: 120,
    multiline: true,
  },
  'content.visit.tutorials_title': {
    label: 'Titre bloc tutoriels visite',
    section: 'content',
    order: 130,
  },
  'content.visit.tutorials_empty': {
    label: 'Texte tutoriels vides',
    section: 'content',
    order: 140,
    multiline: true,
  },
  'content.about.title': { label: 'Titre page à propos', section: 'content', order: 150 },
  'content.about.subtitle': {
    label: 'Sous-titre page à propos',
    section: 'content',
    order: 160,
    multiline: true,
  },
  'content.about.purpose_title': {
    label: 'Titre carte objet de l’application',
    section: 'content',
    order: 170,
  },
  'content.about.purpose_body': {
    label: 'Texte objet de l’application',
    section: 'content',
    order: 180,
    multiline: true,
  },
  'content.about.docs_title': {
    label: 'Titre carte documentation',
    section: 'content',
    order: 190,
  },
  'content.about.site_issues_title': {
    label: 'Titre bloc audit interne (À propos)',
    section: 'content',
    order: 200,
  },
  'content.about.help_title': {
    label: 'Titre carte aide contextuelle',
    section: 'content',
    order: 210,
  },
  'content.about.help_body': {
    label: 'Texte aide contextuelle',
    section: 'content',
    order: 220,
    multiline: true,
  },
  'content.about.help_reenable_cta': {
    label: 'Bouton réactiver aides',
    section: 'content',
    order: 230,
  },
  'content.about.help_reset_metrics_cta': {
    label: 'Bouton reset compteurs aide',
    section: 'content',
    order: 240,
  },
  'content.help.hint_prefix': {
    label: 'Préfixe mini-astuce contextuelle',
    section: 'content',
    order: 245,
  },
  'content.help.panel_title_prefix': {
    label: 'Préfixe titre panneau aide (?)',
    section: 'content',
    order: 246,
  },
  'content.help.panel_close_cta': {
    label: 'Bouton fermer panneau aide (?)',
    section: 'content',
    order: 247,
  },
  'content.help.panel_dismiss_cta': {
    label: 'Bouton masquer panneau aide (?)',
    section: 'content',
    order: 248,
  },
  'content.help.map_quick_tip': {
    label: 'Mini-astuce carte',
    section: 'content',
    order: 249,
    multiline: true,
  },
  'content.help.tasks_quick_tip': {
    label: 'Mini-astuce tâches',
    section: 'content',
    order: 250,
    multiline: true,
  },
  'content.help.visit_quick_tip': {
    label: 'Mini-astuce visite',
    section: 'content',
    order: 251,
    multiline: true,
  },

  'ui.modules.tutorials_enabled': { label: 'Tutoriels', section: 'modules', order: 10 },
  'ui.modules.visit_enabled': { label: 'Visite', section: 'modules', order: 20 },
  'ui.modules.stats_enabled': { label: 'Statistiques', section: 'modules', order: 30 },
  'ui.modules.observations_enabled': {
    label: 'Carnet',
    section: 'modules',
    order: 40,
  },
  'ui.biodiv.determination_always_open': {
    label: 'Fiches espèces — section « Détermination » toujours dépliée',
    section: 'modules',
    order: 41,
  },
  'ui.biodiv.pedago_level_default': {
    label:
      'Biodiversité — niveau pédagogique par défaut du site (Collège recommandé ; relever via carte ou groupe pour les classes lycée / projets)',
    section: 'modules',
    order: 41.1,
  },
  'ui.biodiv.pedago_pref_can_raise': {
    label:
      'Biodiversité — autoriser la préférence personnelle à relever le niveau (sinon elle ne peut que simplifier ; laisser décoché pour un cadrage strict)',
    section: 'modules',
    order: 41.2,
  },
  'observations.journal_max_chars': {
    label: 'Carnet — max. caractères par article (0 = illimité)',
    section: 'modules',
    order: 40.1,
  },
  'observations.journal_max_assets': {
    label: 'Carnet — max. photos par article (0 = illimité)',
    section: 'modules',
    order: 40.2,
  },
  // Modules pédagogiques adoptés le 25/09/2026 : allumés par défaut. Éteint → fermé aux élèves
  // (onglet masqué, API en 503) ; les comptes gestionnaires du module continuent de préparer,
  // avec un bandeau. Les contenus restent en base.
  'ui.modules.id_keys_enabled': {
    label:
      'Clés d’identification — onglet « Clés » (éteint : masqué aux élèves ; les gestionnaires des clés continuent de préparer, avec un bandeau)',
    section: 'modules',
    order: 42,
  },
  'ui.modules.individuals_enabled': {
    label:
      'Individus suivis — onglet « Individus » (éteint : masqué aux élèves, mesures comprises ; gestionnaires avec bandeau ; reste aussi masqué au niveau collège)',
    section: 'modules',
    order: 42.1,
  },
  'ui.modules.pedago_sessions_enabled': {
    label:
      'Séances pédagogiques — onglet « Séances » et bouton « Lancer la séance » des tâches (éteint : masqués aux élèves ; les profs continuent de préparer, avec un bandeau)',
    section: 'modules',
    order: 42.2,
  },
  'ui.modules.fresque_enabled': {
    label:
      'Fresques — onglet « Fresque » (Fresque du Climat version Enfant, « Qui mange qui au jardin ? ») et enregistrement des plateaux (éteint : masqué aux élèves ; les profs gardent le suivi, avec un bandeau)',
    section: 'modules',
    order: 42.25,
  },
  'ui.modules.rewards_enabled': {
    label:
      'Récompenses — badges de fin de séance (éteint : rien d’affiché aux élèves, mais les badges mérités sont enregistrés et apparaissent au rallumage)',
    section: 'modules',
    order: 42.3,
  },
  'ui.modules.species_observations_enabled': {
    label:
      'Observations d’espèces — « Signaler une observation » et « Mes observations » (éteint : masqués aux élèves ; les validateurs gardent la file « Observations à valider », avec un bandeau)',
    section: 'modules',
    order: 42.4,
  },
  'ui.modules.help_enabled': {
    label: 'Aide contextuelle (tooltips + panneau ?)',
    section: 'modules',
    order: 45,
  },
  'ui.modules.forum_enabled': { label: 'Forum', section: 'modules', order: 46 },
  'ui.modules.context_comments_enabled': {
    label: 'Commentaires de contexte (zones, tâches, projets, biodiversité, tutoriels)',
    section: 'modules',
    order: 47,
  },
  'ui.modules.reports_enabled': {
    label: 'Signalements (forum et commentaires de contexte)',
    section: 'modules',
    order: 47.05,
  },
  'ui.modules.presence_enabled': {
    label: 'Présence en ligne (pastilles stats prof — qui est connecté)',
    section: 'modules',
    order: 47.06,
  },
  'runtime.realtime_signals_enabled': {
    label: 'Temps réel — émissions Socket (couper = filet REST seul, allège la charge)',
    section: 'operations',
    order: 10,
  },
  'runtime.rest_poll_floor_ms': {
    label: 'Filet REST — intervalle min. si live (ms, défaut 90000)',
    section: 'operations',
    order: 11,
  },
  'runtime.rest_poll_background_floor_ms': {
    label: 'Filet REST — intervalle min. onglet caché (ms, défaut 120000)',
    section: 'operations',
    order: 12,
  },
  'runtime.sync_state_enabled': {
    label: 'Polling différentiel sync-state (recommandé)',
    section: 'operations',
    order: 13,
  },
  'runtime.socket_presence_emit_coalesce_ms': {
    label: 'Présence — coalescence des mises à jour staff (ms)',
    section: 'operations',
    order: 14,
  },
  'ui.help.show_context_hints': {
    label: 'Afficher les mini-astuces contextuelles',
    section: 'modules',
    order: 47.1,
  },
  'ui.help.pulse_unseen_panels': {
    label: 'Animer le bouton ? tant que l’aide n’est pas vue',
    section: 'modules',
    order: 47.2,
  },
  'ui.reactions.allowed_emojis': {
    label: 'Emojis de réaction (séparés par espaces)',
    section: 'modules',
    order: 48,
  },
  'ui.map.location_emojis': {
    label:
      'Emojis zones/repères/tâches (séparés par espaces) — catalogue proposé dans les sélecteurs ; le rendu coloré est assuré par la police Noto auto-hébergée (voir npm run fonts:sync-noto-emoji, docs/LOCAL_DEV.md).',
    section: 'modules',
    order: 49,
    multiline: true,
  },
  'ui.map.default_map_student': {
    section: 'modules',
    order: 50,
    dynamicLabel: 'defaultStudentMap',
  },
  'ui.map.default_map_teacher': {
    section: 'modules',
    order: 60,
    dynamicLabel: 'defaultTeacherMap',
  },
  'ui.map.default_map_visit': {
    label: 'Carte par défaut (visite publique)',
    section: 'modules',
    order: 70,
  },
  'ui.map.emoji_label_center_gap': {
    label: 'Carte — écart emoji / nom (zones + repères, 14 = défaut)',
    section: 'modules',
    order: 71,
  },
  'ui.map.overlay_emoji_size_percent': {
    label: 'Carte — taille emojis zones & repères (% du ratio repère/plateau, 100 = réf. ~480 px)',
    section: 'modules',
    order: 72,
  },
  'ui.map.overlay_label_size_percent': {
    label: 'Carte — taille noms sous repères (% du ratio repère/plateau)',
    section: 'modules',
    order: 73,
  },
  'ui.map.overlay_zoom_growth_percent': {
    label:
      'Carte — grossissement des étiquettes au zoom (% : 0 = taille constante, 35 = défaut, 100 = linéaire)',
    section: 'modules',
    order: 73.5,
  },
  'ui.map.zone_label_min_side_factor': {
    label:
      'Carte — masquage nom de zone : côté minimal (sans effet — le masquage suit désormais l’anti-chevauchement)',
    section: 'modules',
    order: 73.6,
  },
  'ui.map.plateau_marker_size_percent': {
    label: `Carte / plateau GL — taille des repères (% du plateau, ${brandText('{app}', 'application')} + GL)`,
    section: 'modules',
    order: 74,
  },
  'tasks.student_max_active_assignments': {
    label:
      'Plafond par défaut d’inscriptions (tâches non validées par n3boss, toutes cartes ; 0 = illimité). Surclassé par le plafond défini sur chaque profil n3beur dans Profils & utilisateurs lorsqu’il est renseigné. Les affectations par un n3boss ne sont pas plafonnées.',
    section: 'tasks',
    order: 10,
  },
  'tasks.recurring_automation_enabled': {
    label:
      'Duplication automatique des tâches récurrentes (job quotidien, jours ouvrés scolaires). Désactiver pour un coupe-circuit manuel ; le calendrier bloque déjà les jours fermés. Rattrapage `npm run tasks:spawn-recurring` (idempotent).',
    section: 'tasks',
    order: 20,
  },
  'tasks.auto_archive_enabled': {
    label:
      'Archivage automatique des tâches validées et projets validés anciens (job quotidien). Les éléments en cours ou à faire ne sont jamais concernés ; l’archivage reste réversible.',
    section: 'tasks',
    order: 30,
  },
  'tasks.auto_archive_after_days': {
    label:
      'Délai avant archivage automatique (jours écoulés depuis la validation). Défaut 120 (≈ 4 mois) ; min 7, max 3650.',
    section: 'tasks',
    order: 40,
  },
  'tasks.assignees_visibility': {
    label:
      'Noms des inscrits visibles par un n3beur (le personnel voit toujours selon ses droits ; chacun voit toujours sa propre inscription et le nombre de places prises).',
    section: 'tasks',
    order: 50,
    optionLabels: {
      all: 'Tous les inscrits',
      group: 'Ses camarades de groupe seulement',
      self: 'Sa propre inscription seulement',
    },
  },
  'tasks.logs_visibility': {
    label:
      'Journal d’une tâche (comptes rendus, commentaires, photos) lisible par un n3beur. Le personnel voit toujours selon ses droits.',
    section: 'tasks',
    order: 60,
    optionLabels: {
      all: 'Tout compte connecté (hors visiteur)',
      assignees: 'Les inscrits de la tâche seulement',
      group: 'Les entrées de ses camarades de groupe et les siennes',
    },
  },
  'tasks.student_referent_enabled': {
    label:
      'Élèves référents automatiques des tâches récurrentes : un n3beur du groupe de l’année qui a réalisé assez d’occurrences validées d’une même série en devient référent (en plus des référents existants). Désactivé : rien n’est posé ni retiré.',
    section: 'tasks',
    order: 70,
  },
  'tasks.student_referent_group_id': {
    label:
      'Groupe de l’année des élèves référents (identifiant ou slug du groupe, à changer à chaque rentrée). Vide ou groupe inactif : aucun élève n’est éligible.',
    section: 'tasks',
    order: 71,
  },
  'tasks.student_referent_min_validations': {
    label:
      'Nombre d’occurrences validées d’une même série pour devenir référent (même règle que la progression des n3beurs, toutes années confondues).',
    section: 'tasks',
    order: 72,
  },
  'tasks.student_referent_max_series_per_student': {
    label:
      'Plafond de séries dont un même élève peut être référent automatique (0 = aucun plafond : être référent est une distinction).',
    section: 'tasks',
    order: 73,
  },
  'tasks.student_referent_max_students_per_series': {
    label:
      'Plafond d’élèves référents par série (0 = aucun plafond). Avec un plafond, les séries sans référent sont servies en premier.',
    section: 'tasks',
    order: 74,
  },
  'tasks.student_referent_inactivity_days': {
    label:
      'Retrait d’un référent automatique après ce nombre de jours sans réalisation de la série (0 = jamais). Un référent posé à la main n’est jamais retiré.',
    section: 'tasks',
    order: 75,
  },
  'tasks.student_referent_notify_managers': {
    label:
      'Prévenir aussi les gestionnaires de tâches quand un élève devient référent automatique (ou ne l’est plus).',
    section: 'tasks',
    order: 76,
  },
  'ui.routes.overview_enabled': {
    label:
      'Commencer un parcours par une vue d’ensemble (tout le tracé, étapes numérotées et fléchées)',
    section: 'routes',
    order: 10,
  },
  'ui.routes.auto_locate': {
    label:
      'Activer « Me situer » au bouton « Commencer le parcours » (si la carte est géolocalisable)',
    section: 'routes',
    order: 20,
  },
  'ui.routes.camera_enabled': {
    label:
      'Caméra guidée pendant les étapes (position + étape, puis zoom sur la personne en marche) ; décoché : la carte centre seulement le lieu de chaque étape',
    section: 'routes',
    order: 30,
  },
  'ui.routes.walking_zoom_percent': {
    label:
      'Zoom de marche (% de la carte entière : 100 = carte entière, 300 = défaut, 800 = très près)',
    section: 'routes',
    order: 40,
  },
  'ui.routes.walking_trigger_m': {
    label: 'Distance parcourue avant de zoomer sur la personne (mètres, 8 = défaut)',
    section: 'routes',
    order: 50,
  },
  'ui.routes.lookahead_percent': {
    label:
      'Anticipation en marche : part de la vue ouverte devant soi, vers l’étape (% : 0 = personne au centre, 60 = défaut)',
    section: 'routes',
    order: 60,
  },
  'ui.routes.line_animated': {
    label:
      'Animer les chevrons de la ligne de guidage (toujours figés si l’appareil demande moins d’animations)',
    section: 'routes',
    order: 80,
  },
  'ui.place_focus.work_enabled': {
    label:
      'Carte de travail : au clic sur une zone ou un repère, zoomer dessus avant d’ouvrir sa fiche',
    section: 'place_focus',
    order: 10,
  },
  'ui.visit.auto_seen_delay_seconds': {
    label: 'Visite : marquer un lieu « vu » après N secondes de fiche ouverte (0 = jamais)',
    section: 'visit',
    order: 10,
  },
  'ui.place_focus.visit_enabled': {
    label: 'Visite : zoomer sur la zone ou le repère avant d’ouvrir sa fiche',
    section: 'place_focus',
    order: 20,
  },
  'ui.place_focus.plan_enabled': {
    label: 'Plans : zoomer sur le lieu avant d’ouvrir sa fiche',
    section: 'place_focus',
    order: 30,
  },
  'ui.place_focus.duration_ms': {
    label: 'Durée du zoom et du retour (millisecondes : 150 à 800, 350 = défaut)',
    section: 'place_focus',
    order: 40,
  },
  'ui.place_focus.max_zoom_percent': {
    label:
      'Zoom maximal sur un lieu (% de la carte entière : 100 = carte entière, 400 = défaut, 800 = très près)',
    section: 'place_focus',
    order: 50,
  },
  'ui.place_focus.restore_on_close': {
    label: 'À la fermeture de la fiche, revenir au zoom et au centrage d’avant',
    section: 'place_focus',
    order: 60,
  },
  'ui.place_focus.fx_emoji_work': {
    label: 'Carte de travail : l’emoji du lieu s’envole pendant le zoom et atterrit au retour',
    section: 'place_focus',
    order: 70,
  },
  'ui.place_focus.fx_spotlight_work': {
    label: 'Carte de travail : assombrir le reste de la carte pendant le zoom (projecteur)',
    section: 'place_focus',
    order: 75,
  },
  'ui.place_focus.fx_emoji_visit': {
    label: 'Visite : l’emoji du lieu s’envole pendant le zoom et atterrit au retour',
    section: 'place_focus',
    order: 80,
  },
  'ui.place_focus.fx_spotlight_visit': {
    label: 'Visite : assombrir le reste de la carte pendant le zoom (projecteur)',
    section: 'place_focus',
    order: 85,
  },
  'ui.place_focus.fx_emoji_plan': {
    label: 'Plans : l’emoji du lieu s’envole pendant le zoom et atterrit au retour',
    section: 'place_focus',
    order: 90,
  },
  'ui.place_focus.fx_spotlight_plan': {
    label: 'Plans : assombrir le reste du plan pendant le zoom (projecteur)',
    section: 'place_focus',
    order: 95,
  },
  'privacy.external_assets_mode': {
    label:
      'Polices et images de sites tiers. En mode local, rien n’est demandé à Google ni à Wikimedia depuis le navigateur des élèves.',
    section: 'privacy',
    order: 10,
    optionLabels: {
      local: 'Servies par l’application (recommandé)',
      external: 'Chargées chez Google et Wikimedia (ancien comportement)',
    },
  },
  'privacy.clear_local_data_on_logout': {
    label:
      'Effacer de l’appareil, à la déconnexion, les actions en attente d’envoi et les photos gardées hors ligne (recommandé sur les tablettes partagées).',
    section: 'privacy',
    order: 20,
  },
  'privacy.logout_clear_site_data_scope': {
    label:
      'Mode borne / tablette partagée : à la déconnexion, l’en-tête Clear-Site-Data peut aussi effacer tout le stockage du site sur l’appareil (préférences, actions hors ligne non envoyées de tous les comptes, mode hors ligne jusqu’au prochain chargement).',
    section: 'privacy',
    order: 25,
    optionLabels: {
      cache: 'Cache HTTP seulement (recommandé)',
      cache_storage: 'Cache + tout le stockage du site (borne / tablette partagée)',
    },
  },
  'privacy.data_contact': {
    label:
      'Contact « données personnelles » affiché dans la page « Vos données » de chaque application (DPO de l’établissement, adresse e-mail ou bureau à contacter). Vide : la page renvoie vers les enseignants et la direction.',
    section: 'privacy',
    order: 30,
  },
  'privacy.remote_media_hosts_mode': {
    label:
      'Relais d’images distantes : hôtes autorisés. « Tout hôte public » (recommandé) ou liste blanche.',
    section: 'privacy',
    order: 40,
    optionLabels: {
      any_public: 'Tout hôte HTTPS public (recommandé)',
      allowlist: 'Liste blanche seulement',
    },
  },
  'privacy.remote_media_hosts': {
    label: 'Hôtes autorisés pour le relais (mode liste blanche), séparés par virgule.',
    section: 'privacy',
    order: 41,
  },
  'privacy.remote_media_blocked_hosts': {
    label: 'Hôtes interdits pour le relais (toujours), séparés par virgule.',
    section: 'privacy',
    order: 42,
  },

  // Connecteur Claude (MCP) — ouvert par défaut ; une variable d'environnement verrouille la clé.
  'mcp.write_mode': {
    label:
      'Écritures par Claude : appliquées tout de suite, ou proposées en plan à valider avant application.',
    section: 'mcp',
    order: 10,
    optionLabels: { direct: 'Directes (défaut)', plan: 'Plan à valider puis appliquer' },
  },
  'mcp.write_scope_policy': {
    label:
      'Qui peut écrire par Claude : tout compte autorisé au connecteur, avec ses propres droits dans l’application, ou seulement les administrateurs.',
    section: 'mcp',
    order: 15,
    optionLabels: {
      app_permissions: 'Chacun avec ses droits applicatifs (défaut)',
      admin_only: 'Administrateurs seulement',
    },
  },
  'mcp.api_bridge_enabled': {
    label:
      'Claude peut utiliser toutes les fonctions du site (créer, valider, archiver…), avec les droits de la personne connectée.',
    section: 'mcp',
    order: 20,
  },
  'mcp.api_bridge_methods': {
    label:
      'Types d’actions permis à Claude sur le site (GET = lire, POST/PUT/PATCH = écrire, DELETE = supprimer).',
    section: 'mcp',
    order: 21,
  },
  'mcp.api_bridge_sensitive_auth': {
    label:
      'Autoriser Claude sur les routes de connexion sensibles (prise de contrôle d’un compte, enrôlement TOTP…). Les jetons restent masqués.',
    section: 'mcp',
    order: 22,
  },
  'mcp.domains_disabled': {
    label:
      'Domaines retirés à Claude (ex. tasks, students, maps, ops), séparés par des virgules. Vide : tout est disponible.',
    section: 'mcp',
    order: 25,
  },
  'mcp.sql_select_enabled': {
    label: 'Claude peut lire la base par des requêtes SQL (lecture seule).',
    section: 'mcp',
    order: 30,
  },
  'mcp.sql_select_pool': {
    label: 'Compte de base utilisé pour la lecture SQL.',
    section: 'mcp',
    order: 31,
    optionLabels: {
      auto: 'Compte dédié s’il existe, sinon compte principal en lecture seule (défaut)',
      dedicated_only: 'Compte dédié DB_MCP_USER obligatoire',
    },
  },
  'mcp.sql_write_enabled': {
    label:
      'Claude peut corriger des données en SQL (contourne la logique du site : à réserver aux corrections).',
    section: 'mcp',
    order: 32,
  },
  'mcp.sql_ddl_enabled': {
    label: 'Claude peut modifier la structure de la base (tables, colonnes, droits).',
    section: 'mcp',
    order: 33,
  },
  'mcp.sql_max_affected_rows': {
    label: 'Nombre maximal de lignes qu’une instruction SQL de Claude peut modifier.',
    section: 'mcp',
    order: 34,
  },
  'mcp.confirm_mode': {
    label: 'Demander un code reçu par e-mail avant certaines actions de Claude.',
    section: 'mcp',
    order: 40,
    optionLabels: {
      off: 'Jamais (défaut)',
      sensitive: 'Actions sensibles seulement',
      all_writes: 'Toute écriture',
    },
  },
  'mcp.privacy_bypass': {
    label:
      'Claude peut lire et modifier les données nominatives des élèves, pour les comptes autorisés. Chaque lecture est journalisée.',
    section: 'mcp',
    order: 50,
  },
  'mcp.privacy_bypass_ack': {
    label: 'Date de lecture du registre de traitement (AAAA-MM-JJ), à titre d’information.',
    section: 'mcp',
    order: 51,
  },
  'mcp.privacy_reads_audit_details': {
    label: 'Détail noté au journal pour chaque lecture de données nominatives.',
    section: 'mcp',
    order: 52,
    optionLabels: { summary: 'Résumé (défaut)', full: 'Complet' },
  },
  'mcp.ops_enabled': {
    label:
      'Claude peut piloter l’exploitation : tâches planifiées, migrations, redémarrage, sauvegardes.',
    section: 'mcp',
    order: 60,
  },
  'mcp.files_enabled': {
    label: 'Claude peut consulter les journaux et fichiers du serveur (lecture seule).',
    section: 'mcp',
    order: 61,
  },
  'mcp.max_rows': {
    label: 'Nombre maximal de lignes renvoyées par une lecture de Claude.',
    section: 'mcp',
    order: 70,
  },
  'mcp.max_output_chars': {
    label: 'Taille maximale d’une réponse à Claude (caractères) ; au-delà, passer par un export.',
    section: 'mcp',
    order: 71,
  },
  'mcp.tool_profile': {
    label: 'Outils proposés à Claude : tous, ou un jeu essentiel si Claude choisit mal ses outils.',
    section: 'mcp',
    order: 80,
    optionLabels: { complet: 'Complet (défaut)', essentiel: 'Essentiel' },
  },

  'rbac.progression_by_validated_tasks': {
    label: 'Montée de niveau auto. selon les tâches validées',
    section: 'progression',
    order: 5,
  },
  'security.password_min_length': {
    label: 'Longueur min mot de passe',
    section: 'security',
    order: 10,
  },
  'students.import.existing_strategy': {
    label:
      'Import comptes — compte déjà présent (même prénom + nom + type) : traitement par défaut (le profil n’est jamais rétrogradé)',
    section: 'imports',
    order: 10,
    optionLabels: {
      update: 'Mettre à jour avec les données du fichier',
      fill: 'Compléter seulement les informations manquantes',
      skip: 'Ignorer la ligne',
    },
  },
  'students.import.allow_weak_passwords': {
    label:
      'Import comptes — autoriser des mots de passe plus courts que le plancher (élèves et enseignants)',
    section: 'imports',
    order: 20,
  },
  'security.jwt_ttl_base_seconds': {
    label: 'Durée session standard (secondes)',
    section: 'security',
    order: 20,
  },
  'security.jwt_sliding_max_seconds': {
    label: 'Durée max d’une session prolongée (secondes)',
    section: 'security',
    order: 25,
  },
  'integration.google.enabled': {
    label: 'Autoriser OAuth Google côté serveur (toutes les applications, jeu compris)',
    section: 'security',
    order: 50,
  },
  'security.totp.enforcement': {
    label:
      'Double authentification des comptes administrateur et n3boss (code à 6 chiffres sur téléphone, en plus du mot de passe)',
    section: 'security',
    order: 5,
    optionLabels: {
      off: 'Désactivée (secours uniquement)',
      enroll: 'Transition : comptes activés vérifiés, activation proposée aux autres',
      required: 'Obligatoire : aucune connexion sans second facteur',
    },
  },

  // Verrou pédagogique « lu / appris » : sans ces libellés, la grille affichait le dernier
  // segment de la clé — un interrupteur nommé « Enabled » perdu dans « Autres paramètres ».
  'learning.gating.enabled': {
    label: 'Exiger des questions avant de valider une lecture',
    section: 'learning',
    order: 10,
  },
  'learning.gating.default_mode': {
    label: 'Exigence par défaut (une / toutes / seuil)',
    section: 'learning',
    order: 20,
  },
  'learning.gating.default_required_correct': {
    label: 'Nombre de bonnes réponses attendues (mode « seuil »)',
    section: 'learning',
    order: 30,
  },
  'learning.gating.allowed_wrong_attempts': {
    label: 'Erreurs tolérées avant blocage',
    section: 'learning',
    order: 35,
  },
  'learning.gating.cooldown_scope': {
    label: 'Portée du blocage après erreur (fiche entière ou question seule)',
    section: 'learning',
    order: 42,
  },
  'learning.gating.max_questions_per_session': {
    label: 'Questions posées d’affilée au maximum',
    section: 'learning',
    order: 45,
  },
  'learning.gating.reflection_seconds': {
    label: 'Temps de réflexion avant de valider une réponse (secondes, 0 = aucun)',
    section: 'learning',
    order: 46,
  },
  'learning.gating.announce_on_button': {
    label: 'Annoncer le contrôle sur le bouton « Marquer comme lu »',
    section: 'learning',
    order: 48,
  },
  'learning.gating.state_icons': {
    label: 'Afficher les pastilles d’état (acquis / en attente / bloqué)',
    section: 'learning',
    order: 49,
  },
  'learning.gating.require_linked_tutorials_before_task_done': {
    label: 'Exiger tutoriels liés lus avant tâche « faite »',
    section: 'learning',
    order: 55,
  },
  'learning.gating.retry_cooldown_hours': {
    label: 'Délai avant nouvelle tentative après une erreur (heures, 0 = aucun)',
    section: 'learning',
    order: 40,
  },
  'learning.gating.lock_mode': {
    label: 'Sévérité du verrou (souple / normale / stricte)',
    section: 'learning',
    order: 41,
  },

  'system.maintenance_mode': {
    label: 'Activer le mode maintenance',
    section: 'operations',
    order: 10,
  },
  'system.maintenance_message': {
    label: 'Message maintenance',
    section: 'operations',
    order: 20,
    multiline: true,
  },
  'ops.allow_remote_logs': {
    label: 'Autoriser consultation logs',
    section: 'operations',
    order: 30,
  },
  'ops.allow_remote_restart': {
    label: 'Autoriser redémarrage distant',
    section: 'operations',
    order: 40,
  },
};
