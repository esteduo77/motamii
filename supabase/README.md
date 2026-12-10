# Supabase setup for Motamii Studio

1. Create a Supabase project.
2. Open **Project Settings → API** and copy the Project URL and publishable key (or legacy anon key).
3. Copy `.env.example` to `.env.local` and fill in those two values.
4. In the Supabase SQL Editor, run `migrations/0001_initial_schema.sql`.
5. Restart the Vite development server after changing environment variables.

The browser client uses only the publishable/anon key. Row Level Security is enabled on every application table. Never expose a service-role key, database password, or other secret in frontend code or a `VITE_` variable.

## What this schema provides

- Private user profiles.
- User-owned projects with a JSON document format.
- Project version history foundation.
- Per-project cloud variables and structured cloud records.
- Initial game-room and player tables.

## Important limitations

The current SQL is a secure starting point, not a finished public multiplayer backend. Room discovery, joining, player presence, rate limits, moderation, server-authoritative game state, and public project sharing need dedicated policies and trusted server-side functions before production. Do not loosen RLS to make a demo work.

The client helpers in `src/lib/supabase.js` provide basic project and cloud-variable operations after the project is configured and the user is authenticated.
