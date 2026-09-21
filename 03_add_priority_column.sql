ALTER TABLE public.defects ADD COLUMN IF NOT EXISTS priority TEXT DEFAULT 'Medium';
