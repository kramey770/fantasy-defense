CREATE TABLE IF NOT EXISTS public.league_chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  league_id uuid NOT NULL REFERENCES public.leagues(id) ON DELETE CASCADE,
  member_id uuid NOT NULL REFERENCES public.league_members(id) ON DELETE CASCADE,
  message text NOT NULL CHECK (char_length(message) BETWEEN 1 AND 500),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS league_chat_messages_recent_idx
  ON public.league_chat_messages (league_id, created_at DESC);

REVOKE ALL PRIVILEGES ON TABLE public.league_chat_messages FROM anon, authenticated, PUBLIC;