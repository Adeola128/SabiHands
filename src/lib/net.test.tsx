import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import React, { useEffect, useState } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PageGate from '../components/PageGate';
import { clean, onExpired, onReport, pageShape, watchedFetch } from './net';
import { plain } from './plain';
import { saveNext, takeNext } from './returnTo';
import { useDraft } from './draft';

const URL_ = 'https://x.supabase.co/rest/v1/certificates?select=id';
const answer = (status: number, body: unknown = []) => new Response(JSON.stringify(body), { status });
const server = vi.fn();
beforeEach(() => { server.mockReset(); vi.stubGlobal('fetch', server); localStorage.clear(); sessionStorage.clear(); });
afterEach(() => vi.unstubAllGlobals());

const Certificates: React.FC = () => {
  const [count, setCount] = useState<number | null>(null);
  const load = () => void watchedFetch(URL_).then((r) => (r.ok ? r.json() : [])).then((all) => setCount(all.length), () => setCount(0));
  useEffect(load, []);
  return <><p>{count === null ? 'Loading' : `${count} certificates`}</p><button onClick={load}>Refresh list</button></>;
};
const page = (path = '/a') => render(<MemoryRouter initialEntries={[path]}><PageGate><Certificates /></PageGate></MemoryRouter>);

describe('A page that fails to load', () => {
  it('says so instead of showing a false zero, and Try again brings it back', async () => {
    server.mockImplementation(async () => answer(500));
    page('/one');
    expect(await screen.findByText('This page didn’t load', {}, { timeout: 3000 })).toBeVisible();
    expect(screen.getByText('0 certificates')).not.toBeVisible();
    server.mockImplementation(async () => answer(200, [1, 2, 3]));
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('3 certificates')).toBeVisible();
    expect(screen.queryByText('This page didn’t load')).toBeNull();
  });
  it('tries once more by itself before saying anything', async () => {
    server.mockResolvedValueOnce(answer(502)).mockResolvedValue(answer(200, [1]));
    page('/two');
    expect(await screen.findByText('1 certificates', {}, { timeout: 3000 })).toBeVisible();
    expect(screen.queryByRole('alert')).toBeNull();
  });
  it('keeps the page when a later refresh fails', async () => {
    server.mockResolvedValue(answer(200, [1, 2]));
    page('/three');
    await screen.findByText('2 certificates');
    await act(() => new Promise((done) => setTimeout(done, 400)));
    server.mockImplementation(async () => answer(500));
    fireEvent.click(screen.getByRole('button', { name: 'Refresh list' }));
    expect(await screen.findByText('We couldn’t refresh this page.', {}, { timeout: 3000 })).toBeVisible();
    expect(screen.queryByText('This page didn’t load')).toBeNull();
  });
  it('ignores things a page can do without', async () => {
    server.mockImplementation(async (url: string) => (String(url).includes('notifications') ? answer(500) : answer(200, [1])));
    page('/four');
    await watchedFetch('https://x.supabase.co/rest/v1/notifications', { headers: { 'x-extra': '1' } });
    expect(new Headers(server.mock.calls.find(([url]) => url.includes('notifications'))![1].headers).has('x-extra')).toBe(false);
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('A sign-in that ran out', () => {
  it('is renewed once and the request is sent again', async () => {
    onExpired(async () => 'new.good.token');
    server.mockResolvedValueOnce(answer(401)).mockResolvedValue(answer(200, [1]));
    const got = await watchedFetch(URL_, { headers: { Authorization: 'Bearer old.bad.token' } });
    expect(got.status).toBe(200);
    expect(new Headers(server.mock.calls[1][1].headers).get('authorization')).toBe('Bearer new.good.token');
  });
  it('never shows nothing there when it is still refused', async () => {
    onExpired(async () => 'new.good.token');
    server.mockImplementation(async () => answer(401));
    const Private: React.FC = () => {
      const [text, setText] = useState('Loading');
      useEffect(() => { void watchedFetch(URL_, { headers: { Authorization: 'Bearer old.bad.token' } }).then(() => setText('0 certificates')); }, []);
      return <p>{text}</p>;
    };
    render(<MemoryRouter initialEntries={['/five']}><PageGate><Private /></PageGate></MemoryRouter>);
    expect(await screen.findByText('This page didn’t load')).toBeVisible();
    expect(screen.getByText('0 certificates')).not.toBeVisible();
  });
  it('goes back only to pages that kind of account can open', () => {
    saveNext('/dashboard/volunteer/my-gigs/1?do=send');
    expect(takeNext('volunteer')).toBe('/dashboard/volunteer/my-gigs/1?do=send');
    expect(takeNext('volunteer')).toBeNull();
    for (const [path, role] of [['/hq/people', 'volunteer'], ['/dashboard/org', 'volunteer'], ['//evil.com', 'admin'], ['https://evil.com/dashboard', 'admin']]) {
      saveNext(path);
      expect(takeNext(role)).toBeNull();
    }
  });
});

describe('What HQ hears about', () => {
  it('has no names, emails, ids or typed words', () => {
    expect(clean('Key (email)=(ade@x.ng) for 64433e45-6048-4021-a4c5-7530b95d2dc8 "Ade Obi" 08031234567')).not.toMatch(/ade|obi|64433|0803/i);
    expect(pageShape('/volunteer/ade-obi-1')).toBe('/volunteer/:name');
    expect(pageShape('/dashboard/volunteer/my-gigs/64433e45-6048-4021-a4c5-7530b95d2dc8')).toBe('/dashboard/volunteer/my-gigs/:id');
  });
  it('gets a broken request once, not every time', async () => {
    const heard = vi.fn().mockResolvedValue(true);
    onReport(heard);
    server.mockImplementation(async () => answer(400, { code: '42703', message: 'column gigs.nope does not exist' }));
    await watchedFetch(URL_.replace('certificates', 'gigs'));
    await watchedFetch(URL_.replace('certificates', 'gigs'));
    const same = () => heard.mock.calls.filter(([one]) => one.detail.includes('GET gigs: 400 42703'));
    await waitFor(() => expect(same()).toHaveLength(1));
  });
});

describe('Words people type', () => {
  const Form: React.FC<{ who: string }> = ({ who }) => {
    const [text, setText] = useState('');
    const forget = useDraft(who, text || null, setText);
    return <><input aria-label="Why" value={text} onChange={(e) => setText(e.target.value)} /><button onClick={() => { setText(''); forget(); }}>Sent</button></>;
  };
  it('are still there after the page closes, only for that person, until sent', () => {
    const first = render(<Form who="ade" />);
    fireEvent.change(screen.getByLabelText('Why'), { target: { value: 'I taught maths' } });
    first.unmount();
    const other = render(<Form who="bola" />);
    expect(screen.getByLabelText('Why')).toHaveValue('');
    other.unmount();
    const again = render(<Form who="ade" />);
    expect(screen.getByLabelText('Why')).toHaveValue('I taught maths');
    fireEvent.click(screen.getByText('Sent'));
    again.unmount();
    render(<Form who="ade" />);
    expect(screen.getByLabelText('Why')).toHaveValue('');
  });
  it('never see a technical message', () => {
    expect(plain({ message: 'new row violates row-level security policy', code: '42501' }, 'Not sent yet.')).toBe('Not sent yet.');
    expect(plain({ message: 'Sign up closed yesterday.', code: 'P0001' })).toBe('Sign up closed yesterday.');
    expect(plain(new TypeError('Failed to fetch'))).toMatch(/couldn’t reach Ralvo/);
    expect(plain({ message: 'TypeError: Failed to fetch: it took too long', code: '' })).toMatch(/too long/);
  });
});
