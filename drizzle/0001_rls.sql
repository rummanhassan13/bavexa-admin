-- Lock every console table away from Supabase's public Data API.
-- The console reads and writes only through its own server, over a direct
-- Postgres connection as the table owner (which RLS does not restrict).
-- With RLS on and no policies, the anon and authenticated API roles see nothing.
DO $$
DECLARE t record;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.tablename);
  END LOOP;
END $$;
