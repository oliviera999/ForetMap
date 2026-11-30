import { describe, test, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { GLMascotMoveSettings } from '../../../src/gl/components/settings/GLMascotMoveSettings.jsx';
import {
  OISEAU_TEMOIN_SETTING,
  readOiseauTemoinPackId,
} from '../../../src/gl/utils/glSettingsForm.js';

describe('GLMascotMoveSettings — le pack de l’oiseau témoin (lot ecrans-10)', () => {
  test('le réglage se lit vide par défaut ; une valeur changée s’enregistre en sortie de champ', () => {
    expect(readOiseauTemoinPackId({})).toBe('');
    expect(readOiseauTemoinPackId({ [OISEAU_TEMOIN_SETTING.key]: '"srv-abc"' })).toBe('srv-abc');
    const onSaveSetting = vi.fn();
    render(<GLMascotMoveSettings settings={{}} savingKey={null} onSaveSetting={onSaveSetting} />);
    const champ = screen.getByLabelText(OISEAU_TEMOIN_SETTING.label);
    expect(champ).toHaveValue('');
    fireEvent.blur(champ);
    expect(onSaveSetting).not.toHaveBeenCalled();
    fireEvent.change(champ, { target: { value: '  srv-abc ' } });
    fireEvent.blur(champ);
    expect(onSaveSetting).toHaveBeenCalledWith('gameplay.oiseau_temoin_pack_id', 'srv-abc');
    expect(screen.getByText(OISEAU_TEMOIN_SETTING.hint)).toBeInTheDocument();
  });
});
