import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import ForgotPassword from './ForgotPassword';
import ResetPassword from './ResetPassword';

const auth = vi.hoisted(() => ({ resetPasswordForEmail: vi.fn(), updateUser: vi.fn(), getSession: vi.fn(), onAuthStateChange: vi.fn() }));
vi.mock('../../lib/supabase', () => ({ supabase: { auth } }));

const open = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/dashboard" element={<div>dashboard</div>} />
      </Routes>
    </MemoryRouter>,
  );

beforeEach(() => {
  auth.resetPasswordForEmail.mockReset().mockResolvedValue({ error: null });
  auth.updateUser.mockReset().mockResolvedValue({ error: null });
  auth.getSession.mockReset().mockResolvedValue({ data: { session: null } });
  auth.onAuthStateChange.mockReset().mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } });
});
afterEach(() => vi.useRealTimers());

describe('Forgot password', () => {
  const send = (email: string) => {
    fireEvent.change(screen.getByLabelText(/email/i), { target: { value: email } });
    fireEvent.click(screen.getByRole('button', { name: /send the link/i }));
  };

  it('really asks for the email to be sent', async () => {
    open('/forgot-password');
    send('ade@example.com');
    expect(await screen.findByText(/check your email/i)).toBeInTheDocument();
    expect(auth.resetPasswordForEmail).toHaveBeenCalledWith('ade@example.com', { redirectTo: `${window.location.origin}/reset-password` });
  });

  it('does not claim success when sending fails', async () => {
    auth.resetPasswordForEmail.mockResolvedValue({ error: { message: 'x', status: 429 } });
    open('/forgot-password');
    send('ade@example.com');
    expect(await screen.findByRole('alert')).toHaveTextContent(/too many tries/i);
    expect(screen.queryByText(/check your email/i)).not.toBeInTheDocument();
  });
});

describe('Set a new password', () => {
  it('saves it, then opens the dashboard', async () => {
    auth.getSession.mockResolvedValue({ data: { session: {} } });
    open('/reset-password');
    fireEvent.change(await screen.findByLabelText(/new password/i), { target: { value: 'brandnew99' } });
    fireEvent.click(screen.getByRole('button', { name: /save and continue/i }));
    expect(await screen.findByText('dashboard')).toBeInTheDocument();
    expect(auth.updateUser).toHaveBeenCalledWith({ password: 'brandnew99' });
  });

  it('offers a new link when this one is no good', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    open('/reset-password');
    vi.advanceTimersByTime(4100);
    await waitFor(() => expect(screen.getByText(/this link has expired/i)).toBeInTheDocument());
    expect(screen.getByRole('link', { name: /send me a new link/i })).toHaveAttribute('href', '/forgot-password');
  });
});
