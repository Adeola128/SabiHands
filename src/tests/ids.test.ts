import { describe, expect, it } from 'vitest';
import { idOrSlug } from '../lib/ids';

describe('idOrSlug', () => {
  it('looks up a readable link by its name', () => {
    expect(idOrSlug('content-writer')).toBe('slug');
    expect(idOrSlug('2026-beach-clean')).toBe('slug');
  });
  it('looks up an ID by ID', () => {
    expect(idOrSlug('0f8fad5b-d9cb-469f-a165-70867728950e')).toBe('id');
  });
});
