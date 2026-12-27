-- Fuller descriptions and photos for the seeded catalog, plus more products.
-- The API copies the photos into the upload folder when it starts (internal/demo).
-- A product its supplier has already edited keeps the supplier's own text and photo.

UPDATE products SET description = 'Carton of 50 self-locking mailer boxes in natural kraft. They ship flat and fold together without tape. A good size for candles, cosmetics, accessories and other small online orders.'
WHERE id = '33333333-3333-4333-8333-333333333333' AND description = 'Carton of 50 mailer boxes.';
UPDATE products SET image_url = '/uploads/aced271071ea73a20066cff0e1e54caf.jpg'
WHERE id = '33333333-3333-4333-8333-333333333333' AND image_url IS NULL;

UPDATE products SET description = 'Case of 50 washable blue towels with stitched edges. They soak up oil, grease and coolant, and hold up through repeated washing. Made for garages, workshops and print shops.'
WHERE id = '44444444-4444-4444-8444-444444444444' AND description = 'Case of 50 blue shop towels.';
UPDATE products SET image_url = '/uploads/826dc6cbd92324beb72a495ed204e638.jpg'
WHERE id = '44444444-4444-4444-8444-444444444444' AND image_url IS NULL;

UPDATE products SET description = 'Clear stretch film for wrapping pallets by hand. It clings to itself, keeps out dust and moisture, and leaves labels readable. Sold by the roll.'
WHERE id = '77777777-7777-4777-8777-777777777701' AND description = 'Clear pallet wrap sold by the roll.';
UPDATE products SET image_url = '/uploads/9bef0554dd53047ed73a0df31a9d4858.jpg'
WHERE id = '77777777-7777-4777-8777-777777777701' AND image_url IS NULL;

UPDATE products SET description = 'Bundle of 25 single-wall corrugated boxes, delivered flat. The cube shape stacks neatly on a pallet and suits mixed orders, storage and moving stock between shops.'
WHERE id = '77777777-7777-4777-8777-777777777702' AND description = 'Bundle of 25 shipping boxes.';
UPDATE products SET image_url = '/uploads/28a150fb30870c4c2c8b36251af04013.jpg'
WHERE id = '77777777-7777-4777-8777-777777777702' AND image_url IS NULL;

UPDATE products SET description = 'Case of ten 500-sheet reams of bright white letter paper. Runs cleanly in laser printers, inkjets and copiers, and is heavy enough for double-sided printing.'
WHERE id = '77777777-7777-4777-8777-777777777703' AND description = 'Case of ten reams of letter paper.';
UPDATE products SET image_url = '/uploads/85ad059f97dba2b469611259a77faa6c.jpg'
WHERE id = '77777777-7777-4777-8777-777777777703' AND image_url IS NULL;

UPDATE products SET description = 'Box of 100 powder-free, latex-free gloves with textured fingertips for grip on wet or oily parts. They fit either hand. For workshops, cleaning and counter use.'
WHERE id = '77777777-7777-4777-8777-777777777704' AND description = 'Powder-free gloves for workshop and counter use.';
UPDATE products SET image_url = '/uploads/7fcc5fefe5822ce8f2fd652f3f9bd14d.jpg'
WHERE id = '77777777-7777-4777-8777-777777777704' AND image_url IS NULL;

UPDATE products SET description = 'Streak-free concentrate for shop windows, mirrors, counters and display cases. Dilute it with water in a spray bottle, so one gallon lasts a small shop for months.'
WHERE id = '77777777-7777-4777-8777-777777777705' AND description = 'Dilute for counters and front windows.';
UPDATE products SET image_url = '/uploads/8ad93b8bd83d04eae6289bd81d018172.jpg'
WHERE id = '77777777-7777-4777-8777-777777777705' AND image_url IS NULL;

UPDATE products SET description = 'Pack of 24 soft, lint-free cloths for glass, shelves, screens and fixtures. Use them dry for dust or damp for marks. Machine washable and reusable.'
WHERE id = '77777777-7777-4777-8777-777777777706' AND description = 'Reusable cloths for glass and fixtures.';
UPDATE products SET image_url = '/uploads/4b96943a8dea55445c607945aa28c4a6.jpg'
WHERE id = '77777777-7777-4777-8777-777777777706' AND image_url IS NULL;

UPDATE products SET description = 'Pack of 10 LED bulbs with a standard screw base. Bright daylight colour that shows products clearly on a sales floor, while using far less power than old bulbs.'
WHERE id = '77777777-7777-4777-8777-777777777707' AND description = 'Daylight bulbs for a sales floor.';
UPDATE products SET image_url = '/uploads/20fc601892c9cd9065a5644c1ea5bae6.jpg'
WHERE id = '77777777-7777-4777-8777-777777777707' AND image_url IS NULL;

