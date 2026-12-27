-- Organisations choose how their certificates look and who signs them. Nothing is removed.
-- Each certificate keeps the look and the signer it was given with, so changing them later never changes old ones.
ALTER TABLE public.certificates ADD COLUMN IF NOT EXISTS design TEXT CHECK (length(design) <= 30);
ALTER TABLE public.certificates ADD COLUMN IF NOT EXISTS colour TEXT CHECK (colour ~ '^#[0-9a-f]{6}$'); -- empty: the design's own colours
ALTER TABLE public.certificates ADD COLUMN IF NOT EXISTS signer TEXT CHECK (length(signer) <= 60);
ALTER TABLE public.certificates ADD COLUMN IF NOT EXISTS signer_role TEXT CHECK (length(signer_role) <= 60);

-- What they chose last time. It's ready for them next time.
ALTER TABLE public.organizations ADD COLUMN IF NOT EXISTS certificate_design TEXT CHECK (length(certificate_design) <= 30);
ALTER TABLE public.organizations ADD COLUMN IF NOT EXISTS certificate_colour TEXT CHECK (certificate_colour ~ '^#[0-9a-f]{6}$');
ALTER TABLE public.organizations ADD COLUMN IF NOT EXISTS certificate_signer TEXT CHECK (length(certificate_signer) <= 60);
ALTER TABLE public.organizations ADD COLUMN IF NOT EXISTS certificate_signer_role TEXT CHECK (length(certificate_signer_role) <= 60);
GRANT UPDATE (certificate_design, certificate_colour, certificate_signer, certificate_signer_role) ON public.organizations TO authenticated;

NOTIFY pgrst, 'reload schema';
