-- Run this in your Supabase SQL Editor

-- 1. Create Tables (using IF NOT EXISTS to prevent errors if you run it multiple times)
CREATE TABLE IF NOT EXISTS users (
  id UUID REFERENCES auth.users(id) PRIMARY KEY,
  email TEXT NOT NULL,
  "displayName" TEXT,
  role TEXT DEFAULT 'user'
);

CREATE TABLE IF NOT EXISTS projects (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS releases (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  "projectId" UUID REFERENCES projects(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  status TEXT DEFAULT 'Planning',
  "testPlan" TEXT
);

CREATE TABLE IF NOT EXISTS "testCases" (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  "displayId" TEXT,
  "releaseId" UUID REFERENCES releases(id) ON DELETE CASCADE,
  suite TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  "expectedResult" TEXT,
  "actualResult" TEXT,
  comments TEXT,
  priority TEXT,
  status TEXT DEFAULT 'Untested',
  "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  "imageUrls" JSONB DEFAULT '[]'::jsonb
);

CREATE TABLE IF NOT EXISTS defects (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  "displayId" TEXT,
  "releaseId" UUID REFERENCES releases(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  status TEXT DEFAULT 'Open',
  severity TEXT DEFAULT 'Minor',
  "testCaseId" UUID REFERENCES "testCases"(id) ON DELETE SET NULL,
  "createdAt" TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  "imageUrls" JSONB DEFAULT '[]'::jsonb
);

-- 2. Storage Bucket (use PL/pgSQL to ignore if exists)
DO $$
BEGIN
    INSERT INTO storage.buckets (id, name, public) VALUES ('images', 'images', true);
EXCEPTION
    WHEN unique_violation THEN
        -- The bucket already exists, ignore
END $$;

-- 3. Row Level Security (RLS)
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE releases ENABLE ROW LEVEL SECURITY;
ALTER TABLE "testCases" ENABLE ROW LEVEL SECURITY;
ALTER TABLE defects ENABLE ROW LEVEL SECURITY;

-- Drop policies first to avoid "already exists" errors if re-running
DROP POLICY IF EXISTS "Allow all actions for authenticated users" ON users;
DROP POLICY IF EXISTS "Allow all actions for authenticated users" ON projects;
DROP POLICY IF EXISTS "Allow all actions for authenticated users" ON releases;
DROP POLICY IF EXISTS "Allow all actions for authenticated users" ON "testCases";
DROP POLICY IF EXISTS "Allow all actions for authenticated users" ON defects;
DROP POLICY IF EXISTS "Allow authenticated uploads" ON storage.objects;
DROP POLICY IF EXISTS "Allow public viewing" ON storage.objects;

-- Recreate policies
CREATE POLICY "Allow all actions for authenticated users" ON users FOR ALL TO authenticated USING (true);
CREATE POLICY "Allow all actions for authenticated users" ON projects FOR ALL TO authenticated USING (true);
CREATE POLICY "Allow all actions for authenticated users" ON releases FOR ALL TO authenticated USING (true);
CREATE POLICY "Allow all actions for authenticated users" ON "testCases" FOR ALL TO authenticated USING (true);
CREATE POLICY "Allow all actions for authenticated users" ON defects FOR ALL TO authenticated USING (true);

-- Storage Policy
CREATE POLICY "Allow authenticated uploads" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'images');
CREATE POLICY "Allow public viewing" ON storage.objects FOR SELECT USING (bucket_id = 'images');

-- 4. Auth Trigger for new users
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger AS $$
BEGIN
  INSERT INTO public.users (id, email, "displayName", role)
  VALUES (new.id, new.email, new.raw_user_meta_data->>'displayName', 'admin');
  -- Making first user admin, subsequent users can also be admins for ease of use right now.
  RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE PROCEDURE public.handle_new_user();

