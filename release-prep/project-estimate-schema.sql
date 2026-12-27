-- Additive schema change. Existing rows remain unchanged and ineligible.
-- Existing RLS and service-role privileges remain in force.
ALTER TABLE public.mia_saved_makeovers
  ADD COLUMN IF NOT EXISTS scope text CHECK (scope IN ('home','personal','creative')),
  ADD COLUMN IF NOT EXISTS design_brief text CHECK (char_length(design_brief) <= 1500 AND scope = 'home'),
  ADD COLUMN IF NOT EXISTS project_estimate jsonb CHECK (jsonb_typeof(project_estimate) = 'object' AND scope = 'home'),
  ADD COLUMN IF NOT EXISTS estimate_attempts integer NOT NULL DEFAULT 0 CHECK (estimate_attempts BETWEEN 0 AND 3),
  ADD COLUMN IF NOT EXISTS estimate_claimed_at timestamptz;
NOTIFY pgrst, 'reload schema';
