-- A seller can remove an unpaid auction from their list. It is kept for the records, just hidden.
ALTER TABLE auction_items ADD COLUMN IF NOT EXISTS archived boolean NOT NULL DEFAULT false;
