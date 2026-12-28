ALTER TABLE public.mia_saved_makeovers
  DROP CONSTRAINT mia_saved_makeovers_check,
  DROP CONSTRAINT mia_saved_makeovers_check1,
  ADD CONSTRAINT mia_saved_makeovers_home_brief_check CHECK (design_brief IS NULL OR (scope IS NOT DISTINCT FROM 'home' AND char_length(design_brief) <= 1500)),
  ADD CONSTRAINT mia_saved_makeovers_home_estimate_check CHECK (project_estimate IS NULL OR (scope IS NOT DISTINCT FROM 'home' AND jsonb_typeof(project_estimate) = 'object'));
NOTIFY pgrst, 'reload schema';
