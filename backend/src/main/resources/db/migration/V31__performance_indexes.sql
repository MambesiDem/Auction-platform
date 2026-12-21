-- Performance indexes for the queries the app runs most, including the background jobs that
-- run every few seconds. Postgres does not index foreign keys on its own.
--
-- Every index is created only if its table and ALL its columns exist, and with IF NOT EXISTS,
-- so this script cannot fail on a database whose columns differ from what is expected: an
-- index whose columns are not found is skipped with a notice instead of stopping the app.
DO $$
DECLARE
    spec  record;
    col   text;
    found boolean;
BEGIN
    FOR spec IN
        SELECT * FROM (VALUES
            -- Bids: highest bid per auction, and "my bids".
            ('idx_bids_auction_amount'::text,       'bids'::text,             'auction_id, amount DESC'::text,       'auction_id,amount'::text),
            ('idx_bids_user_auction',               'bids',                   'user_id, auction_id',                 'user_id,auction_id'),

            -- Auctions: open/due-to-close scans (every 5 seconds), seller and winner lists.
            ('idx_auction_items_active_end',        'auction_items',          'is_active, end_time',                 'is_active,end_time'),
            ('idx_auction_items_owner_start',       'auction_items',          'owner_id, start_time DESC',           'owner_id,start_time'),
            ('idx_auction_items_winner',            'auction_items',          'winner_id',                           'winner_id'),
            ('idx_auction_items_start',             'auction_items',          'start_time DESC',                     'start_time'),

            -- Orders: buyer's list, lookups by auction, payment-expiry sweeps.
            ('idx_orders_buyer_created',            'orders',                 'buyer_id, created_at DESC',           'buyer_id,created_at'),
            ('idx_orders_auction',                  'orders',                 'auction_id',                          'auction_id'),
            ('idx_orders_status_deadline',          'orders',                 'status, payment_deadline',            'status,payment_deadline'),
            ('idx_orders_product_listing',          'orders',                 'product_listing_id',                  'product_listing_id'),

            -- Payments: per buyer/seller/auction/order, settlement sweeps, PayFast notifications.
            ('idx_payments_buyer',                  'payments',               'buyer_id',                            'buyer_id'),
            ('idx_payments_seller',                 'payments',               'seller_id',                           'seller_id'),
            ('idx_payments_auction',                'payments',               'auction_id',                          'auction_id'),
            ('idx_payments_order',                  'payments',               'order_id',                            'order_id'),
            ('idx_payments_status_release',         'payments',               'status, release_due_at',              'status,release_due_at'),
            ('idx_payments_payfast_id',             'payments',               'payfast_payment_id',                  'payfast_payment_id'),
            ('idx_payment_events_payment',          'payment_events',         'payment_id',                          'payment_id'),

            -- Deliveries: driver job board and per-person lists.
            ('idx_deliveries_driver',               'deliveries',             'driver_id',                           'driver_id'),
            ('idx_deliveries_buyer',                'deliveries',             'buyer_id',                            'buyer_id'),
            ('idx_deliveries_seller',               'deliveries',             'seller_id',                           'seller_id'),
            ('idx_deliveries_status',               'deliveries',             'status',                              'status'),

            -- Messages: threads, inbox and unread counts.
            ('idx_messages_thread_sent',            'messages',               'thread_id, sent_at',                  'thread_id,sent_at'),
            ('idx_messages_receiver_read',          'messages',               'receiver_id, "read"',                 'receiver_id,read'),
            ('idx_messages_sender',                 'messages',               'sender_id',                           'sender_id'),

            -- Watchlist and runner-up offers.
            ('idx_watchlist_user_auction',          'watchlist',              'user_id, auction_id',                 'user_id,auction_id'),
            ('idx_watchlist_auction',               'watchlist',              'auction_id',                          'auction_id'),
            ('idx_runner_up_status_expires',        'runner_up_offers',       'status, expires_at',                  'status,expires_at'),
            ('idx_runner_up_buyer',                 'runner_up_offers',       'buyer_id',                            'buyer_id'),

            -- Buy Now listings: the browse page and category filter.
            ('idx_product_listings_status_created', 'product_listings',       'status, created_at DESC',             'status,created_at'),
            ('idx_product_listings_status_category','product_listings',       'status, category',                    'status,category'),
            ('idx_product_listings_seller',         'product_listings',       'seller_id',                           'seller_id'),

            -- Disputes.
            ('idx_case_events_case',                'case_events',            'case_id',                             'case_id')
        ) AS t(idx_name, tbl, definition, needed)
    LOOP
        found := true;
        FOREACH col IN ARRAY string_to_array(spec.needed, ',') LOOP
            IF NOT EXISTS (
                SELECT 1 FROM information_schema.columns c
                WHERE c.table_schema = current_schema()
                  AND c.table_name = spec.tbl
                  AND c.column_name = col
            ) THEN
                found := false;
            END IF;
        END LOOP;

        IF found THEN
            EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON %I (%s)', spec.idx_name, spec.tbl, spec.definition);
        ELSE
            RAISE NOTICE 'Skipped index % : table or column not found', spec.idx_name;
        END IF;
    END LOOP;
END $$;
