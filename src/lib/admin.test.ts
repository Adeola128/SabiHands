import { describe, expect, it, vi } from 'vitest';
vi.mock('./supabase', () => ({ supabase: {} }));
import { ago, cell, many, percent, wait } from './admin';

describe('downloaded lists', () => {
  it('stops a name that looks like a formula from running in Excel', () => {
    expect(cell('=HYPERLINK("http://x")')).toBe('"\'=HYPERLINK(""http://x"")"');
    expect(cell('+2348000000000')).toBe("'+2348000000000");
  });
  it('keeps commas, lines, numbers and blanks right', () => {
    expect(cell('Ibadan, Oyo')).toBe('"Ibadan, Oyo"');
    expect(cell(-3)).toBe('-3');
    expect(cell(null)).toBe('');
  });
});

describe('words for numbers', () => {
  it('never shows a made-up rate', () => {
    expect(percent(0, 0)).toBe('None yet');
    expect(percent(1, 3)).toBe('33%');
    expect(wait(null)).toBe('None yet');
    expect(wait(72)).toBe('3 days');
    expect(many(1, 'gig')).toBe('1 gig');
    expect(ago(null)).toBe('Never');
  });
});
