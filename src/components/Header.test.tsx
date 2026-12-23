import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect } from 'vitest';
import Header from './Header';

const renderHeader = () =>
  render(
    <MemoryRouter>
      <Header />
    </MemoryRouter>,
  );

// Each link appears twice: in the bar and in the phone menu
const targets = (name: RegExp) =>
  screen.getAllByRole('link', { name, hidden: true }).map((link) => link.getAttribute('href'));

describe('Header', () => {
  it('logo goes home', () => {
    renderHeader();
    expect(screen.getByRole('link', { name: 'Ralvo' })).toHaveAttribute('href', '/');
  });

  it.each([
    [/find a gig/i, '/#gigs'],
    [/how it works/i, '/#how'],
    [/check a certificate/i, '/#certificate'],
    [/for ngos/i, '/#ngos'],
    [/sign in/i, '/login'],
    [/join free/i, '/signup'],
  ])('%s goes to %s, from any page', (name, href) => {
    renderHeader();
    expect(targets(name)).toEqual([href, href]);
  });
});
