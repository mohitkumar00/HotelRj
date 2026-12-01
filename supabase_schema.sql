-- ==============================================================================
-- HOTEL RJ — SUPABASE SCHEMA & INITIAL SEED DATA
-- Copy and paste this script directly into the Supabase SQL Editor:
-- https://app.supabase.com/project/_/sql
-- ==============================================================================

-- 1. BILLS TABLE (Dine-in, Takeaway, Room Folios, Banquet Events)
CREATE TABLE IF NOT EXISTS bills (
  id TEXT PRIMARY KEY,
  bill_number BIGINT,
  status TEXT NOT NULL DEFAULT 'settled', -- 'settled' | 'cancelled'
  cancel_reason TEXT,
  cancelled_by TEXT,
  cancelled_at TIMESTAMPTZ,
  department TEXT NOT NULL DEFAULT 'restaurant', -- 'restaurant' | 'rooms' | 'banquet'
  table_id TEXT,
  order_type TEXT DEFAULT 'dine-in',
  room_number TEXT,
  server_name TEXT,
  settled_by TEXT DEFAULT 'Cashier',
  customer_phone TEXT,
  customer_name TEXT,
  subtotal NUMERIC(10, 2) DEFAULT 0,
  tax NUMERIC(10, 2) DEFAULT 0,
  discount NUMERIC(10, 2) DEFAULT 0,
  total NUMERIC(10, 2) NOT NULL DEFAULT 0,
  payment_method TEXT DEFAULT 'cash', -- 'cash' | 'upi' | 'card' | 'room-folio' | 'split'
  items JSONB DEFAULT '[]'::jsonb,
  date_str TEXT,
  timestamp TIMESTAMPTZ DEFAULT now(),
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Ensure columns exist if table was already created
ALTER TABLE bills ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'settled';
ALTER TABLE bills ADD COLUMN IF NOT EXISTS cancel_reason TEXT;
ALTER TABLE bills ADD COLUMN IF NOT EXISTS cancelled_by TEXT;
ALTER TABLE bills ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ;
ALTER TABLE bills ADD COLUMN IF NOT EXISTS payment_details JSONB DEFAULT '{}'::jsonb;

CREATE INDEX IF NOT EXISTS idx_bills_date_str ON bills(date_str);
CREATE INDEX IF NOT EXISTS idx_bills_department ON bills(department);
CREATE INDEX IF NOT EXISTS idx_bills_timestamp ON bills(timestamp DESC);

-- 2. ANTI-THEFT AUDIT LOGS TABLE (KOT cancellations, voids, discounts, Kitchen 86 sold out)
CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL DEFAULT 'ITEM_VOID',
  table_id TEXT,
  staff_name TEXT,
  item_name TEXT,
  item_price NUMERIC(10, 2) DEFAULT 0,
  quantity INTEGER DEFAULT 1,
  reason TEXT,
  date_str TEXT,
  timestamp TIMESTAMPTZ DEFAULT now(),
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_timestamp ON audit_logs(timestamp DESC);

-- 3. PETTY CASH EXPENSES TABLE (Daily Kharacha)
CREATE TABLE IF NOT EXISTS expenses (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL,
  amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
  paid_by TEXT DEFAULT 'Cash Drawer',
  notes TEXT,
  recorded_by TEXT DEFAULT 'Cashier',
  date_str TEXT,
  timestamp TIMESTAMPTZ DEFAULT now(),
  created_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE expenses ADD COLUMN IF NOT EXISTS title TEXT;
CREATE INDEX IF NOT EXISTS idx_expenses_date_str ON expenses(date_str);

-- 4. LIVE MENU ITEMS TABLE (Dishes, Pricing & Kitchen 86 Sold-Out Status)
CREATE TABLE IF NOT EXISTS menu_items (
  id TEXT PRIMARY KEY,
  category_id TEXT NOT NULL,
  category_title TEXT,
  name TEXT NOT NULL,
  hindi_name TEXT,
  price NUMERIC(10, 2) NOT NULL DEFAULT 0,
  dietary TEXT DEFAULT 'veg', -- 'veg' | 'non-veg' | 'egg'
  image TEXT,
  is_available BOOLEAN DEFAULT true,
  popular BOOLEAN DEFAULT false,
  variants JSONB DEFAULT '[]'::jsonb,
  description TEXT,
  updated_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE menu_items ADD COLUMN IF NOT EXISTS image TEXT;
ALTER TABLE menu_items ADD COLUMN IF NOT EXISTS variants JSONB DEFAULT '[]'::jsonb;

CREATE INDEX IF NOT EXISTS idx_menu_items_available ON menu_items(is_available);
CREATE INDEX IF NOT EXISTS idx_menu_items_category ON menu_items(category_id);

-- 5. HOTEL ROOMS TABLE (Live Housekeeping & Occupancy Status)
CREATE TABLE IF NOT EXISTS rooms (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  tier TEXT DEFAULT 'deluxe', -- 'deluxe' | 'executive' | 'family'
  price_per_night NUMERIC(10, 2) NOT NULL DEFAULT 1600,
  status TEXT DEFAULT 'available', -- 'available' | 'occupied' | 'dirty' | 'maintenance'
  max_guests INTEGER DEFAULT 2,
  bed_type TEXT,
  guest_name TEXT,
  check_in_date TEXT,
  check_out_date TEXT,
  folio_amount NUMERIC(10, 2) DEFAULT 0,
  notes TEXT,
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_rooms_status ON rooms(status);

-- 6. TABLES & OUTLETS CONFIGURATION (Dining Tables, Parcel Slots, Banquet)
CREATE TABLE IF NOT EXISTS tables_config (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  section TEXT DEFAULT 'dining', -- 'dining' | 'parcel' | 'lawn' | 'banquet'
  capacity INTEGER DEFAULT 4,
  is_active BOOLEAN DEFAULT true,
  sort_order INTEGER DEFAULT 1,
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_tables_config_section ON tables_config(section);

-- 6b. BANQUET & EVENT BOOKINGS (Advance Bookings & Calendar with Conflict Prevention)
CREATE TABLE IF NOT EXISTS banquet_bookings (
  id TEXT PRIMARY KEY,
  event_date DATE NOT NULL,
  slot TEXT NOT NULL, -- 'lunch' | 'dinner' | 'fullday' | 'custom'
  custom_start_time TEXT, -- '10:00'
  custom_end_time TEXT, -- '15:00'
  venue TEXT NOT NULL, -- 'Banquet Hall 1 (AC)' | 'Garden Lawn' | 'Combined / Full Property'
  event_type TEXT NOT NULL, -- 'Birthday Party' | 'Wedding / Reception' | 'Anniversary' | 'Corporate / Conference' | 'Kitty Party' | 'Other Function'
  no_of_guests INTEGER NOT NULL DEFAULT 50,
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  total_amount NUMERIC(10,2) DEFAULT 0,
  advance_paid NUMERIC(10,2) DEFAULT 0,
  balance_due NUMERIC(10,2) DEFAULT 0,
  advance_payment_mode TEXT DEFAULT 'Cash', -- 'Cash' | 'UPI' | 'Card' | 'Bank Transfer'
  special_notes TEXT,
  status TEXT DEFAULT 'confirmed', -- 'confirmed' | 'tentative' | 'completed' | 'cancelled'
  created_by TEXT DEFAULT 'Counter Manager',
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_banquet_event_date ON banquet_bookings(event_date);
CREATE INDEX IF NOT EXISTS idx_banquet_venue ON banquet_bookings(venue);
CREATE INDEX IF NOT EXISTS idx_banquet_status ON banquet_bookings(status);

-- 7. ROW LEVEL SECURITY (RLS) POLICIES
ALTER TABLE bills ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE menu_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE tables_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE banquet_bookings ENABLE ROW LEVEL SECURITY;

-- 6c. STAFF DIRECTORY, ATTENDANCE, ADVANCES & PAYROLL
CREATE TABLE IF NOT EXISTS staff_members (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  emergency_contact TEXT,
  role TEXT NOT NULL DEFAULT 'Waiter',
  department TEXT NOT NULL DEFAULT 'restaurant',
  shift TEXT NOT NULL DEFAULT 'full_day',
  pay_type TEXT NOT NULL DEFAULT 'monthly',
  base_salary NUMERIC(10, 2) NOT NULL DEFAULT 0,
  overtime_rate NUMERIC(10, 2) NOT NULL DEFAULT 0,
  join_date DATE NOT NULL DEFAULT CURRENT_DATE,
  id_proof_note TEXT,
  show_in_pos BOOLEAN NOT NULL DEFAULT true,
  status TEXT NOT NULL DEFAULT 'active',
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS staff_attendance (
  id TEXT PRIMARY KEY,
  staff_id TEXT NOT NULL REFERENCES staff_members(id) ON DELETE CASCADE,
  date_str TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'present',
  check_in TEXT,
  check_out TEXT,
  overtime_hours NUMERIC(5, 2) NOT NULL DEFAULT 0,
  notes TEXT,
  marked_by TEXT DEFAULT 'Manager',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (staff_id, date_str)
);

CREATE TABLE IF NOT EXISTS staff_advances (
  id TEXT PRIMARY KEY,
  staff_id TEXT NOT NULL REFERENCES staff_members(id) ON DELETE CASCADE,
  date_str TEXT NOT NULL,
  entry_type TEXT NOT NULL DEFAULT 'advance',
  amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
  payment_mode TEXT NOT NULL DEFAULT 'Cash',
  notes TEXT,
  linked_expense_id TEXT,
  recorded_by TEXT DEFAULT 'Manager',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS staff_payroll (
  id TEXT PRIMARY KEY,
  staff_id TEXT NOT NULL REFERENCES staff_members(id) ON DELETE CASCADE,
  month_str TEXT NOT NULL,
  pay_type TEXT NOT NULL DEFAULT 'monthly',
  base_salary NUMERIC(10, 2) NOT NULL DEFAULT 0,
  days_in_month INTEGER NOT NULL DEFAULT 30,
  present_days NUMERIC(5, 1) NOT NULL DEFAULT 0,
  half_days NUMERIC(5, 1) NOT NULL DEFAULT 0,
  paid_leaves_and_offs NUMERIC(5, 1) NOT NULL DEFAULT 0,
  absent_days NUMERIC(5, 1) NOT NULL DEFAULT 0,
  overtime_hours NUMERIC(6, 2) NOT NULL DEFAULT 0,
  earned_base_pay NUMERIC(10, 2) NOT NULL DEFAULT 0,
  overtime_pay NUMERIC(10, 2) NOT NULL DEFAULT 0,
  bonuses NUMERIC(10, 2) NOT NULL DEFAULT 0,
  advances_deducted NUMERIC(10, 2) NOT NULL DEFAULT 0,
  other_deductions NUMERIC(10, 2) NOT NULL DEFAULT 0,
  net_payable NUMERIC(10, 2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'draft',
  payment_mode TEXT,
  paid_at TIMESTAMPTZ,
  paid_by TEXT,
  linked_expense_id TEXT,
  notes TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (staff_id, month_str)
);

ALTER TABLE staff_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE staff_attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE staff_advances ENABLE ROW LEVEL SECURITY;
ALTER TABLE staff_payroll ENABLE ROW LEVEL SECURITY;

-- 6d. ROOM STAYS & CHECKOUT BILLING
CREATE TABLE IF NOT EXISTS room_stays (
  id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL,
  room_name TEXT NOT NULL,
  stay_type TEXT NOT NULL DEFAULT 'nightly',
  guest_name TEXT NOT NULL,
  guest_phone TEXT,
  num_guests INTEGER NOT NULL DEFAULT 1,
  id_proof_note TEXT,
  check_in_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  check_in_date TEXT NOT NULL,
  expected_check_out_date TEXT,
  check_out_at TIMESTAMPTZ,
  check_out_date TEXT,
  nightly_rate NUMERIC(10, 2) NOT NULL DEFAULT 0,
  nights INTEGER NOT NULL DEFAULT 1,
  custom_stay_price NUMERIC(10, 2) NOT NULL DEFAULT 0,
  extra_charges JSONB NOT NULL DEFAULT '[]'::jsonb,
  advance_paid NUMERIC(10, 2) NOT NULL DEFAULT 0,
  advance_payment_mode TEXT DEFAULT 'Cash',
  discount NUMERIC(10, 2) NOT NULL DEFAULT 0,
  gst_percent NUMERIC(5, 2) NOT NULL DEFAULT 0,
  tax_amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
  total_amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active',
  bill_id TEXT,
  bill_number BIGINT,
  payment_method TEXT,
  notes TEXT,
  created_by TEXT DEFAULT 'Manager',
  settled_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE room_stays ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS banquet_bookings_all ON banquet_bookings;
CREATE POLICY banquet_bookings_all ON banquet_bookings
  FOR ALL
  USING (true)
  WITH CHECK (true);

-- NOTE: The previous wide-open anon policies were removed on purpose.
-- Apply supabase/migrations/20261106b_lockdown_rls.sql (after 20261106a_device_pairing_tables.sql) to enable secure access
-- (public read of menu_items only; everything else for paired devices).
-- Until that migration runs on a fresh project, the tables above are inaccessible to anon.

-- ==============================================================================
-- 8. INITIAL SEED DATA: ROOMS (10 Rooms)
-- ==============================================================================
INSERT INTO rooms (id, name, tier, price_per_night, status, max_guests, bed_type)
VALUES
  ('room-101', 'Room 101 (Deluxe King)', 'deluxe', 1600, 'available', 2, '1 King Bed'),
  ('room-102', 'Room 102 (Deluxe King)', 'deluxe', 1600, 'available', 2, '1 King Bed'),
  ('room-103', 'Room 103 (Deluxe King)', 'deluxe', 1600, 'available', 2, '1 King Bed'),
  ('room-201', 'Room 201 (Super Deluxe)', 'executive', 2200, 'available', 2, '1 King Bed'),
  ('room-202', 'Room 202 (Super Deluxe)', 'executive', 2200, 'available', 2, '1 King Bed'),
  ('room-203', 'Room 203 (Super Deluxe)', 'executive', 2200, 'available', 2, '1 King Bed'),
  ('room-204', 'Room 204 (Super Deluxe)', 'executive', 2200, 'available', 2, '1 King Bed'),
  ('room-301', 'Room 301 (Family Suite)', 'family', 3000, 'available', 4, '2 Double Beds'),
  ('room-302', 'Room 302 (Family Suite)', 'family', 3000, 'available', 4, '2 Double Beds'),
  ('room-305', 'Room 305 (Family Suite)', 'family', 3000, 'available', 4, '2 Double Beds')
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  tier = EXCLUDED.tier,
  price_per_night = EXCLUDED.price_per_night,
  status = EXCLUDED.status,
  max_guests = EXCLUDED.max_guests,
  bed_type = EXCLUDED.bed_type;

-- ==============================================================================
-- 9. INITIAL SEED DATA: TABLES & OUTLETS (19 Slots)
-- ==============================================================================
INSERT INTO tables_config (id, name, section, capacity, is_active, sort_order)
VALUES
  ('T-1', 'Table 1', 'dining', 4, true, 1),
  ('T-2', 'Table 2', 'dining', 4, true, 2),
  ('T-3', 'Table 3', 'dining', 4, true, 3),
  ('T-4', 'Table 4', 'dining', 4, true, 4),
  ('T-5', 'Table 5', 'dining', 4, true, 5),
  ('T-6', 'Table 6', 'dining', 4, true, 6),
  ('T-7', 'Table 7', 'dining', 6, true, 7),
  ('T-8', 'Table 8', 'dining', 6, true, 8),
  ('T-9', 'Table 9', 'dining', 6, true, 9),
  ('T-10', 'Table 10', 'dining', 8, true, 10),
  ('T-11', 'Table 11', 'dining', 8, true, 11),
  ('T-12', 'Table 12', 'dining', 8, true, 12),
  ('Parcel 1', 'Parcel 1', 'parcel', 1, true, 13),
  ('Parcel 2', 'Parcel 2', 'parcel', 1, true, 14),
  ('Parcel 3', 'Parcel 3', 'parcel', 1, true, 15),
  ('Parcel 4', 'Parcel 4', 'parcel', 1, true, 16),
  ('Takeaway Counter', 'Takeaway Counter', 'parcel', 1, true, 17),
  ('Lawn 1', 'Lawn Table 1', 'lawn', 6, true, 18),
  ('Banquet Hall', 'Banquet Hall 1', 'banquet', 50, true, 19)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  section = EXCLUDED.section,
  capacity = EXCLUDED.capacity,
  is_active = EXCLUDED.is_active,
  sort_order = EXCLUDED.sort_order;

-- ==============================================================================
-- 10. INITIAL SEED DATA: DISHES & MENU ITEMS (Revised Menu V2 — 12 Classic Categories, 325 Items)
-- ==============================================================================
INSERT INTO menu_items (
  id, category_id, category_title, name, hindi_name, price, dietary, image, is_available, popular, variants, description
)
VALUES
  -- 1. Veg Starters & Snacks (veg-starters) (37 items)
  ('sal-1', 'veg-starters', 'Veg Starters & Snacks', 'Green Salad', NULL, 80, 'veg', './images/food/green-salad.jpg', true, true, '[]'::jsonb, NULL),
  ('sal-2', 'veg-starters', 'Veg Starters & Snacks', 'Mix Salad', NULL, 80, 'veg', './images/food/russian-salad.jpg', true, false, '[]'::jsonb, NULL),
  ('sal-3', 'veg-starters', 'Veg Starters & Snacks', 'Onion Ring Salad', NULL, 50, 'veg', './images/food/green-salad.jpg', true, false, '[]'::jsonb, NULL),
  ('sal-4', 'veg-starters', 'Veg Starters & Snacks', 'Veg Raita', NULL, 80, 'veg', './images/food/boondi-raita.jpg', true, false, '[]'::jsonb, NULL),
  ('sal-5', 'veg-starters', 'Veg Starters & Snacks', 'Boondi Curd Raita', NULL, 90, 'veg', './images/food/boondi-raita.jpg', true, true, '[]'::jsonb, NULL),
  ('sal-6', 'veg-starters', 'Veg Starters & Snacks', 'Plain Curd', NULL, 60, 'veg', './images/food/boondi-raita.jpg', true, false, '[]'::jsonb, NULL),
  ('pap-1', 'veg-starters', 'Veg Starters & Snacks', 'Plain Papad', NULL, 30, 'veg', './images/food/roasted-papad.jpg', true, false, '[]'::jsonb, NULL),
  ('pap-2', 'veg-starters', 'Veg Starters & Snacks', 'Roast Papad', NULL, 20, 'veg', './images/food/roasted-papad.jpg', true, false, '[]'::jsonb, NULL),
  ('pap-3', 'veg-starters', 'Veg Starters & Snacks', 'Masala Papad', NULL, 60, 'veg', './images/food/masala-papad.jpg', true, true, '[]'::jsonb, NULL),
  ('pap-4', 'veg-starters', 'Veg Starters & Snacks', 'French Fries', NULL, 120, 'veg', './images/food/french-fries.jpg', true, true, '[]'::jsonb, NULL),
  ('pap-5', 'veg-starters', 'Veg Starters & Snacks', 'Peanut Masala', NULL, 100, 'veg', './images/food/peanut-masala.jpg', true, false, '[]'::jsonb, NULL),
  ('pap-6', 'veg-starters', 'Veg Starters & Snacks', 'Chana Fry', NULL, 110, 'veg', './images/food/chana-masala.jpg', true, false, '[]'::jsonb, NULL),
  ('cv-1', 'veg-starters', 'Veg Starters & Snacks', 'Paneer Pakoda', NULL, 180, 'veg', './images/food/paneer-pakoda.jpg', true, false, '[]'::jsonb, NULL),
  ('cv-2', 'veg-starters', 'Veg Starters & Snacks', 'Mushroom Pakoda', NULL, 170, 'veg', './images/food/mushroom-chilli.jpg', true, false, '[]'::jsonb, NULL),
  ('cv-3', 'veg-starters', 'Veg Starters & Snacks', 'Veg Pakoda', NULL, 120, 'veg', './images/food/mix-veg-pakoda.jpg', true, false, '[]'::jsonb, NULL),
  ('cv-4', 'veg-starters', 'Veg Starters & Snacks', 'Onion Pakoda', NULL, 120, 'veg', './images/food/onion-pakoda.jpg', true, false, '[]'::jsonb, NULL),
  ('cv-5', 'veg-starters', 'Veg Starters & Snacks', 'Hara Bhara Kebab', NULL, 210, 'veg', './images/food/hara-bhara-kebab.jpg', true, true, '[]'::jsonb, NULL),
  ('cv-11', 'veg-starters', 'Veg Starters & Snacks', 'Paneer 65', NULL, 260, 'veg', './images/food/paneer-65.jpg', true, false, '[]'::jsonb, NULL),
  ('cv-12', 'veg-starters', 'Veg Starters & Snacks', 'Mushroom 65', NULL, 250, 'veg', './images/food/chilli-mushroom-dry.jpg', true, false, '[]'::jsonb, NULL),
  ('cv-18', 'veg-starters', 'Veg Starters & Snacks', 'Corn Crispy', NULL, 180, 'veg', './images/food/crispy-corn.jpg', true, true, '[]'::jsonb, NULL),
  ('cv-20', 'veg-starters', 'Veg Starters & Snacks', 'American Corn Salt & Pepper', NULL, 190, 'veg', './images/food/corn-salt-pepper.jpg', true, false, '[]'::jsonb, NULL),
  ('cv-21', 'veg-starters', 'Veg Starters & Snacks', 'Paneer Hot Pan', NULL, 260, 'veg', './images/food/paneer-tikka.jpg', true, false, '[]'::jsonb, NULL),
  ('cv-22', 'veg-starters', 'Veg Starters & Snacks', 'Mushroom Hot Pan', NULL, 250, 'veg', './images/food/chilli-mushroom-dry.jpg', true, false, '[]'::jsonb, NULL),
  ('cv-23', 'veg-starters', 'Veg Starters & Snacks', 'Paneer Black Pepper Dry', NULL, 250, 'veg', './images/food/chilli-paneer-dry.jpg', true, false, '[]'::jsonb, NULL),
  ('cv-24', 'veg-starters', 'Veg Starters & Snacks', 'Mushroom Black Pepper Dry', NULL, 240, 'veg', './images/food/mushroom-chilli.jpg', true, false, '[]'::jsonb, NULL),
  ('cv-25', 'veg-starters', 'Veg Starters & Snacks', 'Paneer Red & Hot', NULL, 260, 'veg', './images/food/paneer-65.jpg', true, false, '[]'::jsonb, NULL),
  ('cv-26', 'veg-starters', 'Veg Starters & Snacks', 'Mushroom Red & Hot', NULL, 250, 'veg', './images/food/chilli-mushroom-dry.jpg', true, false, '[]'::jsonb, NULL),
  ('cv-27', 'veg-starters', 'Veg Starters & Snacks', 'Paneer Thai Garlic Dry', NULL, 250, 'veg', './images/food/chilli-paneer-dry.jpg', true, false, '[]'::jsonb, NULL),
  ('cv-28', 'veg-starters', 'Veg Starters & Snacks', 'Mushroom Thai Garlic Dry', NULL, 240, 'veg', './images/food/mushroom-chilli.jpg', true, false, '[]'::jsonb, NULL),
  ('cv-29', 'veg-starters', 'Veg Starters & Snacks', 'Western Basil Leaf Paneer Dry', NULL, 250, 'veg', './images/food/chilli-paneer-dry.jpg', true, false, '[]'::jsonb, NULL),
  ('cv-30', 'veg-starters', 'Veg Starters & Snacks', 'Western Basil Leaf Mushroom Dry', NULL, 240, 'veg', './images/food/chilli-mushroom-dry.jpg', true, false, '[]'::jsonb, NULL),
  ('cv-31', 'veg-starters', 'Veg Starters & Snacks', 'BBQ Paneer Dry', NULL, 250, 'veg', './images/food/paneer-tikka.jpg', true, false, '[]'::jsonb, NULL),
  ('cv-32', 'veg-starters', 'Veg Starters & Snacks', 'BBQ Mushroom Dry', NULL, 240, 'veg', './images/food/mushroom-chilli.jpg', true, false, '[]'::jsonb, NULL),
  ('cv-33', 'veg-starters', 'Veg Starters & Snacks', 'Paneer Red Garlic Pepper Dry', NULL, 200, 'veg', './images/food/chilli-paneer-dry.jpg', true, false, '[]'::jsonb, NULL),
  ('cv-34', 'veg-starters', 'Veg Starters & Snacks', 'Mushroom Red Garlic Pepper Dry', NULL, 190, 'veg', './images/food/chilli-mushroom-dry.jpg', true, false, '[]'::jsonb, NULL),
  ('cv-35', 'veg-starters', 'Veg Starters & Snacks', 'Cheese Balls', NULL, 220, 'veg', './images/food/cheese-balls.jpg', true, false, '[]'::jsonb, NULL),
  ('cv-36', 'veg-starters', 'Veg Starters & Snacks', 'Cheese Corn Balls', NULL, 190, 'veg', './images/food/cheese-balls.jpg', true, false, '[]'::jsonb, NULL),

  -- 2. Non-Veg Starters & Kebabs (non-veg-starters) (32 items)
  ('cnv-1', 'non-veg-starters', 'Non-Veg Starters & Kebabs', 'Chicken Fry (4 Pcs)', NULL, 220, 'non-veg', './images/food/chicken-pakoda.jpg', true, false, '[]'::jsonb, NULL),
  ('cnv-2', 'non-veg-starters', 'Non-Veg Starters & Kebabs', 'Chicken Koliwada (8 Pcs)', NULL, 310, 'non-veg', './images/food/chicken-koliwada.jpg', true, false, '[]'::jsonb, NULL),
  ('cnv-3', 'non-veg-starters', 'Non-Veg Starters & Kebabs', 'Egg Pakoda (6 Pcs)', NULL, 150, 'egg', './images/food/egg-pakoda.jpg', true, false, '[]'::jsonb, NULL),
  ('cnv-4', 'non-veg-starters', 'Non-Veg Starters & Kebabs', 'Chicken Lollipop (8 Pcs)', NULL, 270, 'non-veg', './images/food/chicken-lollipop.jpg', true, true, '[]'::jsonb, NULL),
  ('cnv-5', 'non-veg-starters', 'Non-Veg Starters & Kebabs', 'Apple Chicken Gravy (6 Pcs)', NULL, 290, 'non-veg', './images/food/chilli-chicken-gravy.jpg', true, false, '[]'::jsonb, NULL),
  ('cnv-6', 'non-veg-starters', 'Non-Veg Starters & Kebabs', 'Drums of Heaven (8 Pcs)', NULL, 300, 'non-veg', './images/food/chicken-wings.jpg', true, true, '[]'::jsonb, NULL),
  ('cnv-7', 'non-veg-starters', 'Non-Veg Starters & Kebabs', 'Chicken Crispy', NULL, 240, 'non-veg', './images/food/crispy-chicken.jpg', true, true, '[]'::jsonb, NULL),
  ('cnv-9', 'non-veg-starters', 'Non-Veg Starters & Kebabs', 'Chicken 65', NULL, 260, 'non-veg', './images/food/chicken-65.jpg', true, true, '[]'::jsonb, NULL),
  ('cnv-10', 'non-veg-starters', 'Non-Veg Starters & Kebabs', 'Chicken Hot Pan (8 Pcs)', NULL, 310, 'non-veg', './images/food/chilli-chicken-dry.jpg', true, false, '[]'::jsonb, NULL),
  ('cnv-11', 'non-veg-starters', 'Non-Veg Starters & Kebabs', 'Hot Garlic Chicken Dry (8 Pcs)', NULL, 250, 'non-veg', './images/food/garlic-chicken.jpg', true, false, '[]'::jsonb, NULL),
  ('cnv-12', 'non-veg-starters', 'Non-Veg Starters & Kebabs', 'Chicken Golden Pepper Dry (8 Pcs)', NULL, 260, 'non-veg', './images/food/lemon-chicken.jpg', true, false, '[]'::jsonb, NULL),
  ('cnv-13', 'non-veg-starters', 'Non-Veg Starters & Kebabs', 'Kaju Chicken Dry', NULL, 290, 'non-veg', './images/food/chilli-chicken-dry.jpg', true, false, '[]'::jsonb, NULL),
  ('cnv-14', 'non-veg-starters', 'Non-Veg Starters & Kebabs', 'Chicken Black Pepper Dry (8 Pcs)', NULL, 260, 'non-veg', './images/food/chilli-chicken-dry.jpg', true, false, '[]'::jsonb, NULL),
  ('cnv-15', 'non-veg-starters', 'Non-Veg Starters & Kebabs', 'Chicken Thai Garlic', NULL, 280, 'non-veg', './images/food/garlic-chicken.jpg', true, false, '[]'::jsonb, NULL),
  ('cnv-16', 'non-veg-starters', 'Non-Veg Starters & Kebabs', 'Chicken Red & Hot', NULL, 260, 'non-veg', './images/food/chicken-65.jpg', true, false, '[]'::jsonb, NULL),
  ('cnv-17', 'non-veg-starters', 'Non-Veg Starters & Kebabs', 'Chicken Western Basil Leaves', NULL, 260, 'non-veg', './images/food/chilli-chicken-dry.jpg', true, false, '[]'::jsonb, NULL),
  ('cnv-18', 'non-veg-starters', 'Non-Veg Starters & Kebabs', 'Chicken BBQ Sauce', NULL, 260, 'non-veg', './images/food/chicken-wings.jpg', true, false, '[]'::jsonb, NULL),
  ('cnv-19', 'non-veg-starters', 'Non-Veg Starters & Kebabs', 'Chicken Red Garlic Pepper Dry (8 Pcs)', NULL, 260, 'non-veg', './images/food/garlic-chicken.jpg', true, false, '[]'::jsonb, NULL),
  ('cnv-20', 'non-veg-starters', 'Non-Veg Starters & Kebabs', 'Chicken Dry Dum (8 Pcs)', NULL, 250, 'non-veg', './images/food/crispy-chicken.jpg', true, false, '[]'::jsonb, NULL),
  ('tdv-1', 'non-veg-starters', 'Non-Veg Starters & Kebabs', 'Chicken Tandoori Kebab', NULL, 300, 'non-veg', './images/food/tandoori-chicken-half.jpg', true, true, '[{"label":"Half (4 Pcs)","price":300},{"label":"Full (8 Pcs)","price":550}]'::jsonb, NULL),
  ('tdv-2', 'non-veg-starters', 'Non-Veg Starters & Kebabs', 'Chicken Tikka Kebab (8 Pcs)', NULL, 330, 'non-veg', './images/food/chicken-tikka.jpg', true, true, '[]'::jsonb, NULL),
  ('tdv-3', 'non-veg-starters', 'Non-Veg Starters & Kebabs', 'Chicken Malai Tikka Kebab (8 Pcs)', NULL, 350, 'non-veg', './images/food/chicken-malai-tikka.jpg', true, true, '[]'::jsonb, NULL),
  ('tdv-4', 'non-veg-starters', 'Non-Veg Starters & Kebabs', 'Chicken Tangdi Kebab (2 Pcs)', NULL, 310, 'non-veg', './images/food/chicken-tangdi-kebab-2-pcs.jpg', true, false, '[]'::jsonb, NULL),
  ('tdv-5', 'non-veg-starters', 'Non-Veg Starters & Kebabs', 'Chicken Seekh Kebab (8 Pcs)', NULL, 320, 'non-veg', './images/food/chicken-seekh-kebab.jpg', true, false, '[]'::jsonb, NULL),
  ('tdv-6', 'non-veg-starters', 'Non-Veg Starters & Kebabs', 'Chicken Reshmi Kebab (8 Pcs)', NULL, 350, 'non-veg', './images/food/chicken-reshmi-kebab.jpg', true, false, '[]'::jsonb, NULL),
  ('tdv-7', 'non-veg-starters', 'Non-Veg Starters & Kebabs', 'Chicken Afghani Kebab (8 Pcs)', NULL, 360, 'non-veg', './images/food/chicken-afghani-kebab.jpg', true, false, '[]'::jsonb, NULL),
  ('tdv-8', 'non-veg-starters', 'Non-Veg Starters & Kebabs', 'Chicken Hyderabadi Kebab (8 Pcs)', NULL, 340, 'non-veg', './images/food/chicken-hariyali-kebab.jpg', true, false, '[]'::jsonb, NULL),
  ('tdv-9', 'non-veg-starters', 'Non-Veg Starters & Kebabs', 'Chicken Angara Tikka Kebab (8 Pcs)', NULL, 340, 'non-veg', './images/food/chicken-tikka.jpg', true, false, '[]'::jsonb, NULL),
  ('tdv-10', 'non-veg-starters', 'Non-Veg Starters & Kebabs', 'Chicken Pudina Tikka Kebab (8 Pcs)', NULL, 340, 'non-veg', './images/food/chicken-hariyali-kebab.jpg', true, false, '[]'::jsonb, NULL),
  ('tdv-11', 'non-veg-starters', 'Non-Veg Starters & Kebabs', 'Chicken Kalimirch Kebab', NULL, 350, 'non-veg', './images/food/chicken-malai-tikka.jpg', true, false, '[{"label":"Half (4 Pcs)","price":350},{"label":"Full (8 Pcs)","price":650}]'::jsonb, NULL),
  ('tdv-12', 'non-veg-starters', 'Non-Veg Starters & Kebabs', 'Chicken Dilkhush Kebab (8 Pcs)', NULL, 350, 'non-veg', './images/food/chicken-reshmi-kebab.jpg', true, false, '[]'::jsonb, NULL),
  ('tdv-13', 'non-veg-starters', 'Non-Veg Starters & Kebabs', 'Chicken Rangoli Kebab (8 Pcs)', NULL, 390, 'non-veg', './images/food/chicken-afghani-kebab.jpg', true, false, '[]'::jsonb, NULL),

  -- 3. Chinese Veg (chinese-veg) (22 items)
  ('cv-6', 'chinese-veg', 'Chinese Veg', 'Potato Chilli', NULL, 160, 'veg', './images/food/honey-chilli-potato.jpg', true, false, '[]'::jsonb, NULL),
  ('cv-7', 'chinese-veg', 'Chinese Veg', 'Honey Chilli Potato', NULL, 180, 'veg', './images/food/honey-chilli-potato.jpg', true, true, '[]'::jsonb, NULL),
  ('cv-8', 'chinese-veg', 'Chinese Veg', 'Paneer Chilli', NULL, 230, 'veg', './images/food/chilli-paneer-dry.jpg', true, true, '[{"label":"Dry","price":230},{"label":"Gravy","price":250}]'::jsonb, NULL),
  ('cv-9', 'chinese-veg', 'Chinese Veg', 'Mushroom Chilli', NULL, 210, 'veg', './images/food/chilli-mushroom-dry.jpg', true, true, '[{"label":"Dry","price":210},{"label":"Gravy","price":230}]'::jsonb, NULL),
  ('cv-10', 'chinese-veg', 'Chinese Veg', 'Veg Manchurian', NULL, 180, 'veg', './images/food/veg-manchurian-dry.jpg', true, true, '[{"label":"Dry","price":180},{"label":"Gravy","price":200}]'::jsonb, NULL),
  ('cv-13', 'chinese-veg', 'Chinese Veg', 'Baby Corn Chilli Dry', NULL, 200, 'veg', './images/food/baby-corn-chilli.jpg', true, false, '[]'::jsonb, NULL),
  ('cv-14', 'chinese-veg', 'Chinese Veg', 'Baby Corn Crispy', NULL, 200, 'veg', './images/food/crispy-baby-corn.jpg', true, false, '[]'::jsonb, NULL),
  ('cv-15', 'chinese-veg', 'Chinese Veg', 'Veg Crispy', NULL, 180, 'veg', './images/food/crispy-veg.jpg', true, false, '[]'::jsonb, NULL),
  ('cv-16', 'chinese-veg', 'Chinese Veg', 'Paneer Schezwan Dry', NULL, 240, 'veg', './images/food/chilli-paneer-dry.jpg', true, false, '[]'::jsonb, NULL),
  ('cv-17', 'chinese-veg', 'Chinese Veg', 'Mushroom Schezwan Dry', NULL, 230, 'veg', './images/food/mushroom-chilli.jpg', true, false, '[]'::jsonb, NULL),
  ('cv-19', 'chinese-veg', 'Chinese Veg', 'Thai Corn Chilli Dry', NULL, 250, 'veg', './images/food/baby-corn-chilli.jpg', true, false, '[]'::jsonb, NULL),
  ('cv-37', 'chinese-veg', 'Chinese Veg', 'Veg Spring Roll', NULL, 160, 'veg', './images/food/veg-spring-roll.jpg', true, false, '[]'::jsonb, NULL),
  ('cv-38', 'chinese-veg', 'Chinese Veg', 'Paneer Spring Roll', NULL, 190, 'veg', './images/food/paneer-spring-roll.jpg', true, false, '[]'::jsonb, NULL),
  ('cv-39', 'chinese-veg', 'Chinese Veg', 'Mushroom Spring Roll', NULL, 180, 'veg', './images/food/veg-spring-roll.jpg', true, false, '[]'::jsonb, NULL),
  ('ndl-1', 'chinese-veg', 'Chinese Veg', 'Veg Hakka Noodles', NULL, 170, 'veg', './images/food/veg-hakka-noodles.jpg', true, true, '[]'::jsonb, NULL),
  ('ndl-2', 'chinese-veg', 'Chinese Veg', 'Paneer Noodles', NULL, 190, 'veg', './images/food/veg-chowmein.jpg', true, false, '[]'::jsonb, NULL),
  ('ndl-3', 'chinese-veg', 'Chinese Veg', 'Mushroom Noodles', NULL, 180, 'veg', './images/food/veg-hakka-noodles.jpg', true, false, '[]'::jsonb, NULL),
  ('ndl-4', 'chinese-veg', 'Chinese Veg', 'Mix Veg Noodles', NULL, 190, 'veg', './images/food/veg-chowmein.jpg', true, false, '[]'::jsonb, NULL),
  ('ndl-5', 'chinese-veg', 'Chinese Veg', 'Schezwan Noodles', NULL, 180, 'veg', './images/food/schezwan-noodles.jpg', true, false, '[]'::jsonb, NULL),
  ('ndl-6', 'chinese-veg', 'Chinese Veg', 'Veg Burnt Garlic Noodles', NULL, 180, 'veg', './images/food/chilli-garlic-noodles.jpg', true, false, '[]'::jsonb, NULL),
  ('ndl-7', 'chinese-veg', 'Chinese Veg', 'Paneer Schezwan Noodles', NULL, 200, 'veg', './images/food/schezwan-noodles.jpg', true, false, '[]'::jsonb, NULL),
  ('ndl-8', 'chinese-veg', 'Chinese Veg', 'Mushroom Schezwan Noodles', NULL, 190, 'veg', './images/food/schezwan-noodles.jpg', true, false, '[]'::jsonb, NULL),

  -- 4. Chinese Non-Veg (chinese-non-veg) (16 items)
  ('cnv-8', 'chinese-non-veg', 'Chinese Non-Veg', 'Chicken Schezwan Dry', NULL, 240, 'non-veg', './images/food/garlic-chicken.jpg', true, false, '[]'::jsonb, NULL),
  ('cnv-21', 'chinese-non-veg', 'Chinese Non-Veg', 'Shanghai Chicken (8 Pcs)', NULL, 250, 'non-veg', './images/food/chilli-chicken-dry.jpg', true, false, '[]'::jsonb, NULL),
  ('cnv-22', 'chinese-non-veg', 'Chinese Non-Veg', 'Chicken Chilli Bone (8 Pcs)', NULL, 210, 'non-veg', './images/food/chilli-chicken-dry.jpg', true, false, '[{"label":"Dry","price":210},{"label":"Gravy","price":230}]'::jsonb, NULL),
  ('cnv-23', 'chinese-non-veg', 'Chinese Non-Veg', 'Chicken Chilli Boneless (8 Pcs)', NULL, 230, 'non-veg', './images/food/chilli-chicken-gravy.jpg', true, true, '[{"label":"Dry","price":230},{"label":"Gravy","price":250}]'::jsonb, NULL),
  ('cnv-24', 'chinese-non-veg', 'Chinese Non-Veg', 'Chicken Manchurian Bone (8 Pcs)', NULL, 210, 'non-veg', './images/food/chicken-manchurian.jpg', true, false, '[{"label":"Dry","price":210},{"label":"Gravy","price":230}]'::jsonb, NULL),
  ('cnv-25', 'chinese-non-veg', 'Chinese Non-Veg', 'Chicken Manchurian Boneless (8 Pcs)', NULL, 230, 'non-veg', './images/food/chicken-manchurian.jpg', true, false, '[{"label":"Dry","price":230},{"label":"Gravy","price":250}]'::jsonb, NULL),
  ('cnv-26', 'chinese-non-veg', 'Chinese Non-Veg', 'Chicken Spring Roll', NULL, 200, 'non-veg', './images/food/chicken-spring-roll.jpg', true, false, '[]'::jsonb, NULL),
  ('ndl-9', 'chinese-non-veg', 'Chinese Non-Veg', 'Egg Noodles', NULL, 180, 'egg', './images/food/egg-hakka-noodles.jpg', true, false, '[]'::jsonb, NULL),
  ('ndl-10', 'chinese-non-veg', 'Chinese Non-Veg', 'Chicken Noodles', NULL, 210, 'non-veg', './images/food/chicken-hakka-noodles.jpg', true, true, '[]'::jsonb, NULL),
  ('ndl-11', 'chinese-non-veg', 'Chinese Non-Veg', 'Chicken Schezwan Noodles', NULL, 220, 'non-veg', './images/food/chicken-schezwan-noodles.jpg', true, false, '[]'::jsonb, NULL),
  ('ndl-12', 'chinese-non-veg', 'Chinese Non-Veg', 'Chicken Thai Noodles', NULL, 260, 'non-veg', './images/food/chicken-garlic-noodles.jpg', true, false, '[]'::jsonb, NULL),
  ('ndl-13', 'chinese-non-veg', 'Chinese Non-Veg', 'Western Chilli Noodles', NULL, 250, 'non-veg', './images/food/chicken-chowmein.jpg', true, false, '[]'::jsonb, NULL),
  ('ndl-14', 'chinese-non-veg', 'Chinese Non-Veg', 'Hong Kong Noodles', NULL, 180, 'veg', './images/food/veg-hong-kong-noodles.jpg', true, false, '[{"label":"Veg","price":180,"dietary":"veg"},{"label":"Non-Veg","price":220,"dietary":"non-veg"}]'::jsonb, NULL),
  ('ndl-15', 'chinese-non-veg', 'Chinese Non-Veg', 'Singapore Noodles', NULL, 180, 'veg', './images/food/singapore-noodles.jpg', true, false, '[{"label":"Veg","price":180,"dietary":"veg"},{"label":"Non-Veg","price":220,"dietary":"non-veg"}]'::jsonb, NULL),
  ('ndl-16', 'chinese-non-veg', 'Chinese Non-Veg', 'American Chopsuey', NULL, 250, 'veg', './images/food/veg-american-chopsuey.jpg', true, false, '[{"label":"Veg","price":250,"dietary":"veg"},{"label":"Non-Veg","price":250,"dietary":"non-veg"}]'::jsonb, NULL),
  ('ndl-17', 'chinese-non-veg', 'Chinese Non-Veg', 'Pan Fry Noodles', NULL, 270, 'non-veg', './images/food/chicken-chowmein.jpg', true, false, '[]'::jsonb, NULL),

  -- 5. Veg Main Course (veg-main-course) (58 items)
  ('vm-1', 'veg-main-course', 'Veg Main Course', 'Paneer Masala', NULL, 230, 'veg', './images/food/paneer-butter-masala.jpg', true, false, '[]'::jsonb, NULL),
  ('vm-2', 'veg-main-course', 'Veg Main Course', 'Mushroom Masala', NULL, 220, 'veg', './images/food/mushroom-masala.jpg', true, true, '[]'::jsonb, NULL),
  ('vm-3', 'veg-main-course', 'Veg Main Course', 'Paneer Butter Masala', NULL, 260, 'veg', './images/food/paneer-butter-masala.jpg', true, true, '[]'::jsonb, NULL),
  ('vm-4', 'veg-main-course', 'Veg Main Course', 'Mushroom Butter Masala', NULL, 250, 'veg', './images/food/mushroom-masala.jpg', true, false, '[]'::jsonb, NULL),
  ('vm-5', 'veg-main-course', 'Veg Main Course', 'Paneer Tikka Masala', NULL, 280, 'veg', './images/food/paneer-tikka-masala.jpg', true, true, '[]'::jsonb, NULL),
  ('vm-6', 'veg-main-course', 'Veg Main Course', 'Mushroom Tikka Masala', NULL, 270, 'veg', './images/food/kadai-mushroom.jpg', true, false, '[]'::jsonb, NULL),
  ('vm-7', 'veg-main-course', 'Veg Main Course', 'Paneer Do-Pyaza', NULL, 240, 'veg', './images/food/paneer-do-pyaza.jpg', true, false, '[]'::jsonb, NULL),
  ('vm-8', 'veg-main-course', 'Veg Main Course', 'Mushroom Do-Pyaza', NULL, 230, 'veg', './images/food/mushroom-do-pyaza.jpg', true, false, '[]'::jsonb, NULL),
  ('vm-9', 'veg-main-course', 'Veg Main Course', 'Paneer Kadahi', NULL, 250, 'veg', './images/food/kadai-paneer.jpg', true, true, '[]'::jsonb, NULL),
  ('vm-10', 'veg-main-course', 'Veg Main Course', 'Mushroom Kadahi', NULL, 240, 'veg', './images/food/kadai-mushroom.jpg', true, false, '[]'::jsonb, NULL),
  ('vm-11', 'veg-main-course', 'Veg Main Course', 'Paneer Handi', NULL, 250, 'veg', './images/food/kadai-paneer.jpg', true, false, '[]'::jsonb, NULL),
  ('vm-12', 'veg-main-course', 'Veg Main Course', 'Mushroom Handi', NULL, 240, 'veg', './images/food/kadai-mushroom.jpg', true, false, '[]'::jsonb, NULL),
  ('vm-13', 'veg-main-course', 'Veg Main Course', 'Paneer Kolhapuri', NULL, 250, 'veg', './images/food/paneer-lababdar.jpg', true, false, '[]'::jsonb, NULL),
  ('vm-14', 'veg-main-course', 'Veg Main Course', 'Mushroom Kolhapuri', NULL, 240, 'veg', './images/food/mushroom-masala.jpg', true, false, '[]'::jsonb, NULL),
  ('vm-15', 'veg-main-course', 'Veg Main Course', 'Paneer Lababdar', NULL, 250, 'veg', './images/food/paneer-lababdar.jpg', true, false, '[]'::jsonb, NULL),
  ('vm-16', 'veg-main-course', 'Veg Main Course', 'Mushroom Lababdar', NULL, 240, 'veg', './images/food/mushroom-masala.jpg', true, false, '[]'::jsonb, NULL),
  ('vm-17', 'veg-main-course', 'Veg Main Course', 'Paneer Shabnam', NULL, 290, 'veg', './images/food/shahi-paneer.jpg', true, false, '[]'::jsonb, NULL),
  ('vm-18', 'veg-main-course', 'Veg Main Course', 'Mushroom Shabnam', NULL, 280, 'veg', './images/food/mushroom-masala.jpg', true, false, '[]'::jsonb, NULL),
  ('vm-19', 'veg-main-course', 'Veg Main Course', 'Palak Paneer', NULL, 240, 'veg', './images/food/palak-paneer.jpg', true, true, '[]'::jsonb, NULL),
  ('vm-20', 'veg-main-course', 'Veg Main Course', 'Palak Mushroom', NULL, 230, 'veg', './images/food/palak-paneer.jpg', true, false, '[]'::jsonb, NULL),
  ('vm-21', 'veg-main-course', 'Veg Main Course', 'Paneer Hyderabadi', NULL, 250, 'veg', './images/food/palak-paneer.jpg', true, false, '[]'::jsonb, NULL),
  ('vm-22', 'veg-main-course', 'Veg Main Course', 'Mushroom Hyderabadi', NULL, 240, 'veg', './images/food/kadai-mushroom.jpg', true, false, '[]'::jsonb, NULL),
  ('vm-23', 'veg-main-course', 'Veg Main Course', 'Shahi Paneer', NULL, 310, 'veg', './images/food/shahi-paneer.jpg', true, false, '[]'::jsonb, NULL),
  ('vm-24', 'veg-main-course', 'Veg Main Course', 'Shahi Mushroom', NULL, 300, 'veg', './images/food/mushroom-masala.jpg', true, false, '[]'::jsonb, NULL),
  ('vm-25', 'veg-main-course', 'Veg Main Course', 'Malai Kofta', NULL, 300, 'veg', './images/food/malai-kofta.jpg', true, true, '[]'::jsonb, NULL),
  ('vm-26', 'veg-main-course', 'Veg Main Course', 'Paneer Chulbul', NULL, 290, 'veg', './images/food/paneer-lababdar.jpg', true, false, '[]'::jsonb, NULL),
  ('vm-27', 'veg-main-course', 'Veg Main Course', 'Mushroom Chulbul', NULL, 280, 'veg', './images/food/mushroom-masala.jpg', true, false, '[]'::jsonb, NULL),
  ('vm-28', 'veg-main-course', 'Veg Main Course', 'Paneer Tip Tip Masala', NULL, 290, 'veg', './images/food/paneer-tikka-masala.jpg', true, false, '[]'::jsonb, NULL),
  ('vm-29', 'veg-main-course', 'Veg Main Course', 'Mushroom Tip Tip Masala', NULL, 280, 'veg', './images/food/kadai-mushroom.jpg', true, false, '[]'::jsonb, NULL),
  ('vm-30', 'veg-main-course', 'Veg Main Course', 'Paneer Tadkila', NULL, 290, 'veg', './images/food/kadai-paneer.jpg', true, false, '[]'::jsonb, NULL),
  ('vm-31', 'veg-main-course', 'Veg Main Course', 'Mushroom Tadkila', NULL, 280, 'veg', './images/food/kadai-mushroom.jpg', true, false, '[]'::jsonb, NULL),
  ('vm-32', 'veg-main-course', 'Veg Main Course', 'Paneer Chatpata', NULL, 290, 'veg', './images/food/paneer-do-pyaza.jpg', true, false, '[]'::jsonb, NULL),
  ('vm-33', 'veg-main-course', 'Veg Main Course', 'Mushroom Chatpata', NULL, 280, 'veg', './images/food/mushroom-do-pyaza.jpg', true, false, '[]'::jsonb, NULL),
  ('vm-34', 'veg-main-course', 'Veg Main Course', 'Kaju Paneer Masala', NULL, 280, 'veg', './images/food/shahi-paneer.jpg', true, false, '[]'::jsonb, NULL),
  ('vm-35', 'veg-main-course', 'Veg Main Course', 'Kaju Mushroom Masala', NULL, 270, 'veg', './images/food/mushroom-masala.jpg', true, false, '[]'::jsonb, NULL),
  ('vm-36', 'veg-main-course', 'Veg Main Course', 'Paneer Mayuri', NULL, 290, 'veg', './images/food/paneer-lababdar.jpg', true, false, '[]'::jsonb, NULL),
  ('vm-37', 'veg-main-course', 'Veg Main Course', 'Mushroom Mayuri', NULL, 280, 'veg', './images/food/mushroom-masala.jpg', true, false, '[]'::jsonb, NULL),
  ('vm-38', 'veg-main-course', 'Veg Main Course', 'Paneer Ghee Roast Masala', NULL, 290, 'veg', './images/food/paneer-butter-masala.jpg', true, false, '[]'::jsonb, NULL),
  ('vm-39', 'veg-main-course', 'Veg Main Course', 'Mushroom Ghee Roast Masala', NULL, 280, 'veg', './images/food/kadai-mushroom.jpg', true, false, '[]'::jsonb, NULL),
  ('vm-40', 'veg-main-course', 'Veg Main Course', 'Paneer Angara Masala', NULL, 280, 'veg', './images/food/paneer-tikka-masala.jpg', true, false, '[]'::jsonb, NULL),
  ('vm-41', 'veg-main-course', 'Veg Main Course', 'Mushroom Angara Masala', NULL, 270, 'veg', './images/food/kadai-mushroom.jpg', true, false, '[]'::jsonb, NULL),
  ('vm-42', 'veg-main-course', 'Veg Main Course', 'Paneer Lahori Masala', NULL, 290, 'veg', './images/food/paneer-lababdar.jpg', true, false, '[]'::jsonb, NULL),
  ('vm-43', 'veg-main-course', 'Veg Main Course', 'Mushroom Lahori Masala', NULL, 280, 'veg', './images/food/mushroom-masala.jpg', true, false, '[]'::jsonb, NULL),
  ('vm-44', 'veg-main-course', 'Veg Main Course', 'Paneer Tawa Toofani Masala', NULL, 290, 'veg', './images/food/kadai-paneer.jpg', true, false, '[]'::jsonb, NULL),
  ('vm-45', 'veg-main-course', 'Veg Main Course', 'Mushroom Tawa Toofani Masala', NULL, 280, 'veg', './images/food/kadai-mushroom.jpg', true, false, '[]'::jsonb, NULL),
  ('vm-46', 'veg-main-course', 'Veg Main Course', 'Paneer Senweez Masala', NULL, 310, 'veg', './images/food/shahi-paneer.jpg', true, false, '[]'::jsonb, NULL),
  ('vm-47', 'veg-main-course', 'Veg Main Course', 'Mushroom Senweez Masala', NULL, 300, 'veg', './images/food/mushroom-masala.jpg', true, false, '[]'::jsonb, NULL),
  ('vm-48', 'veg-main-course', 'Veg Main Course', 'Paneer Lara', NULL, 290, 'veg', './images/food/paneer-butter-masala.jpg', true, false, '[]'::jsonb, NULL),
  ('vm-49', 'veg-main-course', 'Veg Main Course', 'Mushroom Lara', NULL, 280, 'veg', './images/food/mushroom-masala.jpg', true, false, '[]'::jsonb, NULL),
  ('dal-1', 'veg-main-course', 'Veg Main Course', 'Dal Fry Yellow', NULL, 150, 'veg', './images/food/dal-fry.jpg', true, false, '[]'::jsonb, NULL),
  ('dal-2', 'veg-main-course', 'Veg Main Course', 'Dal Tadka Yellow', NULL, 160, 'veg', './images/food/dal-tadka.jpg', true, true, '[]'::jsonb, NULL),
  ('dal-3', 'veg-main-course', 'Veg Main Course', 'Dal Makhani', NULL, 210, 'veg', './images/food/dal-makhani.jpg', true, true, '[]'::jsonb, NULL),
  ('dal-4', 'veg-main-course', 'Veg Main Course', 'Dal Tadka Black', NULL, 190, 'veg', './images/food/dal-makhani.jpg', true, false, '[]'::jsonb, NULL),
  ('dal-5', 'veg-main-course', 'Veg Main Course', 'Dal Egg Tadka', NULL, 220, 'egg', './images/food/dal-tadka.jpg', true, false, '[]'::jsonb, NULL),
  ('dal-6', 'veg-main-course', 'Veg Main Course', 'Dal Tadka Double Fry', NULL, 210, 'veg', './images/food/dal-tadka.jpg', true, false, '[]'::jsonb, NULL),
  ('dal-7', 'veg-main-course', 'Veg Main Course', 'Dal Kolhapuri', NULL, 170, 'veg', './images/food/dal-fry.jpg', true, false, '[]'::jsonb, NULL),
  ('dal-8', 'veg-main-course', 'Veg Main Course', 'Dal Mughlai', NULL, 180, 'veg', './images/food/dal-makhani.jpg', true, false, '[]'::jsonb, NULL),
  ('dal-9', 'veg-main-course', 'Veg Main Course', 'Dal Palak', NULL, 170, 'veg', './images/food/dal-fry.jpg', true, false, '[]'::jsonb, NULL),

  -- 6. Non-Veg Main Course (non-veg-main-course) (33 items)
  ('nvm-1', 'non-veg-main-course', 'Non-Veg Main Course', 'Chicken Masala', NULL, 150, 'non-veg', './images/food/chicken-masala.jpg', true, true, '[{"label":"Half (2 Pcs)","price":150},{"label":"Full (4 Pcs)","price":280}]'::jsonb, NULL),
  ('nvm-2', 'non-veg-main-course', 'Non-Veg Main Course', 'Chicken Butter Masala', NULL, 300, 'non-veg', './images/food/butter-chicken.jpg', true, true, '[{"label":"Half (4 Pcs)","price":300},{"label":"Full (8 Pcs)","price":570}]'::jsonb, NULL),
  ('nvm-3', 'non-veg-main-course', 'Non-Veg Main Course', 'Chicken Handi', NULL, 650, 'non-veg', './images/food/chicken-handi-full.jpg', true, false, '[]'::jsonb, NULL),
  ('nvm-4', 'non-veg-main-course', 'Non-Veg Main Course', 'Chicken Do-Pyaza (4 Pcs)', NULL, 280, 'non-veg', './images/food/chicken-do-pyaza.jpg', true, false, '[]'::jsonb, NULL),
  ('nvm-5', 'non-veg-main-course', 'Non-Veg Main Course', 'Chicken Kadahi', NULL, 300, 'non-veg', './images/food/kadai-chicken.jpg', true, true, '[{"label":"Half (4 Pcs)","price":300},{"label":"Full (8 Pcs)","price":570}]'::jsonb, NULL),
  ('nvm-6', 'non-veg-main-course', 'Non-Veg Main Course', 'Chicken Bhuna (4 Pcs)', NULL, 350, 'non-veg', './images/food/chicken-bharta.jpg', true, false, '[]'::jsonb, NULL),
  ('nvm-7', 'non-veg-main-course', 'Non-Veg Main Course', 'Chicken Curry (2 Pcs)', NULL, 280, 'non-veg', './images/food/chicken-curry.jpg', true, false, '[]'::jsonb, NULL),
  ('nvm-8', 'non-veg-main-course', 'Non-Veg Main Course', 'Chicken Kolhapuri (4 Pcs)', NULL, 290, 'non-veg', './images/food/chicken-masala.jpg', true, false, '[]'::jsonb, NULL),
  ('nvm-9', 'non-veg-main-course', 'Non-Veg Main Course', 'Chicken Kosha (4 Pcs)', NULL, 290, 'non-veg', './images/food/chicken-masala.jpg', true, false, '[]'::jsonb, NULL),
  ('nvm-10', 'non-veg-main-course', 'Non-Veg Main Course', 'Chicken Lababdar (4 Pcs)', NULL, 320, 'non-veg', './images/food/chicken-lababdar.jpg', true, false, '[]'::jsonb, NULL),
  ('nvm-11', 'non-veg-main-course', 'Non-Veg Main Course', 'Chicken Patiala (4 Pcs)', NULL, 340, 'non-veg', './images/food/chicken-lababdar.jpg', true, false, '[]'::jsonb, NULL),
  ('nvm-12', 'non-veg-main-course', 'Non-Veg Main Course', 'Chicken Rogan Josh (4 Pcs)', NULL, 290, 'non-veg', './images/food/chicken-curry.jpg', true, false, '[]'::jsonb, NULL),
  ('nvm-13', 'non-veg-main-course', 'Non-Veg Main Course', 'Chicken Shabnam (6 Pcs)', NULL, 430, 'non-veg', './images/food/chicken-lababdar.jpg', true, false, '[]'::jsonb, NULL),
  ('nvm-14', 'non-veg-main-course', 'Non-Veg Main Course', 'Chicken Tikka Masala (4 Pcs)', NULL, 310, 'non-veg', './images/food/chicken-tikka-masala.jpg', true, true, '[]'::jsonb, NULL),
  ('nvm-15', 'non-veg-main-course', 'Non-Veg Main Course', 'Chicken Tawa Toofani Masala', NULL, 330, 'non-veg', './images/food/kadai-chicken.jpg', true, false, '[]'::jsonb, NULL),
  ('nvm-16', 'non-veg-main-course', 'Non-Veg Main Course', 'Chicken Raita (4 Pcs)', NULL, 350, 'non-veg', './images/food/chicken-bharta.jpg', true, false, '[]'::jsonb, NULL),
  ('nvm-17', 'non-veg-main-course', 'Non-Veg Main Course', 'Chicken Tip Tip (4 Pcs)', NULL, 330, 'non-veg', './images/food/chicken-masala.jpg', true, false, '[]'::jsonb, NULL),
  ('nvm-18', 'non-veg-main-course', 'Non-Veg Main Course', 'Chicken Tadkila (4 Pcs)', NULL, 330, 'non-veg', './images/food/kadai-chicken.jpg', true, false, '[]'::jsonb, NULL),
  ('nvm-19', 'non-veg-main-course', 'Non-Veg Main Course', 'Chicken Chatpata (4 Pcs)', NULL, 330, 'non-veg', './images/food/chicken-do-pyaza.jpg', true, false, '[]'::jsonb, NULL),
  ('nvm-20', 'non-veg-main-course', 'Non-Veg Main Course', 'Chicken Hyderabadi Masala (4 Pcs)', NULL, 290, 'non-veg', './images/food/chicken-masala.jpg', true, false, '[]'::jsonb, NULL),
  ('nvm-21', 'non-veg-main-course', 'Non-Veg Main Course', 'Chicken Tuk Tuk Masala', NULL, 360, 'non-veg', './images/food/kadai-chicken.jpg', true, false, '[{"label":"Half (4 Pcs)","price":360},{"label":"Full (8 Pcs)","price":640}]'::jsonb, NULL),
  ('nvm-22', 'non-veg-main-course', 'Non-Veg Main Course', 'Chicken Andhari Masala', NULL, 300, 'non-veg', './images/food/chicken-masala.jpg', true, false, '[]'::jsonb, NULL),
  ('nvm-23', 'non-veg-main-course', 'Non-Veg Main Course', 'Chicken Lahori (4 Pcs)', NULL, 330, 'non-veg', './images/food/chicken-lababdar.jpg', true, false, '[]'::jsonb, NULL),
  ('nvm-24', 'non-veg-main-course', 'Non-Veg Main Course', 'Chicken Mayuri (4 Pcs)', NULL, 330, 'non-veg', './images/food/butter-chicken.jpg', true, false, '[]'::jsonb, NULL),
  ('nvm-25', 'non-veg-main-course', 'Non-Veg Main Course', 'Chicken Deewani Handi (8 Pcs)', NULL, 550, 'non-veg', './images/food/chicken-handi-full.jpg', true, false, '[]'::jsonb, NULL),
  ('nvm-26', 'non-veg-main-course', 'Non-Veg Main Course', 'Chicken Dehati', NULL, 350, 'non-veg', './images/food/chicken-curry.jpg', true, true, '[{"label":"Half (8 Pcs)","price":350},{"label":"Full (16 Pcs)","price":650}]'::jsonb, NULL),
  ('nvm-27', 'non-veg-main-course', 'Non-Veg Main Course', 'Murg Musallam', NULL, 400, 'non-veg', './images/food/chicken-handi-full.jpg', true, false, '[{"label":"Half (4 Pcs)","price":400},{"label":"Full (8 Pcs)","price":700}]'::jsonb, NULL),
  ('nvm-28', 'non-veg-main-course', 'Non-Veg Main Course', 'Mutton Masala (4 Pcs)', NULL, 390, 'non-veg', './images/food/mutton-masala.jpg', true, true, '[]'::jsonb, NULL),
  ('nvm-29', 'non-veg-main-course', 'Non-Veg Main Course', 'Egg Masala', NULL, 170, 'egg', './images/food/egg-masala.jpg', true, false, '[]'::jsonb, NULL),
  ('nvm-30', 'non-veg-main-course', 'Non-Veg Main Course', 'Egg Curry', NULL, 160, 'egg', './images/food/egg-curry.jpg', true, false, '[]'::jsonb, NULL),
  ('nvm-31', 'non-veg-main-course', 'Non-Veg Main Course', 'Egg Bhurji', NULL, 80, 'egg', './images/food/egg-bhurji.jpg', true, false, '[]'::jsonb, NULL),
  ('nvm-32', 'non-veg-main-course', 'Non-Veg Main Course', 'Mutton Handi', NULL, 400, 'non-veg', './images/food/mutton-handi.jpg', true, true, '[{"label":"Half (4 Pcs)","price":400},{"label":"Full (8 Pcs)","price":800}]'::jsonb, NULL),
  ('nvm-33', 'non-veg-main-course', 'Non-Veg Main Course', 'Mutton Rogan Josh', NULL, 390, 'non-veg', './images/food/mutton-rogan-josh.jpg', true, false, '[]'::jsonb, NULL),

  -- 7. Rice & Biryani (rice-biryani) (36 items)
  ('rc-1', 'rice-biryani', 'Rice & Biryani', 'Steam Rice', NULL, 100, 'veg', './images/food/plain-steamed-rice.jpg', true, false, '[]'::jsonb, NULL),
  ('rc-2', 'rice-biryani', 'Rice & Biryani', 'Jeera Rice', NULL, 130, 'veg', './images/food/jeera-rice.jpg', true, true, '[]'::jsonb, NULL),
  ('rc-3', 'rice-biryani', 'Rice & Biryani', 'Ghee Rice', NULL, 150, 'veg', './images/food/ghee-rice.jpg', true, false, '[]'::jsonb, NULL),
  ('rc-4', 'rice-biryani', 'Rice & Biryani', 'Veg Fried Rice', NULL, 170, 'veg', './images/food/veg-fried-rice.jpg', true, true, '[]'::jsonb, NULL),
  ('rc-5', 'rice-biryani', 'Rice & Biryani', 'Mix Veg Fried Rice', NULL, 180, 'veg', './images/food/veg-fried-rice.jpg', true, false, '[]'::jsonb, NULL),
  ('rc-6', 'rice-biryani', 'Rice & Biryani', 'Paneer Fried Rice', NULL, 190, 'veg', './images/food/veg-fried-rice.jpg', true, false, '[]'::jsonb, NULL),
  ('rc-7', 'rice-biryani', 'Rice & Biryani', 'Mushroom Fried Rice', NULL, 180, 'veg', './images/food/garlic-fried-rice.jpg', true, false, '[]'::jsonb, NULL),
  ('rc-8', 'rice-biryani', 'Rice & Biryani', 'Veg Hong Kong Fried Rice', NULL, 190, 'veg', './images/food/veg-fried-rice.jpg', true, false, '[]'::jsonb, NULL),
  ('rc-9', 'rice-biryani', 'Rice & Biryani', 'Veg Singapuri Fried Rice', NULL, 190, 'veg', './images/food/schezwan-fried-rice.jpg', true, false, '[]'::jsonb, NULL),
  ('rc-10', 'rice-biryani', 'Rice & Biryani', 'Veg Burnt Garlic Rice', NULL, 180, 'veg', './images/food/burnt-garlic-rice.jpg', true, false, '[]'::jsonb, NULL),
  ('rc-11', 'rice-biryani', 'Rice & Biryani', 'Veg Triple Rice', NULL, 210, 'veg', './images/food/veg-triple-schezwan-rice.jpg', true, false, '[]'::jsonb, NULL),
  ('rc-12', 'rice-biryani', 'Rice & Biryani', 'Veg Schezwan Fried Rice', NULL, 180, 'veg', './images/food/schezwan-fried-rice.jpg', true, false, '[]'::jsonb, NULL),
  ('rc-13', 'rice-biryani', 'Rice & Biryani', 'Veg Pulao', NULL, 160, 'veg', './images/food/veg-pulao.jpg', true, false, '[]'::jsonb, NULL),
  ('rc-14', 'rice-biryani', 'Rice & Biryani', 'Matar Paneer Pulao', NULL, 160, 'veg', './images/food/peas-pulao.jpg', true, false, '[]'::jsonb, NULL),
  ('rc-15', 'rice-biryani', 'Rice & Biryani', 'Matar Mushroom Pulao', NULL, 150, 'veg', './images/food/peas-pulao.jpg', true, false, '[]'::jsonb, NULL),
  ('rc-16', 'rice-biryani', 'Rice & Biryani', 'Kashmiri Pulao', NULL, 200, 'veg', './images/food/kashmiri-pulao.jpg', true, false, '[]'::jsonb, NULL),
  ('rc-17', 'rice-biryani', 'Rice & Biryani', 'Egg Fried Rice', NULL, 180, 'egg', './images/food/egg-fried-rice.jpg', true, false, '[]'::jsonb, NULL),
  ('rc-18', 'rice-biryani', 'Rice & Biryani', 'Chicken Fried Rice', NULL, 200, 'non-veg', './images/food/chicken-fried-rice.jpg', true, true, '[]'::jsonb, NULL),
  ('rc-19', 'rice-biryani', 'Rice & Biryani', 'Chicken Schezwan Fried Rice', NULL, 210, 'non-veg', './images/food/chicken-schezwan-rice.jpg', true, false, '[]'::jsonb, NULL),
  ('rc-20', 'rice-biryani', 'Rice & Biryani', 'Chicken Triple Rice', NULL, 280, 'non-veg', './images/food/chicken-triple-rice.jpg', true, false, '[]'::jsonb, NULL),
  ('rc-21', 'rice-biryani', 'Rice & Biryani', 'Chicken Combination Rice', NULL, 200, 'non-veg', './images/food/chicken-fried-rice.jpg', true, false, '[]'::jsonb, NULL),
  ('rc-22', 'rice-biryani', 'Rice & Biryani', 'Chicken Manchurian Fried Rice', NULL, 270, 'non-veg', './images/food/chicken-triple-rice.jpg', true, false, '[]'::jsonb, NULL),
  ('rc-23', 'rice-biryani', 'Rice & Biryani', 'Chicken Burnt Garlic Rice', NULL, 210, 'non-veg', './images/food/chicken-fried-rice.jpg', true, false, '[]'::jsonb, NULL),
  ('bir-1', 'rice-biryani', 'Rice & Biryani', 'Veg Biryani', NULL, 210, 'veg', './images/food/veg-biryani.jpg', true, false, '[]'::jsonb, NULL),
  ('bir-2', 'rice-biryani', 'Rice & Biryani', 'Paneer Biryani', NULL, 230, 'veg', './images/food/paneer-biryani.jpg', true, false, '[]'::jsonb, NULL),
  ('bir-3', 'rice-biryani', 'Rice & Biryani', 'Mushroom Biryani', NULL, 220, 'veg', './images/food/mushroom-biryani.jpg', true, false, '[]'::jsonb, NULL),
  ('bir-4', 'rice-biryani', 'Rice & Biryani', 'Paneer Tikka Biryani', NULL, 240, 'veg', './images/food/paneer-biryani.jpg', true, false, '[]'::jsonb, NULL),
  ('bir-5', 'rice-biryani', 'Rice & Biryani', 'Mushroom Tikka Biryani', NULL, 230, 'veg', './images/food/mushroom-biryani.jpg', true, false, '[]'::jsonb, NULL),
  ('bir-6', 'rice-biryani', 'Rice & Biryani', 'Veg Hyderabadi Biryani', NULL, 230, 'veg', './images/food/hyderabadi-veg-biryani.jpg', true, false, '[]'::jsonb, NULL),
  ('bir-7', 'rice-biryani', 'Rice & Biryani', 'Egg Biryani', NULL, 230, 'egg', './images/food/egg-biryani.jpg', true, false, '[]'::jsonb, NULL),
  ('bir-8', 'rice-biryani', 'Rice & Biryani', 'Chicken Biryani', NULL, 250, 'non-veg', './images/food/chicken-biryani.jpg', true, true, '[]'::jsonb, NULL),
  ('bir-9', 'rice-biryani', 'Rice & Biryani', 'Chicken Kolkata Biryani', NULL, 240, 'non-veg', './images/food/chicken-kolkata-biryani.jpg', true, false, '[]'::jsonb, NULL),
  ('bir-10', 'rice-biryani', 'Rice & Biryani', 'Chicken Hyderabadi Biryani', NULL, 260, 'non-veg', './images/food/chicken-hyderabadi-biryani.jpg', true, true, '[]'::jsonb, NULL),
  ('bir-11', 'rice-biryani', 'Rice & Biryani', 'Chicken Dum Biryani', NULL, 280, 'non-veg', './images/food/chicken-dum-biryani.jpg', true, true, '[]'::jsonb, NULL),
  ('bir-12', 'rice-biryani', 'Rice & Biryani', 'Chicken Tangdi Biryani', NULL, 280, 'non-veg', './images/food/chicken-dum-biryani.jpg', true, false, '[]'::jsonb, NULL),
  ('bir-13', 'rice-biryani', 'Rice & Biryani', 'Mutton Biryani', NULL, 350, 'non-veg', './images/food/mutton-biryani.jpg', true, true, '[]'::jsonb, NULL),

  -- 8. Tandoori Roti & Breads (breads) (17 items)
  ('brd-1', 'breads', 'Tandoori Roti & Breads', 'Tandoori Roti', NULL, 15, 'veg', './images/food/tandoori-roti.jpg', true, true, '[{"label":"Plain","price":15},{"label":"Butter","price":20}]'::jsonb, NULL),
  ('brd-2', 'breads', 'Tandoori Roti & Breads', 'Naan', NULL, 35, 'veg', './images/food/butter-naan.jpg', true, true, '[{"label":"Plain","price":35},{"label":"Butter","price":45}]'::jsonb, NULL),
  ('brd-3', 'breads', 'Tandoori Roti & Breads', 'Lachha Paratha', NULL, 45, 'veg', './images/food/lachha-paratha.jpg', true, false, '[]'::jsonb, NULL),
  ('brd-4', 'breads', 'Tandoori Roti & Breads', 'Plain Kulcha', NULL, 30, 'veg', './images/food/kulcha.jpg', true, false, '[]'::jsonb, NULL),
  ('brd-5', 'breads', 'Tandoori Roti & Breads', 'Masala Kulcha', NULL, 50, 'veg', './images/food/onion-kulcha.jpg', true, false, '[]'::jsonb, NULL),
  ('brd-6', 'breads', 'Tandoori Roti & Breads', 'Onion Paratha', NULL, 60, 'veg', './images/food/onion-kulcha.jpg', true, false, '[]'::jsonb, NULL),
  ('brd-7', 'breads', 'Tandoori Roti & Breads', 'Gobi Paratha', NULL, 60, 'veg', './images/food/gobi-paratha.jpg', true, false, '[]'::jsonb, NULL),
  ('brd-8', 'breads', 'Tandoori Roti & Breads', 'Aloo Paratha', NULL, 60, 'veg', './images/food/aloo-paratha.jpg', true, false, '[]'::jsonb, NULL),
  ('brd-9', 'breads', 'Tandoori Roti & Breads', 'Paneer Paratha', NULL, 80, 'veg', './images/food/paneer-paratha.jpg', true, false, '[]'::jsonb, NULL),
  ('brd-10', 'breads', 'Tandoori Roti & Breads', 'Garlic Naan', NULL, 65, 'veg', './images/food/garlic-naan.jpg', true, true, '[]'::jsonb, NULL),
  ('brd-11', 'breads', 'Tandoori Roti & Breads', 'Cheese Garlic Naan', NULL, 105, 'veg', './images/food/cheese-garlic-naan.jpg', true, false, '[]'::jsonb, NULL),
  ('brd-12', 'breads', 'Tandoori Roti & Breads', 'Sattu Paratha', NULL, 60, 'veg', './images/food/plain-paratha.jpg', true, false, '[]'::jsonb, NULL),
  ('brd-13', 'breads', 'Tandoori Roti & Breads', 'Paneer Stuffed Naan', NULL, 120, 'veg', './images/food/paneer-paratha.jpg', true, false, '[]'::jsonb, NULL),
  ('brd-14', 'breads', 'Tandoori Roti & Breads', 'Chicken Keema Naan', NULL, 160, 'non-veg', './images/food/cheese-naan.jpg', true, false, '[]'::jsonb, NULL),
  ('brd-15', 'breads', 'Tandoori Roti & Breads', 'Missi Roti', NULL, 40, 'veg', './images/food/missi-roti.jpg', true, false, '[]'::jsonb, NULL),
  ('brd-16', 'breads', 'Tandoori Roti & Breads', 'Cheese Naan', NULL, 90, 'veg', './images/food/cheese-naan.jpg', true, false, '[]'::jsonb, NULL),
  ('brd-17', 'breads', 'Tandoori Roti & Breads', 'Kashmiri Naan', NULL, 160, 'veg', './images/food/peshawari-naan.jpg', true, false, '[]'::jsonb, NULL),

  -- 9. Hot Soups (soups) (13 items)
  ('sp-1', 'soups', 'Hot Soups', 'Veg Soup', NULL, 100, 'veg', './images/food/clear-veg-soup.jpg', true, false, '[]'::jsonb, NULL),
  ('sp-2', 'soups', 'Hot Soups', 'Hot Garlic Soup', NULL, 120, 'veg', './images/food/hot-sour-veg-soup.jpg', true, false, '[]'::jsonb, NULL),
  ('sp-3', 'soups', 'Hot Soups', 'Tomato Soup', NULL, 100, 'veg', './images/food/tomato-soup.jpg', true, true, '[]'::jsonb, NULL),
  ('sp-4', 'soups', 'Hot Soups', 'Veg Hot & Sour Soup', NULL, 120, 'veg', './images/food/hot-sour-veg-soup.jpg', true, false, '[]'::jsonb, NULL),
  ('sp-5', 'soups', 'Hot Soups', 'Veg Manchow Soup', NULL, 130, 'veg', './images/food/veg-manchow-soup.jpg', true, true, '[]'::jsonb, NULL),
  ('sp-6', 'soups', 'Hot Soups', 'Mushroom Soup', NULL, 110, 'veg', './images/food/cream-of-mushroom-soup.jpg', true, false, '[]'::jsonb, NULL),
  ('sp-7', 'soups', 'Hot Soups', 'Lemon Coriander Soup', NULL, 110, 'veg', './images/food/lemon-coriander-soup.jpg', true, false, '[]'::jsonb, NULL),
  ('sp-8', 'soups', 'Hot Soups', 'Chicken Soup', NULL, 140, 'non-veg', './images/food/chicken-clear-soup.jpg', true, false, '[]'::jsonb, NULL),
  ('sp-9', 'soups', 'Hot Soups', 'Chicken Manchow Soup', NULL, 150, 'non-veg', './images/food/chicken-manchow-soup.jpg', true, true, '[]'::jsonb, NULL),
  ('sp-10', 'soups', 'Hot Soups', 'Chicken Hot & Sour Soup', NULL, 140, 'non-veg', './images/food/chicken-hot-sour-soup.jpg', true, false, '[]'::jsonb, NULL),
  ('sp-11', 'soups', 'Hot Soups', 'Chicken Lung Fung Soup', NULL, 160, 'non-veg', './images/food/chicken-sweet-corn-soup.jpg', true, false, '[]'::jsonb, NULL),
  ('sp-12', 'soups', 'Hot Soups', 'Chicken Thai Soup', NULL, 160, 'non-veg', './images/food/lemon-coriander-chicken-soup.jpg', true, false, '[]'::jsonb, NULL),
  ('sp-13', 'soups', 'Hot Soups', 'Thai Tom Yum Soup', NULL, 160, 'non-veg', './images/food/seafood-soup.jpg', true, false, '[]'::jsonb, NULL),

  -- 10. Tea, Coffee & Beverages (beverages) (13 items)
  ('tc-1', 'beverages', 'Tea, Coffee & Beverages', 'Milk Tea', NULL, 20, 'veg', './images/food/hot-tea.jpg', true, false, '[]'::jsonb, NULL),
  ('tc-2', 'beverages', 'Tea, Coffee & Beverages', 'Masala Tea', NULL, 30, 'veg', './images/food/masala-tea.jpg', true, true, '[]'::jsonb, NULL),
  ('tc-3', 'beverages', 'Tea, Coffee & Beverages', 'Lemon Tea', NULL, 20, 'veg', './images/food/green-tea.jpg', true, false, '[]'::jsonb, NULL),
  ('tc-4', 'beverages', 'Tea, Coffee & Beverages', 'Hot Coffee', NULL, 40, 'veg', './images/food/cappuccino.jpg', true, true, '[]'::jsonb, NULL),
  ('tc-5', 'beverages', 'Tea, Coffee & Beverages', 'Black Coffee', NULL, 30, 'veg', './images/food/black-coffee.jpg', true, false, '[]'::jsonb, NULL),
  ('bev-1', 'beverages', 'Tea, Coffee & Beverages', 'Sweet Lime Juice', NULL, 100, 'veg', './images/food/sweet-lime-juice.jpg', true, false, '[]'::jsonb, NULL),
  ('bev-2', 'beverages', 'Tea, Coffee & Beverages', 'Watermelon Juice', NULL, 80, 'veg', './images/food/watermelon-juice.jpg', true, false, '[]'::jsonb, NULL),
  ('bev-3', 'beverages', 'Tea, Coffee & Beverages', 'Pineapple Juice', NULL, 100, 'veg', './images/food/pineapple-juice.jpg', true, false, '[]'::jsonb, NULL),
  ('bev-4', 'beverages', 'Tea, Coffee & Beverages', 'Apple Juice', NULL, 120, 'veg', './images/food/apple-juice.jpg', true, false, '[]'::jsonb, NULL),
  ('bev-5', 'beverages', 'Tea, Coffee & Beverages', 'Mix Fruit Juice', NULL, 120, 'veg', './images/food/mixed-fruit-juice.jpg', true, true, '[]'::jsonb, NULL),
  ('bev-6', 'beverages', 'Tea, Coffee & Beverages', 'Mineral Water', NULL, 40, 'veg', './images/food/mineral-water.jpg', true, false, '[{"label":"1 Ltr","price":40},{"label":"500 ml","price":20}]'::jsonb, NULL),
  ('bev-7', 'beverages', 'Tea, Coffee & Beverages', 'Soda', NULL, 30, 'veg', './images/food/soda.jpg', true, false, '[]'::jsonb, NULL),
  ('bev-8', 'beverages', 'Tea, Coffee & Beverages', 'Soft Drink', NULL, 60, 'veg', './images/food/soft-drink.jpg', true, false, '[{"label":"Large Bottle","price":60},{"label":"250ml Bottle","price":40}]'::jsonb, NULL),

  -- 11. Signature Mocktails & Shakes (mocktails) (42 items)
  ('snk-1', 'mocktails', 'Signature Mocktails & Shakes', 'Veg Sandwich', NULL, 100, 'veg', './images/food/veg-sandwich.jpg', true, false, '[]'::jsonb, NULL),
  ('snk-2', 'mocktails', 'Signature Mocktails & Shakes', 'Veg Cheese Grilled Sandwich', NULL, 140, 'veg', './images/food/veg-cheese-grilled-sandwich.jpg', true, true, '[]'::jsonb, NULL),
  ('snk-3', 'mocktails', 'Signature Mocktails & Shakes', 'Cheese Chilli Toast', NULL, 130, 'veg', './images/food/cheese-chilli-toast.jpg', true, false, '[]'::jsonb, NULL),
  ('snk-4', 'mocktails', 'Signature Mocktails & Shakes', 'Cheese Corn Sandwich', NULL, 150, 'veg', './images/food/veg-cheese-grilled-sandwich.jpg', true, false, '[]'::jsonb, NULL),
  ('snk-5', 'mocktails', 'Signature Mocktails & Shakes', 'Paneer Tikka Pizza', NULL, 250, 'veg', './images/food/paneer-tikka-pizza.jpg', true, true, '[]'::jsonb, NULL),
  ('snk-6', 'mocktails', 'Signature Mocktails & Shakes', 'Normal Pizza', NULL, 200, 'veg', './images/food/normal-pizza.jpg', true, false, '[]'::jsonb, NULL),
  ('snk-7', 'mocktails', 'Signature Mocktails & Shakes', 'Baby Corn Pizza', NULL, 240, 'veg', './images/food/paneer-tikka-pizza.jpg', true, false, '[]'::jsonb, NULL),
  ('snk-8', 'mocktails', 'Signature Mocktails & Shakes', 'Falooda', NULL, 100, 'veg', './images/food/falooda.jpg', true, false, '[]'::jsonb, NULL),
  ('snk-9', 'mocktails', 'Signature Mocktails & Shakes', 'Dry Fruits Falooda', NULL, 180, 'veg', './images/food/falooda.jpg', true, false, '[]'::jsonb, NULL),
  ('snk-10', 'mocktails', 'Signature Mocktails & Shakes', 'Falooda With Ice Cream', NULL, 130, 'veg', './images/food/falooda.jpg', true, true, '[]'::jsonb, NULL),
  ('snk-11', 'mocktails', 'Signature Mocktails & Shakes', 'Fruit Salad', NULL, 100, 'veg', './images/food/fruit-salad.jpg', true, false, '[]'::jsonb, NULL),
  ('snk-12', 'mocktails', 'Signature Mocktails & Shakes', 'Pineapple Cheese Cherry', NULL, 150, 'veg', './images/food/fruit-salad.jpg', true, false, '[]'::jsonb, NULL),
  ('mc-1', 'mocktails', 'Signature Mocktails & Shakes', 'Virgin Mojito', NULL, 120, 'veg', './images/food/virgin-mojito.jpg', true, true, '[]'::jsonb, NULL),
  ('mc-2', 'mocktails', 'Signature Mocktails & Shakes', 'Mint Mojito', NULL, 130, 'veg', './images/food/mint-mojito.jpg', true, true, '[]'::jsonb, NULL),
  ('mc-3', 'mocktails', 'Signature Mocktails & Shakes', 'Blue Lagoon', NULL, 140, 'veg', './images/food/blue-lagoon.jpg', true, true, '[]'::jsonb, NULL),
  ('mc-4', 'mocktails', 'Signature Mocktails & Shakes', 'Green Apple Mojito', NULL, 140, 'veg', './images/food/green-apple-mojito.jpg', true, false, '[]'::jsonb, NULL),
  ('mc-5', 'mocktails', 'Signature Mocktails & Shakes', 'Strawberry Mojito', NULL, 150, 'veg', './images/food/strawberry-mojito.jpg', true, false, '[]'::jsonb, NULL),
  ('mc-6', 'mocktails', 'Signature Mocktails & Shakes', 'Watermelon Mojito', NULL, 130, 'veg', './images/food/watermelon-mojito.jpg', true, false, '[]'::jsonb, NULL),
  ('mc-7', 'mocktails', 'Signature Mocktails & Shakes', 'Orange Mojito', NULL, 130, 'veg', './images/food/orange-mojito.jpg', true, false, '[]'::jsonb, NULL),
  ('mc-8', 'mocktails', 'Signature Mocktails & Shakes', 'Virgin Pina Colada', NULL, 160, 'veg', './images/food/virgin-pina-colada.jpg', true, true, '[]'::jsonb, NULL),
  ('mc-9', 'mocktails', 'Signature Mocktails & Shakes', 'Strawberry Cooler', NULL, 140, 'veg', './images/food/strawberry-cooler.jpg', true, false, '[]'::jsonb, NULL),
  ('mc-10', 'mocktails', 'Signature Mocktails & Shakes', 'Mango Cooler', NULL, 140, 'veg', './images/food/mango-cooler.jpg', true, false, '[]'::jsonb, NULL),
  ('mc-11', 'mocktails', 'Signature Mocktails & Shakes', 'Kiwi Cooler', NULL, 100, 'veg', './images/food/kiwi-cooler.jpg', true, false, '[]'::jsonb, NULL),
  ('mc-12', 'mocktails', 'Signature Mocktails & Shakes', 'Lemon Iced Tea', NULL, 100, 'veg', './images/food/lemon-iced-tea.jpg', true, true, '[]'::jsonb, NULL),
  ('mc-13', 'mocktails', 'Signature Mocktails & Shakes', 'Peach Iced Tea', NULL, 120, 'veg', './images/food/peach-iced-tea.jpg', true, false, '[]'::jsonb, NULL),
  ('mc-14', 'mocktails', 'Signature Mocktails & Shakes', 'Blueberry Iced Tea', NULL, 140, 'veg', './images/food/blueberry-iced-tea.jpg', true, false, '[]'::jsonb, NULL),
  ('mc-15', 'mocktails', 'Signature Mocktails & Shakes', 'Classic Lemonade', NULL, 90, 'veg', './images/food/classic-lemonade.jpg', true, false, '[]'::jsonb, NULL),
  ('mc-16', 'mocktails', 'Signature Mocktails & Shakes', 'Masala Lemonade', NULL, 100, 'veg', './images/food/masala-lemonade.jpg', true, false, '[]'::jsonb, NULL),
  ('mc-17', 'mocktails', 'Signature Mocktails & Shakes', 'Passion Fruit Cooler', NULL, 150, 'veg', './images/food/passion-fruit-cooler.jpg', true, false, '[]'::jsonb, NULL),
  ('mc-18', 'mocktails', 'Signature Mocktails & Shakes', 'Cranberry Cooler', NULL, 150, 'veg', './images/food/cranberry-cooler.jpg', true, false, '[]'::jsonb, NULL),
  ('mc-19', 'mocktails', 'Signature Mocktails & Shakes', 'Sunrise Mocktail', NULL, 140, 'veg', './images/food/sunrise-mocktail.jpg', true, false, '[]'::jsonb, NULL),
  ('mc-20', 'mocktails', 'Signature Mocktails & Shakes', 'Rainbow Mocktail', NULL, 180, 'veg', './images/food/rainbow-mocktail.jpg', true, true, '[]'::jsonb, NULL),
  ('mc-21', 'mocktails', 'Signature Mocktails & Shakes', 'Fruit Punch', NULL, 160, 'veg', './images/food/fruit-punch.jpg', true, false, '[]'::jsonb, NULL),
  ('mc-22', 'mocktails', 'Signature Mocktails & Shakes', 'Tropical Delight', NULL, 160, 'veg', './images/food/tropical-delight.jpg', true, false, '[]'::jsonb, NULL),
  ('mc-23', 'mocktails', 'Signature Mocktails & Shakes', 'Shirley Temple (Non-Alcoholic)', NULL, 150, 'veg', './images/food/shirley-temple-non-alcoholic.jpg', true, false, '[]'::jsonb, NULL),
  ('mc-24', 'mocktails', 'Signature Mocktails & Shakes', 'Cucumber Mint Cooler', NULL, 120, 'veg', './images/food/cucumber-mint-cooler.jpg', true, false, '[]'::jsonb, NULL),
  ('mc-25', 'mocktails', 'Signature Mocktails & Shakes', 'Lychee Cooler', NULL, 150, 'veg', './images/food/lychee-cooler.jpg', true, false, '[]'::jsonb, NULL),
  ('mc-26', 'mocktails', 'Signature Mocktails & Shakes', 'Blue Curacao Fizz (Non-Alcoholic)', NULL, 150, 'veg', './images/food/blue-curacao-fizz-non-alcoholic.jpg', true, false, '[]'::jsonb, NULL),
  ('mc-27', 'mocktails', 'Signature Mocktails & Shakes', 'Virgin Sangria', NULL, 180, 'veg', './images/food/virgin-sangria.jpg', true, false, '[]'::jsonb, NULL),
  ('mc-28', 'mocktails', 'Signature Mocktails & Shakes', 'Ginger Lemon Fizz', NULL, 120, 'veg', './images/food/ginger-lemon-fizz.jpg', true, false, '[]'::jsonb, NULL),
  ('mc-29', 'mocktails', 'Signature Mocktails & Shakes', 'Kiwi Lemonade', NULL, 140, 'veg', './images/food/kiwi-lemonade.jpg', true, false, '[]'::jsonb, NULL),
  ('mc-30', 'mocktails', 'Signature Mocktails & Shakes', 'Special House Mocktail', NULL, 180, 'veg', './images/food/special-house-mocktail.jpg', true, true, '[]'::jsonb, NULL),

  -- 12. Custom & Hotel Services (custom-services) (6 items)
  ('cst-chicken', 'custom-services', 'Custom & Hotel Services', 'Chicken Making Charge (Per Kg)', NULL, 200, 'non-veg', './images/food/chicken-curry.jpg', true, false, '[]'::jsonb, 'Cooking customer raw chicken (Handi / Kadhai / Curry)'),
  ('cst-desi-chicken', 'custom-services', 'Custom & Hotel Services', 'Desi Chicken Making Charge', NULL, 250, 'non-veg', './images/food/chicken-curry.jpg', true, false, '[]'::jsonb, 'Desi fowl preparation with special Indian spices'),
  ('cst-mutton', 'custom-services', 'Custom & Hotel Services', 'Mutton Making Charge (Per Kg)', NULL, 300, 'non-veg', './images/food/mutton-handi.jpg', true, false, '[]'::jsonb, 'Cooking customer raw mutton in Champaran / Handi style'),
  ('cst-fish', 'custom-services', 'Custom & Hotel Services', 'Fish Making / Fry Charge', NULL, 180, 'non-veg', './images/food/fish-curry.jpg', true, false, '[]'::jsonb, 'Cleaning, marinating and frying/curry of customer fish'),
  ('cst-ice', 'custom-services', 'Custom & Hotel Services', 'Ice Cube Bucket / Glass Service', NULL, 50, 'veg', './images/food/lemon-iced-tea.jpg', true, false, '[]'::jsonb, 'Cold ice bucket with glasses and fresh cut lemon'),
  ('cst-packing', 'custom-services', 'Custom & Hotel Services', 'Takeaway Packing & Container Charge', NULL, 30, 'veg', './images/food/veg-pulao.jpg', true, false, '[]'::jsonb, 'Leak-proof food grade packaging containers')
ON CONFLICT (id) DO UPDATE SET
  category_id = EXCLUDED.category_id,
  category_title = EXCLUDED.category_title,
  name = EXCLUDED.name,
  hindi_name = EXCLUDED.hindi_name,
  price = EXCLUDED.price,
  dietary = EXCLUDED.dietary,
  image = EXCLUDED.image,
  is_available = EXCLUDED.is_available,
  popular = EXCLUDED.popular,
  variants = EXCLUDED.variants,
  description = EXCLUDED.description;

-- ==============================================================================
-- SETUP COMPLETE: Hotel RJ database is ready in Supabase!
-- ==============================================================================
