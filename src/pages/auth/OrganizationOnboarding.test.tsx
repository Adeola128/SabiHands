import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import OrganizationOnboarding from './OrganizationOnboarding';
import { vi, describe, it, expect } from 'vitest';

vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'test-org-id', email: 'org@example.com' },
  }),
}));

const { mockUpsert } = vi.hoisted(() => ({
  mockUpsert: vi.fn().mockResolvedValue({ error: null }),
}));

vi.mock('../../lib/supabase', () => ({
  supabase: {
    from: vi.fn().mockReturnValue({
      upsert: mockUpsert,
      select: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve({ data: null }) }) }),
    }),
    auth: {
      updateUser: vi.fn().mockResolvedValue({ data: { user: {} }, error: null })
    }
  },
}));

describe('OrganizationOnboarding', () => {
  it('saves the type and CAC number that used to be asked at sign-up', async () => {
    render(
      <MemoryRouter>
        <OrganizationOnboarding />
      </MemoryRouter>,
    );
    await screen.findByText(/step 1/i);
    const next = () => fireEvent.click(screen.getByRole('button', { name: /^(next|go to my dashboard)$/i }));

    fireEvent.change(screen.getByLabelText(/organisation name/i), { target: { value: 'Clean Streets' } });
    fireEvent.change(screen.getByLabelText(/city or town/i), { target: { value: 'Ibadan' } });
    next();
    fireEvent.click(screen.getByRole('button', { name: 'NGO' }));
    fireEvent.change(screen.getByLabelText(/cac registration number/i), { target: { value: 'RC 123456' } });
    next();
    fireEvent.click(screen.getByRole('button', { name: /finding skilled volunteers/i }));
    next();

    await waitFor(() =>
      expect(mockUpsert).toHaveBeenCalledWith(
        {
          user_id: 'test-org-id',
          name: 'Clean Streets',
          slug: 'clean-streets',
          location: 'Ibadan',
          focus_area: 'Finding skilled volunteers',
          org_type: 'NGO',
          cac_number: 'RC 123456',
        },
        { onConflict: 'user_id' },
      ),
    );
  });
});
