import { AdminSection } from '../../../shared/components/AdminSection.jsx';

/**
 * Section repliable des écrans d'administration G&L : elle se souvient, sur cet appareil, si on
 * l'a laissée ouverte ou fermée. Ouverte la première fois, pour que rien ne disparaisse.
 *
 * Le titre reste un `<h3>` dans le `<summary>` : la navigation par titres d'un lecteur d'écran
 * trouve toujours chaque section. Styles : `gl-admin.css`.
 */
export function GLAdminSection({ id, title, defaultOpen = true, children, ...props }) {
  return (
    <AdminSection id={`gl-${id}`} title={<h3>{title}</h3>} defaultOpen={defaultOpen} {...props}>
      {children}
    </AdminSection>
  );
}
