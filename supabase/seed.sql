-- DeshiHaat local demo data. Apply to disposable development projects.

insert into public.brands (id,name,slug) values
('11111111-1111-4111-8111-000000000500', 'Meghna Naturals', 'meghna-naturals'),
('11111111-1111-4111-8111-000000000501', 'Haat Harvest', 'haat-harvest'),
('11111111-1111-4111-8111-000000000502', 'Palli Kitchen', 'palli-kitchen'),
('11111111-1111-4111-8111-000000000503', 'Delta Fields', 'delta-fields'),
('11111111-1111-4111-8111-000000000504', 'Hill & Leaf', 'hill-leaf') on conflict(id) do nothing;

insert into public.categories (id,name,slug,image,description,sort_order) values
('11111111-1111-4111-8111-000000000400', 'Honey', 'honey', '/images/honey.jpg', 'Browse our selection of honey.', 0),
('11111111-1111-4111-8111-000000000401', 'Dates', 'dates', '/images/dates.jpg', 'Browse our selection of dates.', 1),
('11111111-1111-4111-8111-000000000402', 'Nuts & Dry Fruits', 'nuts-dry-fruits', '/images/cashews.jpg', 'Browse our selection of nuts & dry fruits.', 2),
('11111111-1111-4111-8111-000000000403', 'Oils & Ghee', 'oils-ghee', '/images/mustard.jpg', 'Browse our selection of oils & ghee.', 3),
('11111111-1111-4111-8111-000000000404', 'Spices', 'spices', '/images/turmeric.jpg', 'Browse our selection of spices.', 4),
('11111111-1111-4111-8111-000000000405', 'Rice & Grains', 'rice-grains', '/images/rice.jpg', 'Browse our selection of rice & grains.', 5),
('11111111-1111-4111-8111-000000000406', 'Tea & Beverages', 'tea-beverages', '/images/tea.jpg', 'Browse our selection of tea & beverages.', 6),
('11111111-1111-4111-8111-000000000407', 'Lentils & Pulses', 'lentils-pulses', '/images/lentils.jpg', 'Browse our selection of lentils & pulses.', 7),
('11111111-1111-4111-8111-000000000408', 'Snacks', 'snacks', '/images/snacks.jpg', 'Browse our selection of snacks.', 8),
('11111111-1111-4111-8111-000000000409', 'Seeds', 'seeds', '/images/seeds.jpg', 'Browse our selection of seeds.', 9),
('11111111-1111-4111-8111-000000000410', 'Pickles', 'pickles', '/images/pickle.jpg', 'Browse our selection of pickles.', 10),
('11111111-1111-4111-8111-000000000411', 'Gift Sets', 'gift-sets', '/images/hamper.jpg', 'Browse our selection of gift sets.', 11) on conflict(id) do nothing;

insert into public.products (id,name,slug,sku,category_id,brand_id,price,sale_price,unit,image,featured,best_seller,new_arrival,flash_sale,description,short_description,specifications,created_at,tags) values ('11111111-1111-4111-8111-000000000001', 'Sundarban Wild Honey', 'sundarban-honey', 'DH-1001', '11111111-1111-4111-8111-000000000400', '11111111-1111-4111-8111-000000000500', 590, 490, '500 g', '/images/honey.jpg', true, true, false, true, 'Sundarban Wild Honey brings a little more variety to your everyday pantry. Store sealed in a cool, dry place.', 'Carefully selected and packed in 500 g portions.', '{"Size":"500 g","Brand":"Meghna Naturals"}', '2026-10-01T00:00:00Z', array['Honey','Meghna Naturals','pantry']::text[]) on conflict(id) do nothing;

insert into public.products (id,name,slug,sku,category_id,brand_id,price,sale_price,unit,image,featured,best_seller,new_arrival,flash_sale,description,short_description,specifications,created_at,tags) values ('11111111-1111-4111-8111-000000000002', 'Black Seed Flower Honey', 'black-seed-flower-honey', 'DH-1002', '11111111-1111-4111-8111-000000000400', '11111111-1111-4111-8111-000000000500', 580, null, '500 g', '/images/honey.jpg', false, false, true, false, 'Black Seed Flower Honey brings a little more variety to your everyday pantry. Store sealed in a cool, dry place.', 'Carefully selected and packed in 500 g portions.', '{"Size":"500 g","Brand":"Meghna Naturals"}', '2026-10-02T00:00:00Z', array['Honey','Meghna Naturals','pantry']::text[]) on conflict(id) do nothing;

insert into public.products (id,name,slug,sku,category_id,brand_id,price,sale_price,unit,image,featured,best_seller,new_arrival,flash_sale,description,short_description,specifications,created_at,tags) values ('11111111-1111-4111-8111-000000000003', 'Mustard Blossom Honey', 'mustard-blossom-honey', 'DH-1003', '11111111-1111-4111-8111-000000000400', '11111111-1111-4111-8111-000000000500', 420, 360, '350 g', '/images/honey.jpg', false, false, false, false, 'Mustard Blossom Honey brings a little more variety to your everyday pantry. Store sealed in a cool, dry place.', 'Carefully selected and packed in 350 g portions.', '{"Size":"350 g","Brand":"Meghna Naturals"}', '2026-10-03T00:00:00Z', array['Honey','Meghna Naturals','pantry']::text[]) on conflict(id) do nothing;

insert into public.products (id,name,slug,sku,category_id,brand_id,price,sale_price,unit,image,featured,best_seller,new_arrival,flash_sale,description,short_description,specifications,created_at,tags) values ('11111111-1111-4111-8111-000000000004', 'Premium Ajwa Dates', 'premium-ajwa-dates', 'DH-1004', '11111111-1111-4111-8111-000000000401', '11111111-1111-4111-8111-000000000501', 1090, 890, '500 g', '/images/dates.jpg', true, true, false, true, 'Premium Ajwa Dates brings a little more variety to your everyday pantry. Store sealed in a cool, dry place.', 'Carefully selected and packed in 500 g portions.', '{"Size":"500 g","Brand":"Haat Harvest"}', '2026-10-04T00:00:00Z', array['Dates','Haat Harvest','pantry']::text[]) on conflict(id) do nothing;

