-- What a business tells the others in its orders, and when its password last
-- changed (sessions issued before that moment stop working).
ALTER TABLE users
    ADD COLUMN description TEXT NOT NULL DEFAULT '',
    ADD COLUMN phone TEXT NOT NULL DEFAULT '',
    ADD COLUMN password_changed_at TIMESTAMPTZ NULL;
