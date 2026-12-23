import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import VolunteerOnboarding from './VolunteerOnboarding';
import { vi, describe, it, expect } from 'vitest';

// Mock the AuthContext
vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'test-user-id', email: 'test@example.com' },
  }),
}));

// Mock Supabase client
const { mockUpsert } = vi.hoisted(() => ({
  mockUpsert: vi.fn().mockResolvedValue({ error: null }),
}));

vi.mock('../../lib/supabase', () => ({
  supabase: {
    from: vi.fn().mockReturnValue({
      upsert: mockUpsert,
    }),
    auth: {
      updateUser: vi.fn().mockResolvedValue({ data: { user: {} }, error: null })
    }
  },
}));

describe('VolunteerOnboarding', () => {
  it('saves every answer in the form the gig matching expects', async () => {
    render(
      <MemoryRouter>
        <VolunteerOnboarding />
      </MemoryRouter>,
    );
    const next = () => fireEvent.click(screen.getByRole('button', { name: /^(next|skip for now|show me gigs)$/i }));

    fireEvent.click(screen.getByRole('button', { name: 'Get experience' }));
    next();
    fireEvent.click(screen.getByRole('button', { name: 'Tech' }));
    next();
    next(); // skills are skipped
    fireEvent.change(screen.getByLabelText(/city or town/i), { target: { value: 'Ibadan' } });
    next();

    await waitFor(() =>
      expect(mockUpsert).toHaveBeenCalledWith(
        expect.objectContaining({
          user_id: 'test-user-id',
          primary_goals: ['Gain practical experience'],
          interests: ['Tech Empowerment'],
          skills: [],
          location: 'Ibadan',
        }),
        { onConflict: 'user_id' },
      ),
    );
  });

  it('says so when saving fails, and lets them try again', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mockUpsert.mockResolvedValueOnce({ error: { message: 'no' } });
    render(
      <MemoryRouter>
        <VolunteerOnboarding />
      </MemoryRouter>,
    );
    for (let i = 0; i < 3; i++) fireEvent.click(screen.getByRole('button', { name: /skip for now/i }));
    fireEvent.click(screen.getByRole('button', { name: /show me gigs/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/couldn’t save/i);
    expect(screen.getByRole('button', { name: /show me gigs/i })).toBeEnabled();
  });
});