insert into public.products (id,name,slug,sku,category_id,brand_id,price,sale_price,unit,image,featured,best_seller,new_arrival,flash_sale,description,short_description,specifications,created_at,tags) values ('11111111-1111-4111-8111-000000000005', 'Soft Medjool Dates', 'soft-medjool-dates', 'DH-1005', '11111111-1111-4111-8111-000000000401', '11111111-1111-4111-8111-000000000501', 1290, 1150, '500 g', '/images/dates.jpg', false, false, true, false, 'Soft Medjool Dates brings a little more variety to your everyday pantry. Store sealed in a cool, dry place.', 'Carefully selected and packed in 500 g portions.', '{"Size":"500 g","Brand":"Haat Harvest"}', '2026-10-05T00:00:00Z', array['Dates','Haat Harvest','pantry']::text[]) on conflict(id) do nothing;

insert into public.products (id,name,slug,sku,category_id,brand_id,price,sale_price,unit,image,featured,best_seller,new_arrival,flash_sale,description,short_description,specifications,created_at,tags) values ('11111111-1111-4111-8111-000000000006', 'Sukkari Rutab Dates', 'sukkari-rutab-dates', 'DH-1006', '11111111-1111-4111-8111-000000000401', '11111111-1111-4111-8111-000000000501', 690, null, '500 g', '/images/dates.jpg', false, false, false, false, 'Sukkari Rutab Dates brings a little more variety to your everyday pantry. Store sealed in a cool, dry place.', 'Carefully selected and packed in 500 g portions.', '{"Size":"500 g","Brand":"Haat Harvest"}', '2026-10-06T00:00:00Z', array['Dates','Haat Harvest','pantry']::text[]) on conflict(id) do nothing;

insert into public.products (id,name,slug,sku,category_id,brand_id,price,sale_price,unit,image,featured,best_seller,new_arrival,flash_sale,description,short_description,specifications,created_at,tags) values ('11111111-1111-4111-8111-000000000007', 'Whole Roasted Cashews', 'whole-roasted-cashews', 'DH-1007', '11111111-1111-4111-8111-000000000402', '11111111-1111-4111-8111-000000000501', 650, 540, '250 g', '/images/cashews.jpg', true, true, false, true, 'Whole Roasted Cashews brings a little more variety to your everyday pantry. Store sealed in a cool, dry place.', 'Carefully selected and packed in 250 g portions.', '{"Size":"250 g","Brand":"Haat Harvest"}', '2026-10-07T00:00:00Z', array['Nuts & Dry Fruits','Haat Harvest','pantry']::text[]) on conflict(id) do nothing;

insert into public.products (id,name,slug,sku,category_id,brand_id,price,sale_price,unit,image,featured,best_seller,new_arrival,flash_sale,description,short_description,specifications,created_at,tags) values ('11111111-1111-4111-8111-000000000008', 'Whole California Almonds', 'whole-california-almonds', 'DH-1008', '11111111-1111-4111-8111-000000000402', '11111111-1111-4111-8111-000000000501', 530, null, '250 g', '/images/almonds.jpg', false, false, true, false, 'Whole California Almonds brings a little more variety to your everyday pantry. Store sealed in a cool, dry place.', 'Carefully selected and packed in 250 g portions.', '{"Size":"250 g","Brand":"Haat Harvest"}', '2026-10-08T00:00:00Z', array['Nuts & Dry Fruits','Haat Harvest','pantry']::text[]) on conflict(id) do nothing;

insert into public.products (id,name,slug,sku,category_id,brand_id,price,sale_price,unit,image,featured,best_seller,new_arrival,flash_sale,description,short_description,specifications,created_at,tags) values ('11111111-1111-4111-8111-000000000009', 'Sun-dried Apricots', 'sun-dried-apricots', 'DH-1009', '11111111-1111-4111-8111-000000000402', '11111111-1111-4111-8111-000000000501', 490, 420, '250 g', '/images/apricots.jpg', false, false, false, false, 'Sun-dried Apricots brings a little more variety to your everyday pantry. Store sealed in a cool, dry place.', 'Carefully selected and packed in 250 g portions.', '{"Size":"250 g","Brand":"Haat Harvest"}', '2026-10-09T00:00:00Z', array['Nuts & Dry Fruits','Haat Harvest','pantry']::text[]) on conflict(id) do nothing;

insert into public.products (id,name,slug,sku,category_id,brand_id,price,sale_price,unit,image,featured,best_seller,new_arrival,flash_sale,description,short_description,specifications,created_at,tags) values ('11111111-1111-4111-8111-000000000010', 'Mixed Nuts & Fruit', 'mixed-nuts-fruit', 'DH-1010', '11111111-1111-4111-8111-000000000402', '11111111-1111-4111-8111-000000000501', 690, null, '300 g', '/images/almonds.jpg', false, false, false, false, 'Mixed Nuts & Fruit brings a little more variety to your everyday pantry. Store sealed in a cool, dry place.', 'Carefully selected and packed in 300 g portions.', '{"Size":"300 g","Brand":"Haat Harvest"}', '2026-10-10T00:00:00Z', array['Nuts & Dry Fruits','Haat Harvest','pantry']::text[]) on conflict(id) do nothing;