UPDATE suppliers SET description = 'Boxes, tape, pallet wrap and takeaway packaging for shops, cafes and online sellers.'
WHERE id = '11111111-1111-4111-8111-111111111111' AND description = 'Packaging supplier reviewed for the catalog.';

UPDATE suppliers SET description = 'Copy paper, notebooks, pens and everyday paper goods for offices, schools and shop counters.'
WHERE id = '22222222-2222-4222-8222-222222222222' AND description = 'Paper goods supplier reviewed for the catalog.';

UPDATE suppliers SET description = 'Cleaning, washroom and safety supplies for shops, kitchens and workshops.'
WHERE id = '55555555-5555-4555-8555-555555555555' AND description = 'Cleaning supplies reviewed for shops and workshops.';

INSERT INTO products (id, supplier_id, name, description, category, tags, unit, retail_price, image_url, created_at) VALUES
    ('77777777-7777-4777-8777-777777777711', '11111111-1111-4111-8111-111111111111',
     'Clear packing tape, 6 rolls with dispenser',
     'Six rolls of strong clear tape and one hand dispenser with a cutter. Sticks firmly to cardboard, including recycled boxes. Each roll is 2 in wide and 110 yd long.',
     'Packaging', ARRAY['tape', 'shipping'], 'pack', 21.50, '/uploads/22f3047703dfcb497a3426378a8ded0d.jpg', '2026-10-01T15:00:00Z'),
    ('77777777-7777-4777-8777-777777777712', '11111111-1111-4111-8111-111111111111',
     'Paper coffee cups with lids, 12 oz, case of 500',
     'Case of 500 hot cups with matching lids and kraft sleeves that keep hands cool. For coffee shops, bakeries, offices and events.',
     'Food service', ARRAY['cups', 'coffee', 'takeaway'], 'case', 74.00, '/uploads/982937860860e8cb589a758035029d6e.jpg', '2026-10-02T15:00:00Z'),
    ('77777777-7777-4777-8777-777777777713', '11111111-1111-4111-8111-111111111111',
     'Kraft takeaway boxes, 30 oz, case of 200',
     'Case of 200 folding food boxes with a grease-resistant lining. The tabs lock without tape. Good for salads, noodles, pastries and hot lunches.',
     'Food service', ARRAY['boxes', 'takeaway', 'food'], 'case', 58.00, '/uploads/f121e23fd0eab4b7c65915f2cac1a76e.jpg', '2026-10-03T15:00:00Z'),
    ('77777777-7777-4777-8777-777777777714', '11111111-1111-4111-8111-111111111111',
     'Meal containers with lids, case of 150',
     'Case of 150 white meal containers with tight-fitting lids. Separate sections keep the main dish and the side apart. They stack neatly for delivery and storage.',
     'Food service', ARRAY['containers', 'takeaway', 'food'], 'case', 46.00, '/uploads/a38979dca6d6bb2afc772279f6cd9a13.jpg', '2026-10-04T15:00:00Z'),
    ('77777777-7777-4777-8777-777777777715', '11111111-1111-4111-8111-111111111111',
     'Pizza boxes, 12 in, bundle of 50',
     'Bundle of 50 corrugated kraft boxes with side vents that let steam out and keep the crust crisp. Delivered flat and quick to fold on a busy evening.',
     'Food service', ARRAY['boxes', 'pizza', 'takeaway'], 'bundle', 27.00, '/uploads/d2ce128d772851dbf00174792be0f64b.jpg', '2026-10-05T15:00:00Z'),
    ('77777777-7777-4777-8777-777777777716', '22222222-2222-4222-8222-222222222222',
     'Ballpoint pens, medium point, box of 60',
     'Box of 60 smooth-writing pens in mixed barrel colours. Quick-drying ink for receipts, forms and order pads. Enough to keep every counter and desk supplied.',
     'Office', ARRAY['pens', 'stationery'], 'box', 19.50, '/uploads/cf3e41366c520efda4f6e4fb52e37a25.jpg', '2026-10-06T15:00:00Z'),
    ('77777777-7777-4777-8777-777777777717', '22222222-2222-4222-8222-222222222222',
     'Hardcover notebooks, A5, pack of 10',
     'Pack of 10 lined A5 notebooks with 192 pages each. They lie flat when open. For stock counts, shift notes and client meetings.',
     'Office', ARRAY['notebooks', 'stationery'], 'pack', 48.00, '/uploads/43f39429c9ffafb7da64ef1ed2fdea1f.jpg', '2026-10-07T15:00:00Z'),
    ('77777777-7777-4777-8777-777777777718', '22222222-2222-4222-8222-222222222222',
     'Sticky notes, 3 x 3 in, pack of 24 pads',
     'Pack of 24 pads with 100 sheets each, in four colours. They hold on paper, monitors and shelves, then peel off without leaving a mark.',
     'Office', ARRAY['notes', 'stationery'], 'pack', 22.00, '/uploads/d2bbb48b2eba3760e66a05c0401bf672.jpg', '2026-10-08T15:00:00Z'),
    ('77777777-7777-4777-8777-777777777719', '55555555-5555-4555-8555-555555555555',
     'Liquid hand soap with pump, 16 oz, case of 12',
     'Case of 12 pump bottles of mild, lightly scented hand soap. Gentle enough for staff who wash their hands many times a day. For washrooms, kitchens and salons.',
     'Cleaning', ARRAY['soap', 'washroom'], 'case', 44.00, '/uploads/e9fa131eafa48b81f65bffb34864aa71.jpg', '2026-10-09T15:00:00Z'),
    ('77777777-7777-4777-8777-777777777720', '55555555-5555-4555-8555-555555555555',
     'Scrub sponges, pack of 36',
     'Pack of 36 two-sided sponges: soft on one side for glasses and counters, rough on the other for pans and trays. For cafe kitchens, canteens and cleaning teams.',
     'Cleaning', ARRAY['sponges', 'kitchen'], 'pack', 18.00, '/uploads/e7157f09ea0f2fa06c35661cdbe30509.jpg', '2026-10-10T15:00:00Z'),
    ('77777777-7777-4777-8777-777777777721', '55555555-5555-4555-8555-555555555555',
     'Clear safety glasses, box of 12',
     'Box of 12 lightweight glasses with scratch-resistant clear lenses and a soft nose bridge. Comfortable for a full shift of cutting, drilling or mixing.',
     'Workshop supplies', ARRAY['glasses', 'safety'], 'box', 36.00, '/uploads/c43f54bb05ae4435f5bca5cad213daa7.jpg', '2026-10-11T15:00:00Z'),
    ('77777777-7777-4777-8777-777777777722', '55555555-5555-4555-8555-555555555555',
     'Toilet paper, 2-ply, case of 48 rolls',
     'Case of 48 soft 2-ply rolls that fit standard holders. Breaks down quickly in water. For shops, cafes and small offices.',
     'Store supplies', ARRAY['washroom', 'paper'], 'case', 39.00, '/uploads/8181e7d0fdeb942851c55ac5733963fa.jpg', '2026-10-12T15:00:00Z');

