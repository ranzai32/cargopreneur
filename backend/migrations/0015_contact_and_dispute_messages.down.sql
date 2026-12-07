DROP TABLE IF EXISTS dispute_messages;

ALTER TABLE suppliers
    DROP COLUMN IF EXISTS contact_phone,
    DROP COLUMN IF EXISTS contact_email;