insert into public.products (id,name,slug,sku,category_id,brand_id,price,sale_price,unit,image,featured,best_seller,new_arrival,flash_sale,description,short_description,specifications,created_at,tags) values ('11111111-1111-4111-8111-000000000011', 'Cold-Pressed Mustard Oil', 'cold-pressed-mustard-oil', 'DH-1011', '11111111-1111-4111-8111-000000000403', '11111111-1111-4111-8111-000000000502', 450, 380, '500 ml', '/images/mustard.jpg', true, true, false, true, 'Cold-Pressed Mustard Oil brings a little more variety to your everyday pantry. Store sealed in a cool, dry place.', 'Carefully selected and packed in 500 ml portions.', '{"Size":"500 ml","Brand":"Palli Kitchen"}', '2026-10-11T00:00:00Z', array['Oils & Ghee','Palli Kitchen','pantry']::text[]) on conflict(id) do nothing;

insert into public.products (id,name,slug,sku,category_id,brand_id,price,sale_price,unit,image,featured,best_seller,new_arrival,flash_sale,description,short_description,specifications,created_at,tags) values ('11111111-1111-4111-8111-000000000012', 'Traditional Cow Ghee', 'traditional-cow-ghee', 'DH-1012', '11111111-1111-4111-8111-000000000403', '11111111-1111-4111-8111-000000000502', 850, 720, '400 g', '/images/ghee.jpg', false, false, true, false, 'Traditional Cow Ghee brings a little more variety to your everyday pantry. Store sealed in a cool, dry place.', 'Carefully selected and packed in 400 g portions.', '{"Size":"400 g","Brand":"Palli Kitchen"}', '2026-10-12T00:00:00Z', array['Oils & Ghee','Palli Kitchen','pantry']::text[]) on conflict(id) do nothing;

insert into public.products (id,name,slug,sku,category_id,brand_id,price,sale_price,unit,image,featured,best_seller,new_arrival,flash_sale,description,short_description,specifications,created_at,tags) values ('11111111-1111-4111-8111-000000000013', 'Virgin Coconut Oil', 'virgin-coconut-oil', 'DH-1013', '11111111-1111-4111-8111-000000000403', '11111111-1111-4111-8111-000000000502', 460, null, '250 ml', '/images/coconut.jpg', false, false, false, false, 'Virgin Coconut Oil brings a little more variety to your everyday pantry. Store sealed in a cool, dry place.', 'Carefully selected and packed in 250 ml portions.', '{"Size":"250 ml","Brand":"Palli Kitchen"}', '2026-10-13T00:00:00Z', array['Oils & Ghee','Palli Kitchen','pantry']::text[]) on conflict(id) do nothing;

insert into public.products (id,name,slug,sku,category_id,brand_id,price,sale_price,unit,image,featured,best_seller,new_arrival,flash_sale,description,short_description,specifications,created_at,tags) values ('11111111-1111-4111-8111-000000000014', 'Family Pack Mustard Oil', 'family-pack-mustard-oil', 'DH-1014', '11111111-1111-4111-8111-000000000403', '11111111-1111-4111-8111-000000000502', 760, 690, '1 L', '/images/mustard.jpg', false, false, false, false, 'Family Pack Mustard Oil brings a little more variety to your everyday pantry. Store sealed in a cool, dry place.', 'Carefully selected and packed in 1 L portions.', '{"Size":"1 L","Brand":"Palli Kitchen"}', '2026-10-14T00:00:00Z', array['Oils & Ghee','Palli Kitchen','pantry']::text[]) on conflict(id) do nothing;

insert into public.products (id,name,slug,sku,category_id,brand_id,price,sale_price,unit,image,featured,best_seller,new_arrival,flash_sale,description,short_description,specifications,created_at,tags) values ('11111111-1111-4111-8111-000000000015', 'Ground Turmeric', 'ground-turmeric', 'DH-1015', '11111111-1111-4111-8111-000000000404', '11111111-1111-4111-8111-000000000502', 175, 145, '100 g', '/images/turmeric.jpg', true, true, false, true, 'Ground Turmeric brings a little more variety to your everyday pantry. Store sealed in a cool, dry place.', 'Carefully selected and packed in 100 g portions.', '{"Size":"100 g","Brand":"Palli Kitchen"}', '2026-10-15T00:00:00Z', array['Spices','Palli Kitchen','pantry']::text[]) on conflict(id) do nothing;

insert into public.products (id,name,slug,sku,category_id,brand_id,price,sale_price,unit,image,featured,best_seller,new_arrival,flash_sale,description,short_description,specifications,created_at,tags) values ('11111111-1111-4111-8111-000000000016', 'Stone-ground Turmeric', 'stone-ground-turmeric', 'DH-1016', '11111111-1111-4111-8111-000000000404', '11111111-1111-4111-8111-000000000502', 260, null, '200 g', '/images/turmeric.jpg', false, false, true, false, 'Stone-ground Turmeric brings a little more variety to your everyday pantry. Store sealed in a cool, dry place.', 'Carefully selected and packed in 200 g portions.', '{"Size":"200 g","Brand":"Palli Kitchen"}', '2026-10-16T00:00:00Z', array['Spices','Palli Kitchen','pantry']::text[]) on conflict(id) do nothing;

insert into public.products (id,name,slug,sku,category_id,brand_id,price,sale_price,unit,image,featured,best_seller,new_arrival,flash_sale,description,short_description,specifications,created_at,tags) values ('11111111-1111-4111-8111-000000000017', 'Whole Dried Turmeric', 'whole-dried-turmeric', 'DH-1017', '11111111-1111-4111-8111-000000000404', '11111111-1111-4111-8111-000000000502', 190, null, '150 g', '/images/turmeric.jpg', false, false, false, false, 'Whole Dried Turmeric brings a little more variety to your everyday pantry. Store sealed in a cool, dry place.', 'Carefully selected and packed in 150 g portions.', '{"Size":"150 g","Brand":"Palli Kitchen"}', '2026-10-17T00:00:00Z', array['Spices','Palli Kitchen','pantry']::text[]) on conflict(id) do nothing;

