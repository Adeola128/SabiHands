import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import OrganizationOnboarding from './OrganizationOnboarding';
import { vi, describe, it, expect, beforeEach } from 'vitest';

vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'test-org-id', email: 'org@example.com' },
  }),
}));

const { insert, update } = vi.hoisted(() => ({
  insert: vi.fn().mockResolvedValue({ error: null }),
  update: vi.fn(),
}));

vi.mock('../../lib/supabase', () => ({
  supabase: {
    from: vi.fn().mockReturnValue({
      insert,
      update,
      upsert: () => Promise.resolve({ error: null }),
      select: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve({ data: null }) }) }),
    }),
    rpc: vi.fn().mockResolvedValue({ data: null, error: null }),
    auth: {
      updateUser: vi.fn().mockResolvedValue({ data: { user: {} }, error: null })
    }
  },
}));

const DETAILS = { user_id: 'test-org-id', name: 'Clean Streets', slug: 'clean-streets', location: 'Ibadan, Oyo', focus_area: 'Education & Mentorship, Road safety', org_type: 'NGO', cac_number: 'RC 123456' };
const rowsChanged = (rows: { id: string }[]) => update.mockReturnValue({ eq: () => ({ select: () => Promise.resolve({ data: rows, error: null }) }) });

const join = async () => {
  render(
    <MemoryRouter>
      <OrganizationOnboarding />
    </MemoryRouter>,
  );
  await screen.findByText(/step 1/i);
  const next = () => fireEvent.click(screen.getByRole('button', { name: /^(next|go to my dashboard)$/i }));

  fireEvent.change(screen.getByLabelText(/organisation name/i), { target: { value: 'Clean Streets' } });
  fireEvent.change(screen.getByLabelText('State'), { target: { value: 'Oyo' } });
  fireEvent.change(screen.getByLabelText(/city or town/i), { target: { value: 'Ibadan' } });
  next();
  fireEvent.click(screen.getByRole('button', { name: 'NGO' }));
  fireEvent.change(screen.getByLabelText(/cac registration number/i), { target: { value: 'RC 123456' } });
  next();
  fireEvent.click(screen.getByRole('button', { name: 'Education' }));
  fireEvent.click(screen.getByRole('button', { name: 'Something else' }));
  fireEvent.change(screen.getByLabelText(/what else do you work on/i), { target: { value: 'Road safety' } });
  next();
  fireEvent.click(screen.getByRole('button', { name: 'Fundraising' }));
  next();
};

describe('OrganizationOnboarding', () => {
  beforeEach(() => vi.clearAllMocks());
  it('saves the type and CAC number on the organisation that is already there', async () => {
    rowsChanged([{ id: 'o1' }]);
    await join();
    await waitFor(() => expect(update).toHaveBeenCalledWith(DETAILS));
    expect(insert).not.toHaveBeenCalled();
  });
  it('adds the organisation when there isn’t one yet', async () => {
    rowsChanged([]);
    await join();
    await waitFor(() => expect(insert).toHaveBeenCalledWith(DETAILS));
  });
});
