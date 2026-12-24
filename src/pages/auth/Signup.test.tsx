import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import Signup from './Signup';

const { signUp, resend, signInWithOAuth } = vi.hoisted(() => ({ signUp: vi.fn(), resend: vi.fn(), signInWithOAuth: vi.fn() }));
vi.mock('../../lib/supabase', () => ({ supabase: { auth: { signUp, resend, signInWithOAuth } } }));

const Verify = () => <div>verify {JSON.stringify(useLocation().state)}</div>;

const open = (search = '') =>
  render(
    <MemoryRouter initialEntries={[`/signup${search}`]}>
      <Routes>
        <Route path="/signup" element={<Signup />} />
        <Route path="/verify-contact" element={<Verify />} />
      </Routes>
    </MemoryRouter>,
  );

const fill = ({ name = 'Ade Okonkwo', email = 'ade@example.com', password = 'securepass123', agree = true } = {}) => {
  fireEvent.change(screen.getByRole('textbox', { name: /name/i }), { target: { value: name } });
  fireEvent.change(screen.getByRole('textbox', { name: /email/i }), { target: { value: email } });
  fireEvent.change(document.getElementById('password')!, { target: { value: password } });
  if (agree) fireEvent.click(screen.getByRole('checkbox', { name: /I agree/ }));
};
const send = () => fireEvent.click(screen.getByRole('button', { name: /create account/i }));

beforeEach(() => {
  localStorage.clear();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  signUp.mockReset().mockResolvedValue({ data: { user: { identities: [{}] } }, error: null });
  resend.mockReset().mockResolvedValue({ error: null });
  signInWithOAuth.mockReset().mockResolvedValue({ error: null });
});

describe('Signup: choosing', () => {
  it('shows two doors when no role is given', () => {
    open();
    expect(screen.getByRole('link', { name: /i want to volunteer/i })).toHaveAttribute('href', '/signup?role=volunteer');
    expect(screen.getByRole('link', { name: /i need volunteers/i })).toHaveAttribute('href', '/signup?role=org');
  });

  it('keeps the gig someone came for', () => {
    open('?gig=abc');
    expect(localStorage.getItem('pendingGigApply')).toBe('abc');
    expect(screen.getByRole('link', { name: /i want to volunteer/i })).toHaveAttribute('href', '/signup?gig=abc&role=volunteer');
    expect(screen.getByRole('link', { name: /sign in/i })).toHaveAttribute('href', '/login?gig=abc');
  });

  it('opens the right form for each role', () => {
    const { unmount } = open('?role=volunteer');
    expect(screen.getByLabelText(/full name/i)).toBeInTheDocument();
    unmount();
    open('?role=org');
    expect(screen.getByLabelText(/organisation name/i)).toBeInTheDocument();
  });

  it('links to the terms and privacy policy', () => {
    open('?role=volunteer');
    expect(screen.getByRole('link', { name: /terms of service/i })).toHaveAttribute('href', '/terms');
    expect(screen.getByRole('link', { name: /privacy policy/i })).toHaveAttribute('href', '/privacy');
  });
});

describe('Signup: sending', () => {
  it.each([
    ['volunteer', 'volunteer'],
    ['org', 'organization'],
  ])('%s signs up with role %s and goes to the code screen', async (param, saved) => {
    open(`?role=${param}`);
    fill();
    send();
    await waitFor(() =>
      expect(signUp).toHaveBeenCalledWith({
        email: 'ade@example.com',
        password: 'securepass123',
        options: { data: { role: saved, full_name: 'Ade Okonkwo', news: false } },
      }),
    );
    expect(await screen.findByText(new RegExp(`"email":"ade@example.com","role":"${param}"`))).toBeInTheDocument();
  });

  it('explains each problem, moves to the first one, and sends nothing', () => {
    open('?role=volunteer');
    send();
    expect(screen.getByText('Enter your full name.')).toBeInTheDocument();
    expect(screen.getByText('Enter your email address.')).toBeInTheDocument();
    expect(screen.getByText('Tick this box to continue.')).toBeInTheDocument();
    expect(document.activeElement).toBe(screen.getByLabelText(/full name/i));
    expect(signUp).not.toHaveBeenCalled();
  });

  it('refuses a short password', () => {
    open('?role=volunteer');
    fill({ password: 'abc' });
    send();
    expect(screen.getByText('Use at least 8 characters. You have 3.')).toBeInTheDocument();
    expect(signUp).not.toHaveBeenCalled();
  });

  it('offers to fix a mistyped email', () => {
    open('?role=volunteer');
    const email = screen.getByRole('textbox', { name: /email/i });
    fireEvent.change(email, { target: { value: 'ade@gmial.com' } });
    fireEvent.blur(email);
    fireEvent.click(screen.getByRole('button', { name: /did you mean ade@gmail.com/i }));
    expect(email).toHaveValue('ade@gmail.com');
  });

  it.each([
    ['said out loud', { data: {}, error: { message: 'User already registered' } }],
    ['hidden by the server', { data: { user: { identities: [] } }, error: null }],
  ])('someone with an account is pointed to sign in, not promised a code (%s)', async (_how, answer) => {
    signUp.mockResolvedValue(answer);
    open('?role=volunteer');
    fill();
    send();
    expect(await screen.findByRole('alert')).toHaveTextContent(/already have an account/i);
    expect(resend).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /get a new one/i }));
    expect(await screen.findByText(/verify/)).toBeInTheDocument();
    expect(resend).toHaveBeenCalledWith({ type: 'signup', email: 'ade@example.com' });
  });

  it('Google keeps the chosen role', async () => {
    open('?role=org');
    fireEvent.click(screen.getByRole('button', { name: /continue with google/i }));
    await waitFor(() => expect(signInWithOAuth).toHaveBeenCalledWith(expect.objectContaining({ provider: 'google' })));
    expect(JSON.parse(localStorage.getItem('pendingOnboardingData')!)).toEqual({ role: 'organization' });
  });
});