insert into public.products (id,name,slug,sku,category_id,brand_id,price,sale_price,unit,image,featured,best_seller,new_arrival,flash_sale,description,short_description,specifications,created_at,tags) values ('11111111-1111-4111-8111-000000000018', 'Aromatic Kalijira Rice', 'aromatic-kalijira-rice', 'DH-1018', '11111111-1111-4111-8111-000000000405', '11111111-1111-4111-8111-000000000503', 360, 315, '1 kg', '/images/rice.jpg', true, true, false, true, 'Aromatic Kalijira Rice brings a little more variety to your everyday pantry. Store sealed in a cool, dry place.', 'Carefully selected and packed in 1 kg portions.', '{"Size":"1 kg","Brand":"Delta Fields"}', '2026-10-18T00:00:00Z', array['Rice & Grains','Delta Fields','pantry']::text[]) on conflict(id) do nothing;

insert into public.products (id,name,slug,sku,category_id,brand_id,price,sale_price,unit,image,featured,best_seller,new_arrival,flash_sale,description,short_description,specifications,created_at,tags) values ('11111111-1111-4111-8111-000000000019', 'Chinigura Rice', 'chinigura-rice', 'DH-1019', '11111111-1111-4111-8111-000000000405', '11111111-1111-4111-8111-000000000503', 290, null, '1 kg', '/images/rice.jpg', false, false, true, false, 'Chinigura Rice brings a little more variety to your everyday pantry. Store sealed in a cool, dry place.', 'Carefully selected and packed in 1 kg portions.', '{"Size":"1 kg","Brand":"Delta Fields"}', '2026-10-19T00:00:00Z', array['Rice & Grains','Delta Fields','pantry']::text[]) on conflict(id) do nothing;

insert into public.products (id,name,slug,sku,category_id,brand_id,price,sale_price,unit,image,featured,best_seller,new_arrival,flash_sale,description,short_description,specifications,created_at,tags) values ('11111111-1111-4111-8111-000000000020', 'Premium Miniket Rice', 'premium-miniket-rice', 'DH-1020', '11111111-1111-4111-8111-000000000405', '11111111-1111-4111-8111-000000000503', 190, null, '1 kg', '/images/rice.jpg', false, false, false, false, 'Premium Miniket Rice brings a little more variety to your everyday pantry. Store sealed in a cool, dry place.', 'Carefully selected and packed in 1 kg portions.', '{"Size":"1 kg","Brand":"Delta Fields"}', '2026-10-20T00:00:00Z', array['Rice & Grains','Delta Fields','pantry']::text[]) on conflict(id) do nothing;

insert into public.products (id,name,slug,sku,category_id,brand_id,price,sale_price,unit,image,featured,best_seller,new_arrival,flash_sale,description,short_description,specifications,created_at,tags) values ('11111111-1111-4111-8111-000000000021', 'Sylhet Masala Tea', 'sylhet-masala-tea', 'DH-1021', '11111111-1111-4111-8111-000000000406', '11111111-1111-4111-8111-000000000504', 320, 260, '100 g', '/images/tea.jpg', true, true, false, true, 'Sylhet Masala Tea brings a little more variety to your everyday pantry. Store sealed in a cool, dry place.', 'Carefully selected and packed in 100 g portions.', '{"Size":"100 g","Brand":"Hill & Leaf"}', '2026-10-21T00:00:00Z', array['Tea & Beverages','Hill & Leaf','pantry']::text[]) on conflict(id) do nothing;

insert into public.products (id,name,slug,sku,category_id,brand_id,price,sale_price,unit,image,featured,best_seller,new_arrival,flash_sale,description,short_description,specifications,created_at,tags) values ('11111111-1111-4111-8111-000000000022', 'Sylhet Black Tea', 'sylhet-black-tea', 'DH-1022', '11111111-1111-4111-8111-000000000406', '11111111-1111-4111-8111-000000000504', 225, null, '100 g', '/images/tea.jpg', false, false, true, false, 'Sylhet Black Tea brings a little more variety to your everyday pantry. Store sealed in a cool, dry place.', 'Carefully selected and packed in 100 g portions.', '{"Size":"100 g","Brand":"Hill & Leaf"}', '2026-10-22T00:00:00Z', array['Tea & Beverages','Hill & Leaf','pantry']::text[]) on conflict(id) do nothing;

insert into public.products (id,name,slug,sku,category_id,brand_id,price,sale_price,unit,image,featured,best_seller,new_arrival,flash_sale,description,short_description,specifications,created_at,tags) values ('11111111-1111-4111-8111-000000000023', 'Spiced Milk Tea Blend', 'spiced-milk-tea-blend', 'DH-1023', '11111111-1111-4111-8111-000000000406', '11111111-1111-4111-8111-000000000504', 345, null, '150 g', '/images/tea.jpg', false, false, false, false, 'Spiced Milk Tea Blend brings a little more variety to your everyday pantry. Store sealed in a cool, dry place.', 'Carefully selected and packed in 150 g portions.', '{"Size":"150 g","Brand":"Hill & Leaf"}', '2026-10-23T00:00:00Z', array['Tea & Beverages','Hill & Leaf','pantry']::text[]) on conflict(id) do nothing;

insert into public.products (id,name,slug,sku,category_id,brand_id,price,sale_price,unit,image,featured,best_seller,new_arrival,flash_sale,description,short_description,specifications,created_at,tags) values ('11111111-1111-4111-8111-000000000024', 'Deshi Masoor Dal', 'deshi-masoor-dal', 'DH-1024', '11111111-1111-4111-8111-000000000407', '11111111-1111-4111-8111-000000000503', 145, null, '500 g', '/images/lentils.jpg', true, true, false, false, 'Deshi Masoor Dal brings a little more variety to your everyday pantry. Store sealed in a cool, dry place.', 'Carefully selected and packed in 500 g portions.', '{"Size":"500 g","Brand":"Delta Fields"}', '2026-10-24T00:00:00Z', array['Lentils & Pulses','Delta Fields','pantry']::text[]) on conflict(id) do nothing;

