import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { SpeciesSound } from '../../../src/components/biodiv/SpeciesSound.jsx';

const MERLE = { id: 145, name: 'Merle noir', scientific_name: 'Turdus merula' };
const RAINETTE = { id: 530, name: 'Rainette méridionale', scientific_name: 'Hyla meridionalis' };

/** jsdom ne lit pas de son : on imite `play` / `pause` et leurs évènements. */
let jouer;
let pause;
beforeEach(() => {
  jouer = vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(function play() {
    this.dispatchEvent(new Event('playing'));
    return Promise.resolve();
  });
  pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(function stop() {
    this.dispatchEvent(new Event('pause'));
  });
});
afterEach(() => vi.restoreAllMocks());

const clic = (nom) => act(async () => fireEvent.click(screen.getByRole('button', { name: nom })));

describe('SpeciesSound', () => {
  it('ne montre rien sans enregistrement de cette espèce', () => {
    const { container } = render(
      <SpeciesSound plant={{ id: 1, name: 'Cigale', scientific_name: 'Lyristes plebejus' }} />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('attend un appui : ni lecture ni téléchargement d’avance', () => {
    const { container } = render(<SpeciesSound plant={MERLE} />);
    const audio = container.querySelector('audio');
    expect(audio).toHaveAttribute('preload', 'none');
    expect(audio).not.toHaveAttribute('autoplay');
    expect(jouer).not.toHaveBeenCalled();
  });

  it('affiche toujours l’auteur, la licence et la source', () => {
    render(<SpeciesSound plant={RAINETTE} />);
    expect(screen.getByText(/Julia Moning/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'CC BY 4.0' })).toHaveAttribute(
      'href',
      'https://creativecommons.org/licenses/by/4.0/deed.fr',
    );
    expect(screen.getByRole('link', { name: 'Source (iNaturalist)' })).toHaveAttribute(
      'href',
      'https://www.inaturalist.org/observations/100601628',
    );
  });

  it('écoute puis arrête, avec un libellé qui nomme l’animal', async () => {
    render(<SpeciesSound plant={RAINETTE} />);
    await clic('Écouter : Rainette méridionale, son chant');
    expect(jouer).toHaveBeenCalledTimes(1);
    await clic('Arrêter le son : Rainette méridionale');
    expect(pause).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /^Écouter/ })).toBeInTheDocument();
  });

  it('saute le silence du début et s’arrête avant celui de la fin', async () => {
    const { container } = render(<SpeciesSound plant={MERLE} />);
    const audio = container.querySelector('audio');
    await clic(/^Écouter/);
    expect(audio.currentTime).toBe(3);
    audio.currentTime = 20;
    fireEvent.timeUpdate(audio);
    expect(screen.getByRole('button', { name: /^Arrêter/ })).toBeInTheDocument();
    audio.currentTime = 32.6;
    fireEvent.timeUpdate(audio);
    expect(screen.getByRole('button', { name: /^Écouter/ })).toBeInTheDocument();
  });

  it('un seul son à la fois', async () => {
    render(
      <>
        <SpeciesSound plant={MERLE} />
        <SpeciesSound plant={RAINETTE} />
      </>,
    );
    await clic(/^Écouter : Merle noir/);
    await clic(/^Écouter : Rainette/);
    expect(screen.getByRole('button', { name: /^Écouter : Merle noir/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Arrêter le son : Rainette/ })).toBeInTheDocument();
  });

  it('s’arrête quand la fiche change et quand elle se ferme', async () => {
    const { rerender, unmount } = render(<SpeciesSound plant={MERLE} />);
    await clic(/^Écouter/);
    rerender(<SpeciesSound plant={RAINETTE} />);
    expect(pause).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: /^Écouter : Rainette/ })).toBeInTheDocument();
    await clic(/^Écouter/);
    unmount();
    expect(pause).toHaveBeenCalledTimes(2);
  });

  it('un son introuvable le dit en une ligne, et le bouton resert', async () => {
    jouer.mockImplementationOnce(() =>
      Promise.reject(new DOMException('introuvable', 'NotSupportedError')),
    );
    render(<SpeciesSound plant={RAINETTE} />);
    await clic(/^Écouter/);
    expect(screen.getByRole('status')).toHaveTextContent('Le son ne s’est pas chargé.');
    await clic(/^Écouter/);
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    expect(screen.getByRole('button', { name: /^Arrêter/ })).toBeInTheDocument();
  });

  it('arrêter pendant le chargement n’est pas un échec', async () => {
    let refuser;
    jouer.mockImplementationOnce(
      () =>
        new Promise((_, reject) => {
          refuser = reject;
        }),
    );
    render(<SpeciesSound plant={RAINETTE} />);
    await clic(/^Écouter/);
    await clic(/^Arrêter/);
    await act(async () => refuser(new DOMException('arrêté', 'AbortError')));
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    expect(screen.getByRole('button', { name: /^Écouter/ })).toBeInTheDocument();
  });
});
