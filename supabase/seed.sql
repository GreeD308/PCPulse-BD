-- ============================================================================
-- PCPulse BD — Optional Sample Seed Data (Demonstration / Local Testing Only)
-- Run AFTER 001_initial_schema.sql in Supabase SQL Editor.
-- NOTICE: All prices are simulated demonstration records in BDT, not live quotes.
-- ============================================================================

-- 1. Shops directory
insert into public.shops (slug, name, short_name, city, website_url)
values
  ('startech', 'Star Tech', 'Star Tech', 'Dhaka', 'https://www.startech.com.bd'),
  ('ryans', 'Ryans Computers', 'Ryans', 'Dhaka', 'https://www.ryans.com'),
  ('techland', 'Tech Land BD', 'Tech Land', 'Dhaka', 'https://www.techlandbd.com'),
  ('ultratech', 'UltraTech BD', 'UltraTech', 'Dhaka', 'https://www.ultratech.com.bd'),
  ('skyland', 'Skyland Computer BD', 'Skyland', 'Dhaka', 'https://www.skyland.com.bd'),
  ('ucc', 'UCC BD', 'UCC', 'Dhaka', 'https://www.ucc.com.bd')
on conflict (slug) do nothing;

-- 2. Product catalog
insert into public.products (slug, name, brand, model, category, specs)
values
  ('prod-1', 'ZOTAC Gaming GeForce RTX 4070 Twin Edge OC 12GB', 'ZOTAC', 'RTX 4070 Twin Edge OC', 'GPU', '12GB GDDR6X • 192-bit • PCIe 4.0 • Dual Fan IceStorm 2.0'),
  ('prod-2', 'Gigabyte GeForce RTX 4060 EAGLE OC 8GB', 'Gigabyte', 'RTX 4060 EAGLE OC 8GB', 'GPU', '8GB GDDR6 • 128-bit • WINDFORCE 3X Cooling • Dual BIOS'),
  ('prod-3', 'Sapphire Pure AMD Radeon RX 7800 XT 16GB OC', 'Sapphire', 'RX 7800 XT Pure OC', 'GPU', '16GB GDDR6 • 256-bit • Triple Fan FrostBlade • RDNA 3'),
  ('prod-4', 'ASUS ROG Strix GeForce RTX 4070 Ti SUPER 16GB OC', 'ASUS', 'ROG Strix RTX 4070 Ti SUPER OC', 'GPU', '16GB GDDR6X • 256-bit • Axial-tech Fans • 2.5-slot Design'),
  ('prod-5', 'AMD Ryzen 7 7800X3D 8-Core 3D V-Cache Processor', 'AMD', 'Ryzen 7 7800X3D', 'CPU', '8 Cores / 16 Threads • 104MB Cache • 5.0GHz Boost • AM5'),
  ('prod-6', 'Intel Core i5-14600K 14-Core Raptor Lake Refresh', 'Intel', 'Core i5-14600K', 'CPU', '6P + 8E Cores / 20 Threads • 24MB Cache • 5.3GHz Boost • LGA1700'),
  ('prod-7', 'AMD Ryzen 5 7600 6-Core Gaming Processor', 'AMD', 'Ryzen 5 7600', 'CPU', '6 Cores / 12 Threads • 38MB Cache • 5.1GHz Boost • AM5'),
  ('prod-8', 'Intel Core i7-14700K 20-Core Raptor Lake Refresh', 'Intel', 'Core i7-14700K', 'CPU', '8P + 12E Cores / 28 Threads • 33MB Cache • 5.6GHz Boost • LGA1700'),
  ('prod-9', 'Corsair Vengeance 32GB (2x16GB) DDR5 6000MHz CL36', 'Corsair', 'Vengeance DDR5 32GB 6000MHz', 'RAM', 'DDR5 6000MT/s • CL36-36-36-76 • Intel XMP 3.0 & AMD EXPO'),
  ('prod-10', 'G.Skill Ripjaws S5 32GB (2x16GB) DDR5 6000MHz CL30', 'G.Skill', 'Ripjaws S5 DDR5 32GB 6000MHz', 'RAM', 'DDR5 6000MT/s • CL30-40-40-96 • Low Profile 33mm'),
  ('prod-11', 'Kingston Fury Beast 16GB DDR5 5600MHz CL40', 'Kingston', 'Fury Beast 16GB DDR5 5600MHz', 'RAM', 'DDR5 5600MT/s • Single 16GB DIMM • CL40 • Plug N Play'),
  ('prod-12', 'Samsung 990 PRO 2TB PCIe 4.0 NVMe M.2 SSD', 'Samsung', '990 PRO 2TB NVMe', 'SSD', 'Read 7450 MB/s • Write 6900 MB/s • V-NAND TLC • 5 Year Warranty'),
  ('prod-13', 'Lexar NM790 2TB PCIe Gen4 NVMe M.2 2280 SSD', 'Lexar', 'NM790 2TB NVMe Gen4', 'SSD', 'Read 7400 MB/s • Write 6500 MB/s • SLC Dynamic Cache'),
  ('prod-14', 'MSI B650 GAMING PLUS WIFI AM5 Motherboard', 'MSI', 'B650 GAMING PLUS WIFI', 'Motherboard', 'DDR5 • PCIe 4.0 • Wi-Fi 6E • 2.5G LAN • Extended Heatsink'),
  ('prod-15', 'ASUS TUF GAMING B650-PLUS WIFI AM5 DDR5 Motherboard', 'ASUS', 'TUF GAMING B650-PLUS WIFI', 'Motherboard', 'DDR5 • PCIe 5.0 M.2 • Wi-Fi 6 • 12+2 Dr.MOS VRMs'),
  ('prod-16', 'Corsair RM850x 850W 80 PLUS Gold Fully Modular PSU', 'Corsair', 'RM850x 80+ Gold', 'PSU', '850W • 80 PLUS Gold • Fully Modular • Zero RPM Fan Mode'),
  ('prod-17', 'Seagate Barracuda 2TB 7200RPM SATA HDD', 'Seagate', 'Barracuda 2TB 7200RPM', 'HDD', '3.5" Internal • 256MB Cache • SATA III 6Gb/s • CMR'),
  ('prod-18', 'LG 27GP850-B 27" QHD Nano IPS 165Hz Gaming Monitor', 'LG', '27GP850-B 27" QHD 165Hz', 'Monitor', '2560×1440 • Nano IPS • 1ms GtG • HDR400 • G-Sync / FreeSync'),
  ('prod-19', 'NZXT H5 Flow ATX Mid-Tower Airflow Case', 'NZXT', 'H5 Flow ATX Mid-Tower', 'Case', 'ATX Mid-Tower • Perforated Mesh • 2x 120mm Fans Included • USB-C'),
  ('prod-20', 'Gigabyte B760M DS3H AX DDR5 mATX Motherboard', 'Gigabyte', 'B760M DS3H AX DDR5', 'Motherboard', 'LGA1700 • DDR5 • PCIe 4.0 • Wi-Fi 6E • Micro-ATX')
