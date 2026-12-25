import { describe, expect, it, vi } from 'vitest';
vi.mock('./supabase', () => ({ supabase: {} }));
import { cvName, cvProblem, isPrivateCv } from './cv';

const file = (name: string, size = 1000) => ({ name, size }) as File;
describe('CV files', () => {
  it('takes PDF and Word up to 5 MB, whatever the phone calls them', () => {
    expect(cvProblem(file('My CV.PDF'))).toBe('');
    expect(cvProblem(file('cv.docx'))).toBe('');
    expect(cvProblem(file('photo.webp'))).toMatch(/PDF or a Word/);
    expect(cvProblem(file('cv.pdf', 6e6))).toMatch(/under 5 MB/);
    expect(cvProblem(file('cv.pdf', 0))).toMatch(/empty/);
  });
  it('knows a private address from an open one', () => {
    const own = '00000000-0000-4000-8000-000000000001/a.pdf#name=Dami+CV.pdf&size=10';
    expect(isPrivateCv(own)).toBe(true);
    expect(cvName(own)).toBe('Dami CV.pdf');
    expect(isPrivateCv('https://x.supabase.co/storage/v1/object/public/public-images/resumes/a.pdf')).toBe(false);
    expect(cvName('https://x/a.pdf')).toBe('CV');
  });
});
