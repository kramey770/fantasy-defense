CREATE TABLE IF NOT EXISTS public.league_member_customizations (
  member_id uuid PRIMARY KEY REFERENCES public.league_members(id) ON DELETE CASCADE,
  primary_color text NOT NULL DEFAULT '#1769ff' CHECK (primary_color ~ '^#[0-9A-Fa-f]{6}$'),
  secondary_color text NOT NULL DEFAULT '#ffd43b' CHECK (secondary_color ~ '^#[0-9A-Fa-f]{6}$'),
  accent_color text NOT NULL DEFAULT '#e85d3f' CHECK (accent_color ~ '^#[0-9A-Fa-f]{6}$'),
  tagline text CHECK (tagline IS NULL OR char_length(tagline) <= 60),
  team_image_path text,
  featured_player_ids text[] NOT NULL DEFAULT '{}'::text[],
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (cardinality(featured_player_ids) <= 3)
);

INSERT INTO public.league_member_customizations (member_id, primary_color, secondary_color)
SELECT id, primary_color, secondary_color
FROM public.league_members
ON CONFLICT (member_id) DO NOTHING;

REVOKE ALL PRIVILEGES ON TABLE public.league_member_customizations FROM anon, authenticated, PUBLIC;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('team-images', 'team-images', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Team images are publicly readable" ON storage.objects;
CREATE POLICY "Team images are publicly readable"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'team-images');

DROP POLICY IF EXISTS "Users can upload their own team images" ON storage.objects;
CREATE POLICY "Users can upload their own team images"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'team-images' AND (storage.foldername(name))[1] = (SELECT auth.uid()::text));

DROP POLICY IF EXISTS "Users can update their own team images" ON storage.objects;
CREATE POLICY "Users can update their own team images"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'team-images' AND (storage.foldername(name))[1] = (SELECT auth.uid()::text))
  WITH CHECK (bucket_id = 'team-images' AND (storage.foldername(name))[1] = (SELECT auth.uid()::text));

DROP POLICY IF EXISTS "Users can delete their own team images" ON storage.objects;
CREATE POLICY "Users can delete their own team images"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'team-images' AND (storage.foldername(name))[1] = (SELECT auth.uid()::text));
