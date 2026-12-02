-- NIGHTFALL — The Village of Shadows
-- Optional Supabase / PostgreSQL Schema Migration (for standalone Supabase + Vercel deployments)
-- Note: The live AI Studio server runs directly via Express + WebSocket (server.ts) with atomic state persistence.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS nightfall_rooms (
  id TEXT PRIMARY KEY DEFAULT 'VILLAGE',
  room_active BOOLEAN NOT NULL DEFAULT FALSE,
  pin_hash TEXT NOT NULL,
  phase TEXT NOT NULL DEFAULT 'INACTIVE',
  game_number INTEGER NOT NULL DEFAULT 0,
  round_number INTEGER NOT NULL DEFAULT 0,
  phase_ends_at TIMESTAMPTZ,
  voting_round INTEGER NOT NULL DEFAULT 1,
  tied_candidate_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  settings JSONB NOT NULL DEFAULT '{}'::jsonb,
  eros_chosen_ids JSONB,
  pending_hunter_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  after_hunter_phase TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS nightfall_players (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id TEXT NOT NULL REFERENCES nightfall_rooms(id) ON DELETE CASCADE,
  session_token TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  is_host BOOLEAN NOT NULL DEFAULT FALSE,
  is_moderator BOOLEAN NOT NULL DEFAULT FALSE,
  is_alive BOOLEAN NOT NULL DEFAULT TRUE,
  connected BOOLEAN NOT NULL DEFAULT TRUE,
  role TEXT,
  team TEXT,
  is_lover BOOLEAN NOT NULL DEFAULT FALSE,
  lover_partner_id UUID REFERENCES nightfall_players(id),
  gambler_score INTEGER NOT NULL DEFAULT 0,
  gambler_won BOOLEAN NOT NULL DEFAULT FALSE,
  last_detective_target_id UUID,
  last_doctor_self_protected BOOLEAN NOT NULL DEFAULT FALSE,
  hunter_shot_used BOOLEAN NOT NULL DEFAULT FALSE,
  voted_target_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (room_id, name)
);

CREATE TABLE IF NOT EXISTS nightfall_night_actions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id TEXT NOT NULL REFERENCES nightfall_rooms(id) ON DELETE CASCADE,
  game_number INTEGER NOT NULL,
  round_number INTEGER NOT NULL,
  actor_id UUID NOT NULL REFERENCES nightfall_players(id) ON DELETE CASCADE,
  role TEXT NOT NULL,
  target_id UUID NOT NULL REFERENCES nightfall_players(id),
  second_target_id UUID REFERENCES nightfall_players(id),
  guess_is_mafia BOOLEAN,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (room_id, game_number, round_number, actor_id)
);

CREATE TABLE IF NOT EXISTS nightfall_chats (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id TEXT NOT NULL REFERENCES nightfall_rooms(id) ON DELETE CASCADE,
  game_number INTEGER NOT NULL,
  channel TEXT NOT NULL CHECK (channel IN ('GENERAL', 'MAFIA', 'LOVERS', 'GHOST')),
  sender_id UUID REFERENCES nightfall_players(id) ON DELETE SET NULL,
  sender_name TEXT NOT NULL,
  text TEXT NOT NULL,
  is_system BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS nightfall_private_notices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id UUID NOT NULL REFERENCES nightfall_players(id) ON DELETE CASCADE,
  game_number INTEGER NOT NULL,
  night_number INTEGER NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  tone TEXT NOT NULL DEFAULT 'info',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS nightfall_game_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id TEXT NOT NULL REFERENCES nightfall_rooms(id) ON DELETE CASCADE,
  game_number INTEGER NOT NULL,
  winning_teams JSONB NOT NULL,
  reason_text TEXT NOT NULL,
  lovers_won BOOLEAN NOT NULL DEFAULT FALSE,
  eros_won BOOLEAN NOT NULL DEFAULT FALSE,
  gambler_won BOOLEAN NOT NULL DEFAULT FALSE,
  players_snapshot JSONB NOT NULL,
  ended_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Enable Row Level Security so clients cannot query secret roles or private chats directly
ALTER TABLE nightfall_rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE nightfall_players ENABLE ROW LEVEL SECURITY;
ALTER TABLE nightfall_night_actions ENABLE ROW LEVEL SECURITY;
ALTER TABLE nightfall_chats ENABLE ROW LEVEL SECURITY;
ALTER TABLE nightfall_private_notices ENABLE ROW LEVEL SECURITY;
ALTER TABLE nightfall_game_history ENABLE ROW LEVEL SECURITY;

-- Example RLS policies keyed on request header x-session-token (when using Edge Functions / custom JWT claims)
CREATE POLICY "Read public game history"
  ON nightfall_game_history FOR SELECT
  USING (true);

CREATE POLICY "Read own private notices"
  ON nightfall_private_notices FOR SELECT
  USING (
    player_id IN (
      SELECT id FROM nightfall_players
      WHERE session_token = current_setting('request.headers', true)::json->>'x-session-token'
    )
  );

CREATE POLICY "Read authorized chats only"
  ON nightfall_chats FOR SELECT
  USING (
    channel = 'GENERAL'
    OR (
      channel = 'MAFIA' AND EXISTS (
        SELECT 1 FROM nightfall_players p
        WHERE p.session_token = current_setting('request.headers', true)::json->>'x-session-token'
          AND p.team = 'VAMPIR_MAFIYASI'
      )
    )
    OR (
      channel = 'LOVERS' AND EXISTS (
        SELECT 1 FROM nightfall_players p
        WHERE p.session_token = current_setting('request.headers', true)::json->>'x-session-token'
          AND p.is_lover = TRUE
      )
    )
    OR (
      channel = 'GHOST' AND EXISTS (
        SELECT 1 FROM nightfall_players p
        WHERE p.session_token = current_setting('request.headers', true)::json->>'x-session-token'
          AND p.is_alive = FALSE
      )
    )
  );
