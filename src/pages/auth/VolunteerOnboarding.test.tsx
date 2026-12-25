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
const { mockInsert, mockUpdate, mockRow, mockKeep } = vi.hoisted(() => ({
  mockRow: vi.fn().mockResolvedValue({ data: null, error: null }),
  mockInsert: vi.fn().mockResolvedValue({ error: null }),
  mockUpdate: vi.fn(),
  mockKeep: vi.fn().mockResolvedValue({ error: null }),
}));

vi.mock('../../lib/supabase', () => ({
  supabase: {
    from: vi.fn().mockReturnValue({
      insert: mockInsert,
      upsert: mockKeep,
      update: (row: object) => ({ eq: (_: string, id: string) => mockUpdate(row, id) }),
      select: () => ({ eq: () => ({ maybeSingle: mockRow, order: () => ({ limit: () => Promise.resolve({ data: [{ id: 'g1', title: 'Teach road safety', category: 'Road safety', location: 'Kano', status: 'published', date_start: '2099-01-10T09:00:00Z' }] }) }) }) }),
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
    const next = () => fireEvent.click(screen.getByRole('button', { name: /^(next|skip for now|finish)$/i }));

    fireEvent.click(screen.getByRole('button', { name: 'Get experience' }));
    next();
    fireEvent.click(screen.getByRole('button', { name: 'Tech' }));
    fireEvent.click(screen.getByRole('button', { name: 'Something else' }));
    fireEvent.change(screen.getByLabelText(/what else do you care about/i), { target: { value: 'road safety, health' } });
    fireEvent.keyDown(screen.getByLabelText(/what else do you care about/i), { key: 'Enter' });
    expect(screen.getByRole('button', { name: /^road safety/i })).toBeInTheDocument();
    next();
    // Typed, and never pressed Add
    fireEvent.click(screen.getByRole('button', { name: 'Something else' }));
    fireEvent.change(screen.getByLabelText(/what else can you do/i), { target: { value: 'Hairdressing' } });
    next();
    fireEvent.change(screen.getByLabelText('State'), { target: { value: 'Oyo' } });
    fireEvent.change(screen.getByLabelText(/city or town/i), { target: { value: 'Ibadan' } });
    fireEvent.click(screen.getByRole('button', { name: 'Weekends' }));
    next();
    fireEvent.click(screen.getByRole('button', { name: 'NYSC corps member' }));
    fireEvent.click(screen.getByRole('button', { name: 'Somewhere else' }));
    fireEvent.change(screen.getByLabelText(/where did you hear/i), { target: { value: 'Radio, in Ibadan' } });
    next();

    await waitFor(() =>
      expect(mockInsert).toHaveBeenCalledWith(
        expect.objectContaining({
          user_id: 'test-user-id',
          primary_goals: ['Gain practical experience'],
          interests: ['Tech Empowerment', 'road safety', 'Health & Wellness'],
          skills: ['Hairdressing'],
          location: 'Ibadan, Oyo',
          pref_availability: 'weekends',
        }),
      ),
    );
    await waitFor(() => expect(mockKeep).toHaveBeenCalledWith({ user_id: 'test-user-id', doing: 'NYSC corps member', heard: 'Radio, in Ibadan' }, { onConflict: 'user_id' }));
    // What it all came to
    expect(await screen.findByRole('heading', { name: 'Picked for you' })).toBeInTheDocument();
    expect(screen.getByText('You care about road safety')).toBeInTheDocument();
  });

  it('says so when saving fails, and lets them try again', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mockInsert.mockResolvedValueOnce({ error: { message: 'no' } });
    render(
      <MemoryRouter>
        <VolunteerOnboarding />
      </MemoryRouter>,
    );
    await screen.findByText(/step 1/i);
    for (let i = 0; i < 4; i++) fireEvent.click(screen.getByRole('button', { name: /skip for now/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Finish' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/couldn’t save/i);
    expect(screen.getByRole('button', { name: 'Finish' })).toBeEnabled();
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

  // An upsert without a name is refused by the database, which once kept every new volunteer out
  it('changes the page they already have, and leaves out what they skipped', async () => {
    mockRow.mockResolvedValueOnce({ data: { full_name: 'Ade Obi', location: 'Ilorin', skills: ['Canva'] }, error: null });
    mockInsert.mockClear();
    mockUpdate.mockResolvedValue({ error: null });
    open();
    await screen.findByText(/step 1/i);
    for (let i = 0; i < 5; i++) fireEvent.click(screen.getByRole('button', { name: /^(next|skip for now|finish)$/i }));
    await waitFor(() => expect(mockUpdate).toHaveBeenCalledWith({ location: 'Ilorin', skills: ['Canva'] }, 'test-user-id'));
    expect(mockInsert).not.toHaveBeenCalled();
  });
});
