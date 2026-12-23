import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import Home from './Home';
import type { PublicGig } from '../lib/publicGigs';

const { getLatestGigs, findCertificate } = vi.hoisted(() => ({ getLatestGigs: vi.fn(), findCertificate: vi.fn() }));

vi.mock('react-helmet-async', () => ({ Helmet: () => null }));
vi.mock('../lib/supabase', () => ({ supabase: {} }));
vi.mock('../lib/certificates', () => ({ findCertificate }));
vi.mock('../lib/publicGigs', async (original) => ({ ...(await original<typeof import('../lib/publicGigs')>()), getLatestGigs }));

const gig = (id: string, more: Partial<PublicGig> = {}): PublicGig => ({
  id,
  slug: id,
  title: `Gig ${id}`,
  location: 'Bodija, Ibadan',
  date_start: '2027-01-09T07:00:00Z',
  hours_required: 5,
  image_url: null,
  organizations: { name: 'Clean Streets', verification_status: 'verified' },
  ...more,
});

const renderHome = () =>
  render(
    <MemoryRouter>
      <Home />
    </MemoryRouter>,
  );

beforeEach(() => {
  getLatestGigs.mockReset().mockResolvedValue([]);
  findCertificate.mockReset();
});

describe('Home: links', () => {
  it('every section the header points at exists', () => {
    const { container } = renderHome();
    for (const id of ['gigs', 'how', 'certificate', 'ngos']) expect(container.querySelector(`#${id}`)).not.toBeNull();
  });

  it('organisations go straight to their sign-up', () => {
    renderHome();
    expect(screen.getByRole('link', { name: /post a gig/i })).toHaveAttribute('href', '/signup?role=org');
  });

  it('has no dead links', () => {
    renderHome();
    expect(screen.getAllByRole('link').filter((link) => link.getAttribute('href') === '#')).toHaveLength(0);
  });
});

describe('Home: gigs', () => {
  it('says so when there are none, and offers to join', async () => {
    renderHome();
    expect(await screen.findByText(/no open gigs today/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /join as a volunteer/i })).toHaveAttribute('href', '/signup?role=volunteer');
  });

  it('shows the real date, hours, place and organisation, and links to the gig', async () => {
    getLatestGigs.mockResolvedValue([gig('a1')]);
    renderHome();
    const card = await screen.findByRole('link', { name: /gig a1/i });
    expect(card).toHaveAttribute('href', '/gig/a1');
    expect(card).toHaveTextContent('Sat 9 Jan');
    expect(card).toHaveTextContent('From 8am, 5 hours');
    expect(card).toHaveTextContent('Bodija, Ibadan. With Clean Streets.');
  });

  it('filters by remote and in person, with real counts', async () => {
    getLatestGigs.mockResolvedValue([gig('a1'), gig('b2', { location: 'Remote' }), gig('c3')]);
    renderHome();
    fireEvent.click(await screen.findByRole('button', { name: 'Remote 1' }));
    expect(screen.getByText('Gig b2')).toBeInTheDocument();
    expect(screen.queryByText('Gig a1')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'In person 2' }));
    expect(screen.queryByText('Gig b2')).not.toBeInTheDocument();
  });

  it('explains when gigs cannot load', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    getLatestGigs.mockRejectedValue(new Error('offline'));
    renderHome();
    expect(await screen.findByText(/couldn’t load the gigs/i)).toBeInTheDocument();
  });
});

describe('Home: certificate check', () => {
  const check = (code: string) => {
    fireEvent.change(screen.getByLabelText(/certificate code/i), { target: { value: code } });
    fireEvent.click(screen.getByRole('button', { name: /check it/i }));
  };

  it('marks the card as a sample until a real one is found', async () => {
    findCertificate.mockResolvedValue({ name: 'Ngozi A.', gig: 'Beach clean', org: 'Clean Streets', date: '01/12/2026', code: 'SH-1' });
    renderHome();
    expect(screen.getByText('Sample certificate')).toBeInTheDocument();
    check('sh-1');
    expect(await screen.findByText('Ngozi A.')).toBeInTheDocument();
    expect(screen.getByText('Verified')).toBeInTheDocument();
  });

  it('never calls an unknown code verified', async () => {
    findCertificate.mockResolvedValue(null);
    renderHome();
    check('SH-2941-XYZ');
    expect(await screen.findByText(/don’t have a certificate with that code/i)).toBeInTheDocument();
    expect(screen.queryByText('Verified')).not.toBeInTheDocument();
  });

  it('asks for a code before looking', async () => {
    renderHome();
    fireEvent.click(screen.getByRole('button', { name: /check it/i }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/type the code/i));
    expect(findCertificate).not.toHaveBeenCalled();
  });
});