INSERT INTO price_tiers (product_id, min_qty, unit_price) VALUES
    ('77777777-7777-4777-8777-777777777711', 24, 14.90),
    ('77777777-7777-4777-8777-777777777711', 48, 12.60),
    ('77777777-7777-4777-8777-777777777711', 96, 10.80),
    ('77777777-7777-4777-8777-777777777712', 10, 54.00),
    ('77777777-7777-4777-8777-777777777712', 20, 47.50),
    ('77777777-7777-4777-8777-777777777712', 40, 41.00),
    ('77777777-7777-4777-8777-777777777713', 12, 42.00),
    ('77777777-7777-4777-8777-777777777713', 24, 36.50),
    ('77777777-7777-4777-8777-777777777713', 48, 31.90),
    ('77777777-7777-4777-8777-777777777714', 15, 33.50),
    ('77777777-7777-4777-8777-777777777714', 30, 29.00),
    ('77777777-7777-4777-8777-777777777714', 60, 25.40),
    ('77777777-7777-4777-8777-777777777715', 30, 18.90),
    ('77777777-7777-4777-8777-777777777715', 60, 16.20),
    ('77777777-7777-4777-8777-777777777715', 120, 13.80),
    ('77777777-7777-4777-8777-777777777716', 20, 12.90),
    ('77777777-7777-4777-8777-777777777716', 40, 10.90),
    ('77777777-7777-4777-8777-777777777716', 80, 9.20),
    ('77777777-7777-4777-8777-777777777717', 15, 33.00),
    ('77777777-7777-4777-8777-777777777717', 30, 28.50),
    ('77777777-7777-4777-8777-777777777717', 60, 24.60),
    ('77777777-7777-4777-8777-777777777718', 20, 14.80),
    ('77777777-7777-4777-8777-777777777718', 40, 12.50),
    ('77777777-7777-4777-8777-777777777718', 80, 10.60),
    ('77777777-7777-4777-8777-777777777719', 12, 31.20),
    ('77777777-7777-4777-8777-777777777719', 24, 27.00),
    ('77777777-7777-4777-8777-777777777719', 48, 23.50),
    ('77777777-7777-4777-8777-777777777720', 20, 11.90),
    ('77777777-7777-4777-8777-777777777720', 40, 9.90),
    ('77777777-7777-4777-8777-777777777720', 80, 8.30),
    ('77777777-7777-4777-8777-777777777721', 12, 24.50),
    ('77777777-7777-4777-8777-777777777721', 24, 20.90),
    ('77777777-7777-4777-8777-777777777721', 48, 17.80),
    ('77777777-7777-4777-8777-777777777722', 16, 27.80),
    ('77777777-7777-4777-8777-777777777722', 32, 24.20),
    ('77777777-7777-4777-8777-777777777722', 64, 21.00);