on conflict (slug) do nothing;

-- 3. Sample approved & historical price reports (for demo evaluation)
with p as (select id, slug from public.products),
     s as (select id, slug from public.shops)
insert into public.price_reports (product_id, shop_id, price, stock_status, warranty, reported_at, status, verified, notes)
select p.id, s.id, v.price, v.stock_status, v.warranty, v.reported_at::timestamptz, 'approved', v.verified, 'Sample seed record'
from (
  values
    ('prod-1', 'startech', 67500, 'In Stock', '3 Years', '2026-11-14T10:00:00Z', true),
    ('prod-1', 'ryans',    69800, 'In Stock', '3 Years', '2026-11-13T10:00:00Z', true),
    ('prod-1', 'techland', 70500, 'In Stock', '3 Years', '2026-11-14T10:00:00Z', true),
    ('prod-1', 'skyland',  71800, 'In Stock', '3 Years', '2026-11-13T10:00:00Z', false),
    ('prod-1', 'startech', 73500, 'In Stock', '3 Years', '2026-10-01T10:00:00Z', true),
    ('prod-1', 'startech', 75800, 'In Stock', '3 Years', '2026-08-15T10:00:00Z', true),
    ('prod-1', 'startech', 78000, 'In Stock', '3 Years', '2026-06-15T10:00:00Z', true),
    ('prod-2', 'startech', 36500, 'In Stock', '3 Years', '2026-11-14T10:00:00Z', true),
    ('prod-2', 'ryans',    37200, 'In Stock', '3 Years', '2026-11-14T10:00:00Z', true),
    ('prod-5', 'ryans',    42500, 'Limited Stock', '3 Years', '2026-11-14T10:00:00Z', true),
    ('prod-5', 'startech', 42900, 'In Stock', '3 Years', '2026-11-14T10:00:00Z', true),
    ('prod-7', 'ultratech', 19400, 'In Stock', '3 Years', '2026-11-14T10:00:00Z', true),
    ('prod-14','skyland',  19500, 'In Stock', '3 Years', '2026-11-14T10:00:00Z', true),
    ('prod-16','startech', 15100, 'In Stock', '10 Years', '2026-11-14T10:00:00Z', true),
    ('prod-19','startech', 8800,  'In Stock', '2 Years', '2026-11-14T10:00:00Z', true)
) as v(product_slug, shop_slug, price, stock_status, warranty, reported_at, verified)
join p on p.slug = v.product_slug
join s on s.slug = v.shop_slug;
