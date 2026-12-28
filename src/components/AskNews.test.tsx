import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AskNews from './AskNews';

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('../lib/supabase', () => ({ supabase: { rpc } }));
const show = (choices: unknown, saved: unknown = { error: null }) => {
  rpc.mockImplementation((name: string) => Promise.resolve(name === 'email_choices' ? { data: choices } : saved));
  render(<MemoryRouter><AskNews email="ade@example.com" /></MemoryRouter>);
};

describe('AskNews', () => {
  beforeEach(() => rpc.mockReset());

  it('saves a yes and says which address we use', async () => {
    show({ asked: false });
    fireEvent.click(await screen.findByRole('button', { name: 'Yes, email me' }));
    expect(await screen.findByText('You’re on the list')).toBeInTheDocument();
    expect(rpc).toHaveBeenCalledWith('answer_news', { yes: true });
    expect(screen.getByText('ade@example.com')).toBeInTheDocument();
  });
  it('saves a no', async () => {
    show({ asked: false });
    fireEvent.click(await screen.findByRole('button', { name: 'No, thanks' }));
    expect(await screen.findByText('No problem')).toBeInTheDocument();
    expect(rpc).toHaveBeenCalledWith('answer_news', { yes: false });
  });
  it('says so when it didn’t save, and keeps the buttons', async () => {
    show({ asked: false }, { error: { message: 'x' } });
    fireEvent.click(await screen.findByRole('button', { name: 'Yes, email me' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('That didn’t save');
    expect(screen.getByRole('button', { name: 'Yes, email me' })).toBeEnabled();
  });
  it.each([[{ asked: true }], [{}], [null]])('stays away when they answered, or we can’t tell', async (choices) => {
    show(choices);
    await waitFor(() => expect(rpc).toHaveBeenCalled());
    expect(screen.queryByRole('button')).toBeNull();
  });
});