insert into public.products (id,name,slug,sku,category_id,brand_id,price,sale_price,unit,image,featured,best_seller,new_arrival,flash_sale,description,short_description,specifications,created_at,tags) values ('11111111-1111-4111-8111-000000000025', 'Whole Red Lentils', 'whole-red-lentils', 'DH-1025', '11111111-1111-4111-8111-000000000407', '11111111-1111-4111-8111-000000000503', 280, null, '1 kg', '/images/lentils.jpg', false, false, true, false, 'Whole Red Lentils brings a little more variety to your everyday pantry. Store sealed in a cool, dry place.', 'Carefully selected and packed in 1 kg portions.', '{"Size":"1 kg","Brand":"Delta Fields"}', '2026-10-25T00:00:00Z', array['Lentils & Pulses','Delta Fields','pantry']::text[]) on conflict(id) do nothing;

insert into public.products (id,name,slug,sku,category_id,brand_id,price,sale_price,unit,image,featured,best_seller,new_arrival,flash_sale,description,short_description,specifications,created_at,tags) values ('11111111-1111-4111-8111-000000000026', 'Split Masoor Dal', 'split-masoor-dal', 'DH-1026', '11111111-1111-4111-8111-000000000407', '11111111-1111-4111-8111-000000000503', 290, 255, '1 kg', '/images/lentils.jpg', false, false, false, false, 'Split Masoor Dal brings a little more variety to your everyday pantry. Store sealed in a cool, dry place.', 'Carefully selected and packed in 1 kg portions.', '{"Size":"1 kg","Brand":"Delta Fields"}', '2026-10-26T00:00:00Z', array['Lentils & Pulses','Delta Fields','pantry']::text[]) on conflict(id) do nothing;

insert into public.products (id,name,slug,sku,category_id,brand_id,price,sale_price,unit,image,featured,best_seller,new_arrival,flash_sale,description,short_description,specifications,created_at,tags) values ('11111111-1111-4111-8111-000000000027', 'Bengali Chira Mix', 'bengali-chira-mix', 'DH-1027', '11111111-1111-4111-8111-000000000408', '11111111-1111-4111-8111-000000000502', 155, null, '250 g', '/images/snacks.jpg', true, false, false, false, 'Bengali Chira Mix brings a little more variety to your everyday pantry. Store sealed in a cool, dry place.', 'Carefully selected and packed in 250 g portions.', '{"Size":"250 g","Brand":"Palli Kitchen"}', '2026-10-27T00:00:00Z', array['Snacks','Palli Kitchen','pantry']::text[]) on conflict(id) do nothing;

insert into public.products (id,name,slug,sku,category_id,brand_id,price,sale_price,unit,image,featured,best_seller,new_arrival,flash_sale,description,short_description,specifications,created_at,tags) values ('11111111-1111-4111-8111-000000000028', 'Roasted Muri Mix', 'roasted-muri-mix', 'DH-1028', '11111111-1111-4111-8111-000000000408', '11111111-1111-4111-8111-000000000502', 225, 190, '300 g', '/images/snacks.jpg', false, false, true, false, 'Roasted Muri Mix brings a little more variety to your everyday pantry. Store sealed in a cool, dry place.', 'Carefully selected and packed in 300 g portions.', '{"Size":"300 g","Brand":"Palli Kitchen"}', '2026-10-28T00:00:00Z', array['Snacks','Palli Kitchen','pantry']::text[]) on conflict(id) do nothing;

insert into public.products (id,name,slug,sku,category_id,brand_id,price,sale_price,unit,image,featured,best_seller,new_arrival,flash_sale,description,short_description,specifications,created_at,tags) values ('11111111-1111-4111-8111-000000000029', 'Spiced Puffed Rice', 'spiced-puffed-rice', 'DH-1029', '11111111-1111-4111-8111-000000000408', '11111111-1111-4111-8111-000000000502', 135, null, '200 g', '/images/snacks.jpg', false, false, false, false, 'Spiced Puffed Rice brings a little more variety to your everyday pantry. Store sealed in a cool, dry place.', 'Carefully selected and packed in 200 g portions.', '{"Size":"200 g","Brand":"Palli Kitchen"}', '2026-10-01T00:00:00Z', array['Snacks','Palli Kitchen','pantry']::text[]) on conflict(id) do nothing;

insert into public.products (id,name,slug,sku,category_id,brand_id,price,sale_price,unit,image,featured,best_seller,new_arrival,flash_sale,description,short_description,specifications,created_at,tags) values ('11111111-1111-4111-8111-000000000030', 'Whole White Chia Seeds', 'whole-white-chia-seeds', 'DH-1030', '11111111-1111-4111-8111-000000000409', '11111111-1111-4111-8111-000000000500', 340, 285, '200 g', '/images/seeds.jpg', true, false, false, false, 'Whole White Chia Seeds brings a little more variety to your everyday pantry. Store sealed in a cool, dry place.', 'Carefully selected and packed in 200 g portions.', '{"Size":"200 g","Brand":"Meghna Naturals"}', '2026-10-02T00:00:00Z', array['Seeds','Meghna Naturals','pantry']::text[]) on conflict(id) do nothing;

insert into public.products (id,name,slug,sku,category_id,brand_id,price,sale_price,unit,image,featured,best_seller,new_arrival,flash_sale,description,short_description,specifications,created_at,tags) values ('11111111-1111-4111-8111-000000000031', 'White Chia Refill', 'white-chia-refill', 'DH-1031', '11111111-1111-4111-8111-000000000409', '11111111-1111-4111-8111-000000000500', 510, null, '400 g', '/images/seeds.jpg', false, false, true, false, 'White Chia Refill brings a little more variety to your everyday pantry. Store sealed in a cool, dry place.', 'Carefully selected and packed in 400 g portions.', '{"Size":"400 g","Brand":"Meghna Naturals"}', '2026-10-03T00:00:00Z', array['Seeds','Meghna Naturals','pantry']::text[]) on conflict(id) do nothing;

