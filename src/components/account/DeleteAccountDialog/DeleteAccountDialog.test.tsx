import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithTheme } from '../../../test/renderWithTheme';

const deleteMyAccount = vi.fn();
vi.mock('../../../services/account.service', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../services/account.service')>()),
  deleteMyAccount: () => deleteMyAccount(),
}));

import { DeleteAccountError } from '../../../services/account.service';
import { DeleteAccountDialog } from './DeleteAccountDialog';

function renderDialog(props: Partial<Parameters<typeof DeleteAccountDialog>[0]> = {}) {
  const onClose = vi.fn();
  const onDeleted = vi.fn();
  renderWithTheme(<DeleteAccountDialog open onClose={onClose} onDeleted={onDeleted} {...props} />);
  return { onClose, onDeleted };
}

describe('DeleteAccountDialog', () => {
  afterEach(() => deleteMyAccount.mockReset());

  it('keeps the delete button disabled until DELETE is typed', async () => {
    renderDialog();
    const button = screen.getByRole('button', { name: 'Delete account' });
    expect(button).toBeDisabled();
    await userEvent.type(screen.getByLabelText('Type DELETE to confirm'), 'delete');
    expect(button).toBeDisabled();
    await userEvent.clear(screen.getByLabelText('Type DELETE to confirm'));
    await userEvent.type(screen.getByLabelText('Type DELETE to confirm'), 'DELETE');
    expect(button).toBeEnabled();
  });

  it('warns about immediate cancellation only for a paid plan', () => {
    renderDialog();
    expect(screen.queryByText(/cancelled immediately/)).toBeNull();
  });

  it('shows the cancellation warning when subscribed', () => {
    renderDialog({ subscription: 'active' });
    expect(screen.getByText(/^Your Monitor subscription is cancelled immediately/)).toBeInTheDocument();
  });

  it('still warns when the subscription could not be read', () => {
    renderDialog({ subscription: 'unknown' });
    expect(screen.getByText(/^If you have a Monitor subscription/)).toBeInTheDocument();
  });

  it('deletes, then shows the done state', async () => {
    deleteMyAccount.mockResolvedValue(undefined);
    const { onDeleted } = renderDialog();
    await userEvent.type(screen.getByLabelText('Type DELETE to confirm'), 'DELETE{Enter}');
    expect(await screen.findByText('Account deleted')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(onDeleted).toHaveBeenCalledTimes(1);
    expect(deleteMyAccount).toHaveBeenCalledTimes(1);
  });

  it('explains a refusal and lets the person close', async () => {
    deleteMyAccount.mockRejectedValue(new DeleteAccountError('admin_account'));
    const { onClose } = renderDialog();
    await userEvent.type(screen.getByLabelText('Type DELETE to confirm'), 'DELETE');
    await userEvent.click(screen.getByRole('button', { name: 'Delete account' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Ask another administrator/);
    await waitFor(() => expect(screen.getByLabelText('Type DELETE to confirm')).toHaveFocus());
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });
});
