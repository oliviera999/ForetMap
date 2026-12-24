import { useEffect, useState } from 'react';
import { FallbackImage } from '../../shared/components/FallbackImage.jsx';

/** La visionneuse partagée reste hors de l'ouverture du plan : elle ne sert qu'à une photo. */
const loadViewer = () => import('../../shared/components/ImageLightbox.jsx');

/**
 * Photo d'un lieu (fiche du Plan) : montrée entière, elle s'ouvre en grand dans la visionneuse
 * partagée. Le code de la visionneuse est demandé dès que la photo s'affiche, pour que le toucher
 * réponde aussitôt ; s'il ne vient pas (hors connexion), la fiche le dit et reste utilisable.
 *
 * @param {object} props
 * @param {{ image_url: string, thumb_url?: string|null, caption?: string }} props.photo
 * @param {string} props.placeName
 */
export function PlanPlacePhoto({ photo, placeName }) {
  const [Viewer, setViewer] = useState(null);
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const caption = String(photo.caption || '').trim();

  useEffect(() => {
    let alive = true;
    loadViewer().then(
      (module) => alive && setViewer(() => module.ImageLightbox),
      () => {},
    );
    return () => {
      alive = false;
    };
  }, []);

  async function openViewer() {
    setFailed(false);
    setOpen(true);
    if (Viewer) return;
    try {
      const module = await loadViewer();
      setViewer(() => module.ImageLightbox);
    } catch {
      setOpen(false);
      setFailed(true);
    }
  }

  return (
    <>
      <button
        type="button"
        className="photo-thumb plan-place__photo"
        aria-label={
          caption ? `Agrandir la photo : ${caption}` : `Agrandir la photo de ${placeName}`
        }
        onClick={openViewer}
      >
        <FallbackImage
          src={photo.image_url}
          thumbSrc={photo.thumb_url || undefined}
          className="photo-thumb__img"
          fallback={
            <span className="photo-thumb__fallback" aria-hidden="true">
              🖼️
            </span>
          }
        />
      </button>
      {failed ? (
        <p className="plan-place__photo-error" role="status">
          La photo ne peut pas s’ouvrir en grand : vérifiez la connexion, puis réessayez.
        </p>
      ) : null}
      {open && Viewer ? (
        <Viewer
          src={photo.image_url}
          caption={caption || `Photo de ${placeName}`}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}