insert into public.products (id,name,slug,sku,category_id,brand_id,price,sale_price,unit,image,featured,best_seller,new_arrival,flash_sale,description,short_description,specifications,created_at,tags) values ('11111111-1111-4111-8111-000000000032', 'Homestyle Lime Pickle', 'homestyle-lime-pickle', 'DH-1032', '11111111-1111-4111-8111-000000000410', '11111111-1111-4111-8111-000000000502', 290, 245, '300 g', '/images/pickle.jpg', true, false, false, false, 'Homestyle Lime Pickle brings a little more variety to your everyday pantry. Store sealed in a cool, dry place.', 'Carefully selected and packed in 300 g portions.', '{"Size":"300 g","Brand":"Palli Kitchen"}', '2026-10-04T00:00:00Z', array['Pickles','Palli Kitchen','pantry']::text[]) on conflict(id) do nothing;

insert into public.products (id,name,slug,sku,category_id,brand_id,price,sale_price,unit,image,featured,best_seller,new_arrival,flash_sale,description,short_description,specifications,created_at,tags) values ('11111111-1111-4111-8111-000000000033', 'Hot Lime Pickle', 'hot-lime-pickle', 'DH-1033', '11111111-1111-4111-8111-000000000410', '11111111-1111-4111-8111-000000000502', 270, null, '300 g', '/images/pickle.jpg', false, false, true, false, 'Hot Lime Pickle brings a little more variety to your everyday pantry. Store sealed in a cool, dry place.', 'Carefully selected and packed in 300 g portions.', '{"Size":"300 g","Brand":"Palli Kitchen"}', '2026-10-05T00:00:00Z', array['Pickles','Palli Kitchen','pantry']::text[]) on conflict(id) do nothing;

insert into public.products (id,name,slug,sku,category_id,brand_id,price,sale_price,unit,image,featured,best_seller,new_arrival,flash_sale,description,short_description,specifications,created_at,tags) values ('11111111-1111-4111-8111-000000000034', 'Deshi Pantry Hamper', 'deshi-pantry-hamper', 'DH-1034', '11111111-1111-4111-8111-000000000411', '11111111-1111-4111-8111-000000000501', 1990, 1790, '1 box', '/images/hamper.jpg', true, false, false, false, 'Deshi Pantry Hamper brings a little more variety to your everyday pantry. Store sealed in a cool, dry place.', 'Carefully selected and packed in 1 box portions.', '{"Size":"1 box","Brand":"Haat Harvest"}', '2026-10-06T00:00:00Z', array['Gift Sets','Haat Harvest','pantry']::text[]) on conflict(id) do nothing;

insert into public.products (id,name,slug,sku,category_id,brand_id,price,sale_price,unit,image,featured,best_seller,new_arrival,flash_sale,description,short_description,specifications,created_at,tags) values ('11111111-1111-4111-8111-000000000035', 'Breakfast Gift Basket', 'breakfast-gift-basket', 'DH-1035', '11111111-1111-4111-8111-000000000411', '11111111-1111-4111-8111-000000000501', 1490, null, '1 box', '/images/hamper.jpg', false, false, true, false, 'Breakfast Gift Basket brings a little more variety to your everyday pantry. Store sealed in a cool, dry place.', 'Carefully selected and packed in 1 box portions.', '{"Size":"1 box","Brand":"Haat Harvest"}', '2026-10-07T00:00:00Z', array['Gift Sets','Haat Harvest','pantry']::text[]) on conflict(id) do nothing;

insert into public.inventory (product_id,stock) values
('11111111-1111-4111-8111-000000000001', 11),
('11111111-1111-4111-8111-000000000002', 24),
('11111111-1111-4111-8111-000000000003', 37),
('11111111-1111-4111-8111-000000000004', 50),
('11111111-1111-4111-8111-000000000005', 63),
('11111111-1111-4111-8111-000000000006', 11),
('11111111-1111-4111-8111-000000000007', 24),
('11111111-1111-4111-8111-000000000008', 37),
('11111111-1111-4111-8111-000000000009', 50),
('11111111-1111-4111-8111-000000000010', 63),
('11111111-1111-4111-8111-000000000011', 11),
('11111111-1111-4111-8111-000000000012', 24),
('11111111-1111-4111-8111-000000000013', 37),
('11111111-1111-4111-8111-000000000014', 50),
('11111111-1111-4111-8111-000000000015', 63),
('11111111-1111-4111-8111-000000000016', 11),
('11111111-1111-4111-8111-000000000017', 24),
('11111111-1111-4111-8111-000000000018', 37),
('11111111-1111-4111-8111-000000000019', 50),
('11111111-1111-4111-8111-000000000020', 63),
('11111111-1111-4111-8111-000000000021', 11),
('11111111-1111-4111-8111-000000000022', 24),
('11111111-1111-4111-8111-000000000023', 37),
('11111111-1111-4111-8111-000000000024', 50),
('11111111-1111-4111-8111-000000000025', 63),
('11111111-1111-4111-8111-000000000026', 11),
('11111111-1111-4111-8111-000000000027', 24),
('11111111-1111-4111-8111-000000000028', 37),
('11111111-1111-4111-8111-000000000029', 4),
('11111111-1111-4111-8111-000000000030', 63),
('11111111-1111-4111-8111-000000000031', 0),
('11111111-1111-4111-8111-000000000032', 24),
('11111111-1111-4111-8111-000000000033', 37),
('11111111-1111-4111-8111-000000000034', 50),
('11111111-1111-4111-8111-000000000035', 63) on conflict(product_id,variant_id) do nothing;

