-- Disputes become a full workflow: a category, the buyer's participation,
-- photo evidence on both sides, a supplier response, withdrawal, and a refund.
ALTER TABLE disputes
    ADD COLUMN category TEXT NOT NULL DEFAULT 'other',
    ADD COLUMN participation_id UUID REFERENCES order_participations (id) ON DELETE SET NULL,
    ADD COLUMN photos TEXT[] NOT NULL DEFAULT '{}',
    ADD COLUMN supplier_response TEXT NOT NULL DEFAULT '',
    ADD COLUMN supplier_photos TEXT[] NOT NULL DEFAULT '{}',
    ADD COLUMN supplier_responded_at TIMESTAMPTZ,
    ADD COLUMN refund_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
    ADD CONSTRAINT disputes_category_check
        CHECK (category IN ('damaged', 'short', 'wrong_item', 'not_delivered', 'other')),
    ADD CONSTRAINT disputes_refund_amount_check CHECK (refund_amount >= 0);

ALTER TABLE disputes DROP CONSTRAINT disputes_status_check;
ALTER TABLE disputes
    ADD CONSTRAINT disputes_status_check CHECK (status IN ('open', 'resolved', 'withdrawn'));

-- Link existing disputes to the opener's participation on that order.
UPDATE disputes d
SET participation_id = p.id
FROM order_participations p
WHERE p.order_id = d.order_id AND p.user_id = d.opened_by AND d.participation_id IS NULL;

CREATE INDEX disputes_participation_id_idx ON disputes (participation_id);

-- Refunds granted through disputes, per participation. Payment status stays
-- 'paid'; the refunded part is tracked here.
ALTER TABLE order_participations
    ADD COLUMN refunded_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
    ADD COLUMN refunded_at TIMESTAMPTZ,
    ADD COLUMN receipt_auto_confirmed BOOLEAN NOT NULL DEFAULT false,
    -- What the buyer paid, recorded at payment. NULL for payments made before
    -- this column existed; those are recomputed from the price tiers.
    ADD COLUMN amount_paid NUMERIC(12, 2),
    ADD CONSTRAINT order_participations_refunded_amount_check CHECK (refunded_amount >= 0);
