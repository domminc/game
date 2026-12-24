BEGIN;

CREATE TABLE IF NOT EXISTS orchard_players (
    id uuid PRIMARY KEY,
    state jsonb NOT NULL CHECK (jsonb_typeof(state) = 'object'),
    revision integer NOT NULL DEFAULT 0 CHECK (revision >= 0),
    last_request_id text,
    last_result jsonb,
    garden_key text,
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS orchard_completions (
    player_id uuid NOT NULL REFERENCES orchard_players(id) ON DELETE CASCADE,
    level integer NOT NULL CHECK (level BETWEEN 1 AND 30),
    coins integer NOT NULL CHECK (coins >= 0),
    stars integer NOT NULL CHECK (stars BETWEEN 1 AND 3),
    completed_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (player_id, level)
);

COMMIT;
