CREATE TABLE IF NOT EXISTS pulse_accounts (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    email text UNIQUE NOT NULL,
    salt bytea NOT NULL,
    password_hash bytea NOT NULL,
    preferences jsonb NOT NULL DEFAULT '{"locations":[],"industries":[],"interests":[],"objectives":[],"indicators":[]}',
    saved text[] NOT NULL DEFAULT '{}'
);
CREATE TABLE IF NOT EXISTS pulse_sessions (
    token_hash bytea PRIMARY KEY,
    owner_id bigint NOT NULL REFERENCES pulse_accounts(id) ON DELETE CASCADE,
    expires_at timestamptz NOT NULL DEFAULT now()+interval '7 days'
);
CREATE INDEX IF NOT EXISTS pulse_session_owner ON pulse_sessions(owner_id);
CREATE INDEX IF NOT EXISTS pulse_session_expiry ON pulse_sessions(expires_at);
CREATE TABLE IF NOT EXISTS pulse_limits (
    bucket bytea PRIMARY KEY,
    hits integer NOT NULL DEFAULT 1,
    until_at timestamptz NOT NULL DEFAULT now()+interval '1 minute'
);
