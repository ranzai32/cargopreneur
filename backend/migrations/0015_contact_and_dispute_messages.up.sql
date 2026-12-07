-- How buyers reach a supplier. Empty means "use the supplier's login email".
ALTER TABLE suppliers
    ADD COLUMN contact_email TEXT NOT NULL DEFAULT '',
    ADD COLUMN contact_phone TEXT NOT NULL DEFAULT '';

-- The conversation on a dispute after it is opened: the buyer, the supplier
-- and admins can each add messages while it is open.
CREATE TABLE dispute_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    dispute_id UUID NOT NULL REFERENCES disputes (id) ON DELETE CASCADE,
    author_id UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    author_role TEXT NOT NULL,
    body TEXT NOT NULL,
    photos TEXT[] NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT dispute_messages_author_role_check CHECK (author_role IN ('buyer', 'supplier', 'admin'))
);

CREATE INDEX dispute_messages_dispute_id_idx ON dispute_messages (dispute_id, created_at);
