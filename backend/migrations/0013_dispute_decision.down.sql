ALTER TABLE disputes
    DROP CONSTRAINT IF EXISTS disputes_decision_check,
    DROP COLUMN IF EXISTS decision;
