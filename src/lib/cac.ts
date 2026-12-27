/** The database keeps the same rule in public.cac_ok(). Change both together. */
export const cacOk = (typed: string) => /^(CAC)?(RC|BN|IT|LP|LLP)?(NO)?\d{4,9}$/.test(typed.replace(/[^a-z0-9]/gi, '').toUpperCase());
/** What is wrong with it, or nothing. Leaving it empty is fine. */
export const checkCac = (typed: string) => (!typed.trim() || cacOk(typed) ? '' : 'That doesn’t look like a CAC number. It looks like RC 1234567, BN 1234567 or IT 12345.');
