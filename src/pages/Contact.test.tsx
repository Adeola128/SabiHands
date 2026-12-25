import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import Contact from './Contact';

const { insert } = vi.hoisted(() => ({ insert: vi.fn() }));
vi.mock('react-helmet-async', () => ({ Helmet: () => null }));
vi.mock('../lib/supabase', () => ({ supabase: { from: () => ({ insert }) } }));

const open = () =>
  render(
    <MemoryRouter>
      <Contact />
    </MemoryRouter>,
  );
const type = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const send = () => fireEvent.click(screen.getByRole('button', { name: /send message/i }));
const fill = () => {
  type(/full name/i, 'Ade Okonkwo');
  type(/email/i, 'ade@example.com');
  type(/what’s it about/i, 'other');
  type(/^message$/i, 'Hello');
};

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  insert.mockReset().mockResolvedValue({ error: null });
});

vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user: null }) }));

describe('Contact', () => {
  it('says the message was sent only after it is saved', async () => {
    open();
    fill();
    send();
    expect(await screen.findByText('Message sent')).toBeInTheDocument();
    expect(insert).toHaveBeenCalledWith({ name: 'Ade Okonkwo', email: 'ade@example.com', topic: 'other', message: 'Hello' });
  });

  it('keeps the message and offers another way when it fails', async () => {
    insert.mockResolvedValue({ error: { message: 'no' } });
    open();
    fill();
    send();
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/didn’t send/i));
    expect(screen.getByLabelText(/^message$/i)).toHaveValue('Hello');
    expect(screen.queryByText('Message sent')).not.toBeInTheDocument();
  });

  it('sends nothing until every answer is there', () => {
    open();
    send();
    expect(screen.getByText('Choose what it’s about.')).toBeInTheDocument();
    expect(insert).not.toHaveBeenCalled();
  });
});
