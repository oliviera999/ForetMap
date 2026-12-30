import { existsSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from 'vitest';
import { render, screen } from '@testing-library/react';
import VisitMapMascotSpritesheet from '../../src/shared/mascot/VisitMapMascotSpritesheet.jsx';
import { VISIT_MASCOT_MISSING_SHEETS } from '../../src/shared/mascot/visitMascotCatalog.js';

const mascotte = (src) => ({
  spritesheet: {
    src,
    frameWidth: 64,
    frameHeight: 64,
    stateFrames: { idle: { row: 0, frames: 1, fps: 1 } },
  },
});

test.each(VISIT_MASCOT_MISSING_SHEETS)('%s : absente du dépôt, et jamais demandée', (src) => {
  // Le fichier est arrivé ? Le retirer de `VISIT_MASCOT_MISSING_SHEETS`.
  expect(existsSync(path.resolve('public', `.${src}`))).toBe(false);
  const { container } = render(
    <VisitMapMascotSpritesheet
      mascotConfig={mascotte(src)}
      fallback={<i data-testid="secours" />}
    />,
  );
  expect(container.innerHTML).not.toContain(src);
  expect(screen.getByTestId('secours')).toBeInTheDocument();
});

test('une planche présente se demande toujours', () => {
  const { container } = render(<VisitMapMascotSpritesheet mascotConfig={mascotte('/x/y.png')} />);
  expect(container.innerHTML).toContain('/x/y.png');
});
