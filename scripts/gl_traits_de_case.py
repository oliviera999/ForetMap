#!/usr/bin/env python3
"""GL_trait_*.webp : le dessin de GL_symbole_*.webp sans sa pierre. Lancer à la racine du dépôt."""
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage

DOSSIER = Path("data/gl/medias-table")
SORTES = ["question", "souffle", "trame", "defi", "peripetie", "raccourci", "frontiere"]

for sorte in SORTES:
    im = np.array(Image.open(DOSSIER / f"GL_symbole_{sorte}.webp").convert("RGBA")).astype(float)
    h, w = im.shape[:2]
    lum = im[..., :3] @ [0.299, 0.587, 0.114]
    fond = ndimage.gaussian_filter(ndimage.grey_closing(lum, size=(35, 35)), 4)
    alpha = np.clip((fond - lum - 24) / 50, 0, 1)
    y, x = np.mgrid[:h, :w]
    rayon = np.hypot(x - w / 2 + 0.5, y - h / 2 + 1.5) / w
    alpha *= np.clip((0.385 - rayon) / 0.02, 0, 1)  # le bord de la pierre disparaît
    sortie = im.copy()
    sortie[..., 3] = alpha * 255
    sortie = sortie.astype("uint8")
    sortie[..., 3] = ndimage.grey_dilation(sortie[..., 3], size=(2, 2))  # trait épaissi d'un pixel
    sortie[..., :3] = ndimage.grey_erosion(sortie[..., :3], size=(2, 2, 1))
    Image.fromarray(sortie).save(DOSSIER / f"GL_trait_{sorte}.webp", "WEBP", quality=92, method=6)
    print(f"GL_trait_{sorte}.webp")
