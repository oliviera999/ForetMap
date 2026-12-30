import { AdminSection } from '../../../shared/components/AdminSection.jsx';

/**
 * Section repliable des écrans d'administration G&L : elle se souvient, sur cet appareil, si on
 * l'a laissée ouverte ou fermée. Ouverte la première fois, pour que rien ne disparaisse.
 *
 * Le titre reste un `<h3>` dans le `<summary>` : la navigation par titres d'un lecteur d'écran
 * trouve toujours chaque section. Styles : `gl-admin.css`.
 *
 * `resume` : ce que la section contient, lisible sans l'ouvrir.
 */
export function GLAdminSection({ id, title, resume, defaultOpen = true, children, ...props }) {
  const entete = (
    <>
      <h3>{title}</h3>
      {resume ? <span className="gl-admin-section__resume">{resume}</span> : null}
    </>
  );
  return (
    <AdminSection id={`gl-${id}`} title={entete} defaultOpen={defaultOpen} {...props}>
      {children}
    </AdminSection>
  );
}