insert into public.banners (id,title,subtitle,cta,url,desktop_image,mobile_image,sort_order,active) values
('11111111-1111-4111-8111-000000000600', 'The goodness of home.', 'Discover wholesome pantry essentials, from golden Sundarban honey to handpicked dates and aromatic spices.', 'Shop now', '/shop', '/images/pantry.jpg', '/images/pantry.jpg', 0, true),
('11111111-1111-4111-8111-000000000601', 'A sweeter pantry.', 'Explore floral, golden honeys for a spoonful of everyday sweetness.', 'Explore honey', '/category/honey', '/images/honey.jpg', '/images/honey.jpg', 1, true),
('11111111-1111-4111-8111-000000000602', 'Naturally satisfying.', 'Find dates, roasted nuts and dried fruit for your snack cupboard.', 'Shop dates', '/category/dates', '/images/dates.jpg', '/images/dates.jpg', 2, true),
('11111111-1111-4111-8111-000000000603', 'Make it more fragrant.', 'Stock up on spices and oils for the meals you make most.', 'Shop spices', '/category/spices', '/images/turmeric.jpg', '/images/turmeric.jpg', 3, true),
('11111111-1111-4111-8111-000000000604', 'Good food to share.', 'Send someone a basket filled with pantry favourites.', 'Explore gift sets', '/category/gift-sets', '/images/hamper.jpg', '/images/hamper.jpg', 4, true) on conflict(id) do nothing;

insert into public.coupons(code,kind,amount,minimum,max_discount,product_ids,category_ids,usage_limit,per_user_limit,expires_at) values ('WELCOME10', 'percent', 10, 500, 200, array[]::uuid[], array[]::uuid[],100,2,now()+interval '365 days') on conflict(code) do nothing;

insert into public.coupons(code,kind,amount,minimum,max_discount,product_ids,category_ids,usage_limit,per_user_limit,expires_at) values ('HAAT100', 'fixed', 100, 1000, null, array[]::uuid[], array[]::uuid[],100,2,now()+interval '365 days') on conflict(code) do nothing;

insert into public.coupons(code,kind,amount,minimum,max_discount,product_ids,category_ids,usage_limit,per_user_limit,expires_at) values ('SHIPFREE', 'delivery', 0, 1500, null, array[]::uuid[], array[]::uuid[],100,2,now()+interval '365 days') on conflict(code) do nothing;

insert into public.coupons(code,kind,amount,minimum,max_discount,product_ids,category_ids,usage_limit,per_user_limit,expires_at) values ('PANTRY15', 'percent', 15, 1000, 300, array[]::uuid[], array['11111111-1111-4111-8111-000000000405','11111111-1111-4111-8111-000000000407']::uuid[],100,2,now()+interval '365 days') on conflict(code) do nothing;

insert into public.coupons(code,kind,amount,minimum,max_discount,product_ids,category_ids,usage_limit,per_user_limit,expires_at) values ('HONEY50', 'fixed', 50, 400, null, array['11111111-1111-4111-8111-000000000001']::uuid[], array[]::uuid[],100,2,now()+interval '365 days') on conflict(code) do nothing;

insert into public.product_variants (id,product_id,name,sku,price) values
('11111111-1111-4111-8111-000000000301', '11111111-1111-4111-8111-000000000012', '400 g', 'DH-GHEE-400', 720) on conflict(id) do nothing;

insert into public.inventory (product_id,variant_id,stock) values
('11111111-1111-4111-8111-000000000012', '11111111-1111-4111-8111-000000000301', 17) on conflict(product_id,variant_id) do nothing;

insert into public.product_variants (id,product_id,name,sku,price) values
('11111111-1111-4111-8111-000000000302', '11111111-1111-4111-8111-000000000012', '800 g', 'DH-GHEE-800', 1350) on conflict(id) do nothing;

insert into public.inventory (product_id,variant_id,stock) values
('11111111-1111-4111-8111-000000000012', '11111111-1111-4111-8111-000000000302', 9) on conflict(product_id,variant_id) do nothing;

update public.delivery_zones set fee=60,estimate='1–2 business days',free_threshold=2000 where id='dhaka';

update public.delivery_zones set fee=120,estimate='2–4 business days',free_threshold=null where id='outside';

update public.delivery_zones set fee=150,estimate='Same day where available',free_threshold=null where id='express';

update public.site_settings set value=value||jsonb_build_object('flash_ends_at',(now()+interval '1 day')::text) where id='storefront';

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

