-- Schema for Kafe Tracker

-- Create users table
CREATE TABLE IF NOT EXISTS users (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  username TEXT UNIQUE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- PINs are never stored here: anyone can read this table.
-- Supabase Auth keeps a hash of each one.

-- Create kafes table
CREATE TABLE IF NOT EXISTS kafes (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES users(id) ON DELETE CASCADE NOT NULL,
  type TEXT NOT NULL,
  location TEXT,
  notes TEXT,
  photo_url TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Enable RLS and setup permissive policies for our simple application
-- The login screen looks people up before they sign in, so anyone can read users.
-- Don't add private columns to it.
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow anon read users" ON users FOR SELECT USING (true);

ALTER TABLE kafes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow anon select kafes" ON kafes FOR SELECT USING (true);
CREATE POLICY "Allow anon insert kafes" ON kafes FOR INSERT WITH CHECK (true);

CREATE POLICY "Allow anon update kafes" ON kafes FOR UPDATE USING (true);
CREATE POLICY "Allow anon delete kafes" ON kafes FOR DELETE USING (true);

-- Enable Realtime for the kafes table so the UI updates instantly
alter publication supabase_realtime add table kafes;

-- --------------------------------------------------------
-- STORAGE CONFIGURATION
-- --------------------------------------------------------

-- 1. Create the 'kafes' storage bucket (Set to public)
INSERT INTO storage.buckets (id, name, public) 
VALUES ('kafes', 'kafes', true)
ON CONFLICT (id) DO NOTHING;

-- 2. Allow public access to view any kafe photo
CREATE POLICY "Public Access Configuration" 
ON storage.objects FOR SELECT 
USING (bucket_id = 'kafes');

-- 3. Allow anyone using the app to upload a Kafe photo
CREATE POLICY "Allow anon uploads to Kafes bucket" 
ON storage.objects FOR INSERT 
WITH CHECK (bucket_id = 'kafes');

-- --------------------------------------------------------
-- UPDATES
-- --------------------------------------------------------

-- Add Rating Column
ALTER TABLE kafes ADD COLUMN rating INTEGER CHECK (rating >= 1 AND rating <= 8);

-- Add Rating Column
ALTER TABLE kafes ADD COLUMN rating INTEGER CHECK (rating >= 1 AND rating <= 8);

-- --------------------------------------------------------
-- REACTIONS
-- --------------------------------------------------------

-- Create reactions table
CREATE TABLE IF NOT EXISTS reactions (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  kafe_id UUID REFERENCES kafes(id) ON DELETE CASCADE NOT NULL,
  user_id UUID REFERENCES users(id) ON DELETE CASCADE NOT NULL,
  emoji TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  UNIQUE(kafe_id, user_id, emoji)
);

ALTER TABLE reactions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow anon select reactions" ON reactions FOR SELECT USING (true);
CREATE POLICY "Allow anon insert reactions" ON reactions FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow anon delete reactions" ON reactions FOR DELETE USING (true);

-- Enable Realtime for the reactions table
alter publication supabase_realtime add table reactions;
