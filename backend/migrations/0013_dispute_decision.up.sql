ALTER TABLE disputes
    ADD COLUMN decision TEXT NOT NULL DEFAULT '',
    ADD CONSTRAINT disputes_decision_check CHECK (decision IN ('', 'buyer', 'supplier'));
