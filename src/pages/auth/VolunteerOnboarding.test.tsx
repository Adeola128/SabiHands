import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import VolunteerOnboarding from './VolunteerOnboarding';
import { vi, describe, it, expect } from 'vitest';

// Mock the AuthContext
vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'test-user-id', email: 'test@example.com' },
  }),
}));

// Mock Supabase client
const { mockUpsert, mockRow } = vi.hoisted(() => ({
  mockRow: vi.fn().mockResolvedValue({ data: null, error: null }),
  mockUpsert: vi.fn().mockResolvedValue({ error: null }),
}));

vi.mock('../../lib/supabase', () => ({
  supabase: {
    from: vi.fn().mockReturnValue({
      upsert: mockUpsert,
      select: () => ({ eq: () => ({ maybeSingle: mockRow }) }),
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
    await screen.findByText(/step 1/i);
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
    await screen.findByText(/step 1/i);
    for (let i = 0; i < 3; i++) fireEvent.click(screen.getByRole('button', { name: /skip for now/i }));
    fireEvent.click(screen.getByRole('button', { name: /show me gigs/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/couldn’t save/i);
    expect(screen.getByRole('button', { name: /show me gigs/i })).toBeEnabled();
  });

  const open = () =>
    render(
      <MemoryRouter initialEntries={['/onboarding/volunteer']}>
        <Routes>
          <Route path="/onboarding/volunteer" element={<VolunteerOnboarding />} />
          <Route path="/dashboard/volunteer" element={<p>Home</p>} />
        </Routes>
      </MemoryRouter>,
    );

  it('never starts over for someone who already joined', async () => {
    mockRow.mockResolvedValueOnce({ data: { full_name: 'Ade', interests: ['Tech Empowerment'], primary_goals: [] }, error: null });
    open();
    expect(await screen.findByText('Home')).toBeInTheDocument();
  });

  it('asks nothing until it knows what is saved', async () => {
    mockRow.mockResolvedValueOnce({ data: null, error: { message: 'broken' } });
    open();
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(screen.queryByText(/step 1/i)).toBeNull();
  });

  it('leaves out skipped answers, so saved ones stay', async () => {
    mockRow.mockResolvedValueOnce({ data: { full_name: 'Ade Obi', location: 'Ilorin', skills: ['Canva'] }, error: null });
    mockUpsert.mockClear();
    open();
    await screen.findByText(/step 1/i);
    for (let i = 0; i < 4; i++) fireEvent.click(screen.getByRole('button', { name: /^(next|skip for now|show me gigs)$/i }));
    await waitFor(() => expect(mockUpsert).toHaveBeenCalled());
    expect(mockUpsert.mock.calls[0][0]).toEqual({ user_id: 'test-user-id', location: 'Ilorin', skills: ['Canva'] });
  });
});
