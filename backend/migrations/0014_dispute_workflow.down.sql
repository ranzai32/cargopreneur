ALTER TABLE order_participations
    DROP CONSTRAINT IF EXISTS order_participations_refunded_amount_check,
    DROP COLUMN IF EXISTS amount_paid,
    DROP COLUMN IF EXISTS receipt_auto_confirmed,
    DROP COLUMN IF EXISTS refunded_at,
    DROP COLUMN IF EXISTS refunded_amount;

DROP INDEX IF EXISTS disputes_participation_id_idx;

UPDATE disputes SET status = 'resolved' WHERE status = 'withdrawn';
ALTER TABLE disputes DROP CONSTRAINT disputes_status_check;
ALTER TABLE disputes
    ADD CONSTRAINT disputes_status_check CHECK (status IN ('open', 'resolved'));

ALTER TABLE disputes
    DROP CONSTRAINT IF EXISTS disputes_refund_amount_check,
    DROP CONSTRAINT IF EXISTS disputes_category_check,
    DROP COLUMN IF EXISTS refund_amount,
    DROP COLUMN IF EXISTS supplier_responded_at,
    DROP COLUMN IF EXISTS supplier_photos,
    DROP COLUMN IF EXISTS supplier_response,
    DROP COLUMN IF EXISTS photos,
    DROP COLUMN IF EXISTS participation_id,
    DROP COLUMN IF EXISTS category;
