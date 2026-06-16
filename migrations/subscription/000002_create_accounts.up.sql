CREATE TABLE IF NOT EXISTS accounts (
    id            TEXT        NOT NULL PRIMARY KEY,
    owner_user_id TEXT        NOT NULL UNIQUE,   -- one account per identity user
    status        TEXT        NOT NULL DEFAULT 'active'
                              CHECK (status IN ('active', 'suspended', 'closed')),
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS account_seats (
    account_id TEXT        NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    user_id    TEXT        NOT NULL,
    role       TEXT        NOT NULL CHECK (role IN ('owner', 'member')),
    added_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (account_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_accounts_owner ON accounts (owner_user_id);
CREATE INDEX IF NOT EXISTS idx_seats_account  ON account_seats (account_id);
CREATE INDEX IF NOT EXISTS idx_seats_user     ON account_seats (user_id);
