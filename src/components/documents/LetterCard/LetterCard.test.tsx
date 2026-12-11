import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { renderWithTheme } from '../../../test/renderWithTheme';
import type { DemandLetter } from '../../../types';

vi.mock('../ShareLetterDialog/ShareLetterDialog', () => ({
  ShareLetterDialog: ({ open, letterId }: { open: boolean; letterId: string }) =>
    open ? <div role="dialog" aria-label="Share analysis" data-letter={letterId} /> : null,
}));

import { LetterCard } from './LetterCard';

const LETTER: DemandLetter = {
  id: 'letter-1',
  file_name: 'demand-letter.pdf',
  upload_date: '2026-12-01T00:00:00.000Z',
  created_at: '2026-12-01T00:00:00.000Z',
};

describe('LetterCard actions', () => {
  it('View hands the letter to onView', async () => {
    const user = userEvent.setup();
    const onView = vi.fn();
    renderWithTheme(<LetterCard letter={LETTER} onView={onView} />);

    await user.click(screen.getByRole('button', { name: 'View demand-letter.pdf' }));

    expect(onView).toHaveBeenCalledWith(LETTER);
  });

  it('Share opens the share dialog for this letter', async () => {
    const user = userEvent.setup();
    renderWithTheme(<LetterCard letter={LETTER} onView={vi.fn()} />);

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Share analysis of demand-letter.pdf' }));

    expect(screen.getByRole('dialog', { name: 'Share analysis' })).toHaveAttribute('data-letter', 'letter-1');
  });
});