do $$
declare
 names text[]:=array['Nusrat Jahan','Arif Hasan','Samia Rahman','Fahim Ahmed','Tania Islam','Shakil Hossain','Nabila Karim','Mahmud Kabir','Afrin Noor','Imran Sayeed'];
 notes text[]:=array['Arrived neatly packed and tasted great.','The texture was lovely and it was fresh.','Good size for keeping in the pantry.','Exactly what I needed for my kitchen.','The pack was sealed well on arrival.','Would happily add this to my next order.','A good pantry staple for the price.','Our family enjoyed this with breakfast.','I appreciated the careful packaging.','The quality was consistent across the pack.'];
 catalog uuid[]:=array['11111111-1111-4111-8111-000000000001','11111111-1111-4111-8111-000000000002','11111111-1111-4111-8111-000000000003','11111111-1111-4111-8111-000000000004','11111111-1111-4111-8111-000000000005','11111111-1111-4111-8111-000000000006','11111111-1111-4111-8111-000000000007','11111111-1111-4111-8111-000000000008','11111111-1111-4111-8111-000000000009','11111111-1111-4111-8111-000000000010','11111111-1111-4111-8111-000000000011','11111111-1111-4111-8111-000000000013','11111111-1111-4111-8111-000000000014','11111111-1111-4111-8111-000000000015','11111111-1111-4111-8111-000000000016','11111111-1111-4111-8111-000000000017','11111111-1111-4111-8111-000000000018','11111111-1111-4111-8111-000000000019','11111111-1111-4111-8111-000000000020','11111111-1111-4111-8111-000000000021','11111111-1111-4111-8111-000000000022','11111111-1111-4111-8111-000000000023','11111111-1111-4111-8111-000000000024','11111111-1111-4111-8111-000000000025','11111111-1111-4111-8111-000000000026','11111111-1111-4111-8111-000000000027','11111111-1111-4111-8111-000000000028','11111111-1111-4111-8111-000000000029','11111111-1111-4111-8111-000000000030','11111111-1111-4111-8111-000000000032','11111111-1111-4111-8111-000000000033','11111111-1111-4111-8111-000000000034','11111111-1111-4111-8111-000000000035']::uuid[];
 chronology text[]:=array['Confirmed','Processing','Packed','Shipped','Out for Delivery','Delivered'];
 uid uuid; i int; j int; k int; ordered_at timestamptz; email_address text; display_name text; phone_number text;
 addresses jsonb; cart jsonb; receipt jsonb; oid uuid; order_key uuid; product uuid; other uuid;
begin
 for i in 1..12 loop
  uid:=('11111111-1111-4111-8111-'||lpad((700+i)::text,12,'0'))::uuid;
  email_address:=case when i=11 then 'admin@deshihaat.test' when i=12 then 'manager@deshihaat.test' else 'customer'||i||'@deshihaat.test' end;
  display_name:=case when i=11 then 'DeshiHaat Admin' when i=12 then 'DeshiHaat Manager' else names[i] end;
  phone_number:='01755550'||lpad(i::text,3,'0');
  insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,recovery_token,email_change_token_new,email_change)
   values('00000000-0000-0000-0000-000000000000',uid,'authenticated','authenticated',email_address,
   extensions.crypt(encode(extensions.gen_random_bytes(32),'hex'),extensions.gen_salt('bf')),now(), '{"provider":"email","providers":["email"]}',jsonb_build_object('name',display_name),now(),now(),'','','','')
   on conflict(id) do nothing;
  insert into auth.identities(provider_id,user_id,identity_data,provider,last_sign_in_at,created_at,updated_at)
   values(uid::text,uid,jsonb_build_object('sub',uid::text,'email',email_address,'email_verified',true),'email',now(),now(),now())
   on conflict(provider_id,provider) do nothing;
  update public.profiles set phone=phone_number,created_at=now()-make_interval(days=>30-i) where id=uid;
  if i>10 then
   update public.roles set role=(case when i=11 then 'ADMIN' else 'MANAGER' end)::public.app_role where user_id=uid;
   continue;
  end if;
  addresses:=jsonb_build_object('name',display_name,'phone',phone_number,'email',email_address,'division',case when i%2=0 then 'Dhaka' else 'Chattogram' end,
   'district',case when i%2=0 then 'Dhaka' else 'Chattogram' end,'upazila',case when i%2=0 then 'Dhanmondi' else 'Pahartali' end,
   'area',case when i%2=0 then 'Dhanmondi' else 'Khulshi' end,'full_address','House '||i||', Road 7','postal_code',case when i%2=0 then '1209' else '4202' end);
  if not exists(select 1 from public.addresses where user_id=uid) then insert into public.addresses(user_id,details) values(uid,addresses); end if;
  for j in 1..2 loop
   order_key:=('11111111-1111-4111-8111-'||lpad((800+i*2+j)::text,12,'0'))::uuid;
   if exists(select 1 from public.orders where request_id=order_key) then continue; end if;
   product:=catalog[((i+j-2)%cardinality(catalog))+1];other:=catalog[((i+j+9)%cardinality(catalog))+1];
   cart:=jsonb_build_array(jsonb_build_object('product_id',product,'quantity',1),jsonb_build_object('product_id',other,'quantity',1+i%2));
   perform set_config('request.jwt.claim.sub',uid::text,true);
   perform set_config('request.jwt.claim.role','authenticated',true);
   receipt:=public.place_order(cart,addresses,case when i%2=0 then 'dhaka' else 'outside' end,'cod','',order_key);
   select id into oid from public.orders where request_id=order_key;
   ordered_at:=now()-make_interval(days=>case when j=1 then 14+i else i-1 end);
   update public.orders set created_at=ordered_at where id=oid;
   perform set_config('request.jwt.claim.sub','',true);
   perform set_config('request.jwt.claim.role','service_role',true);
   if j=2 and i=4 then
    perform public.transition_order(oid,'Cancelled');
   else
    for k in 1..(case when j=1 then 6 else (i-1)%6 end) loop
     perform public.transition_order(oid,chronology[k]::public.order_state);
    end loop;
   end if;
   update public.order_status_history set created_at=ordered_at+case status when 'Pending' then interval '0' when 'Confirmed' then interval '15 minutes' when 'Processing' then interval '1 hour' when 'Packed' then interval '2 hours' when 'Shipped' then interval '3 hours' when 'Out for Delivery' then interval '4 hours' when 'Delivered' then interval '5 hours' else interval '12 minutes' end
    where order_id=oid;
   if j=1 then
    perform set_config('request.jwt.claim.sub',uid::text,true);
    perform set_config('request.jwt.claim.role','authenticated',true);
    perform public.submit_review(product,(4+i%2)::smallint,notes[i]);
    perform public.submit_review(other,(4+(i+1)%2)::smallint,notes[(i+3)%10+1]);
    update public.reviews set status=(case when i=10 then 'Pending' else 'Approved' end)::public.review_state,created_at=ordered_at+interval '2 days' where user_id=uid;
   end if;
  end loop;
 end loop;
end $$;
