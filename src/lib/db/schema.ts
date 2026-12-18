export interface Migration {
  id: string;
  sql: string;
}

/**
 * SQLite migrations applied in order at database start-up. Each migration runs
 * inside a transaction and is recorded in `_migrations`.
 *
 * Every user-owned table carries `user_id` with an ON DELETE CASCADE foreign
 * key. All reads/writes go through session-scoped queries; the client never
 * supplies a user id.
 */
export const MIGRATIONS: Migration[] = [
  {
    id: "001_init",
    sql: `
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_sessions_user ON sessions(user_id);

CREATE TABLE profiles (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  monthly_take_home REAL NOT NULL DEFAULT 0,
  annual_ctc REAL NOT NULL DEFAULT 0,
  additional_income REAL NOT NULL DEFAULT 0,
  variable_income REAL NOT NULL DEFAULT 0,
  income_type TEXT NOT NULL DEFAULT 'fixed',
  salary_date INTEGER,
  employment_type TEXT NOT NULL DEFAULT 'salaried',

  housing_type TEXT NOT NULL DEFAULT 'rented',
  rent REAL NOT NULL DEFAULT 0,
  maintenance REAL NOT NULL DEFAULT 0,
  electricity REAL NOT NULL DEFAULT 0,
  water REAL NOT NULL DEFAULT 0,
  internet REAL NOT NULL DEFAULT 0,
  household_contribution REAL NOT NULL DEFAULT 0,
  property_commitments REAL NOT NULL DEFAULT 0,

  groceries REAL NOT NULL DEFAULT 0,
  office_meals REAL NOT NULL DEFAULT 0,
  other_food REAL NOT NULL DEFAULT 0,
  eating_out REAL NOT NULL DEFAULT 0,
  food_delivery REAL NOT NULL DEFAULT 0,

  transport_mode TEXT NOT NULL DEFAULT 'metro',
  commute_json TEXT NOT NULL DEFAULT '{}',
  commute_monthly_override REAL,

  home_loan_emi REAL NOT NULL DEFAULT 0,
  personal_loan_emi REAL NOT NULL DEFAULT 0,
  vehicle_loan_emi REAL NOT NULL DEFAULT 0,
  education_loan_emi REAL NOT NULL DEFAULT 0,
  credit_card_payment REAL NOT NULL DEFAULT 0,
  other_debt_emi REAL NOT NULL DEFAULT 0,
  insurance REAL NOT NULL DEFAULT 0,
  other_essential REAL NOT NULL DEFAULT 0,

  clothing REAL NOT NULL DEFAULT 0,
  shopping REAL NOT NULL DEFAULT 0,
  grooming REAL NOT NULL DEFAULT 0,
  entertainment REAL NOT NULL DEFAULT 0,
  subscriptions REAL NOT NULL DEFAULT 0,
  fitness REAL NOT NULL DEFAULT 0,
  hobbies REAL NOT NULL DEFAULT 0,
  travel REAL NOT NULL DEFAULT 0,
  other_lifestyle REAL NOT NULL DEFAULT 0,

  savings_account REAL NOT NULL DEFAULT 0,
  emergency_fund REAL NOT NULL DEFAULT 0,
  fixed_deposits REAL NOT NULL DEFAULT 0,
  investments REAL NOT NULL DEFAULT 0,
  monthly_emergency_contribution REAL NOT NULL DEFAULT 0,

  preference TEXT NOT NULL DEFAULT 'balanced',
  savings_mode TEXT NOT NULL DEFAULT 'percent',
  savings_value REAL NOT NULL DEFAULT 15,
  emergency_target_months INTEGER NOT NULL DEFAULT 6,
  safety_buffer REAL NOT NULL DEFAULT 0,
  travel_importance INTEGER NOT NULL DEFAULT 3,
  big_purchase_planned INTEGER NOT NULL DEFAULT 0,
  risk_comfort TEXT NOT NULL DEFAULT 'unsure',
  onboarding_complete INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE allocation_preferences (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  weights_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE shopping_preferences (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  categories_json TEXT NOT NULL DEFAULT '[]',
  brands_json TEXT NOT NULL DEFAULT '[]',
  retailers_json TEXT NOT NULL DEFAULT '[]',
  colors_json TEXT NOT NULL DEFAULT '[]',
  sizes_json TEXT NOT NULL DEFAULT '{}',
  gender TEXT NOT NULL DEFAULT 'any',
  min_price REAL,
  max_price REAL,
  min_rating REAL,
  condition TEXT NOT NULL DEFAULT 'any',
  updated_at TEXT NOT NULL
);

CREATE TABLE goals (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  target_amount REAL NOT NULL CHECK (target_amount > 0),
  current_amount REAL NOT NULL DEFAULT 0 CHECK (current_amount >= 0),
  target_date TEXT,
  monthly_contribution REAL NOT NULL DEFAULT 0 CHECK (monthly_contribution >= 0),
  priority TEXT NOT NULL DEFAULT 'medium',
  category TEXT NOT NULL DEFAULT 'other',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX idx_goals_user ON goals(user_id);

CREATE TABLE transactions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  amount REAL NOT NULL CHECK (amount >= 0),
  bucket TEXT NOT NULL CHECK (bucket IN ('essential', 'lifestyle', 'savings', 'income')),
  is_essential INTEGER NOT NULL DEFAULT 0,
  occurred_on TEXT NOT NULL,
  goal_id TEXT REFERENCES goals(id) ON DELETE SET NULL,
  source TEXT NOT NULL DEFAULT 'manual',
  created_at TEXT NOT NULL
);
CREATE INDEX idx_transactions_user_date ON transactions(user_id, occurred_on);
CREATE INDEX idx_transactions_goal ON transactions(goal_id);

CREATE TABLE products (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  brand TEXT NOT NULL,
  category TEXT NOT NULL,
  budget_category TEXT NOT NULL,
  description TEXT NOT NULL,
  image_url TEXT NOT NULL,
  rating REAL NOT NULL DEFAULT 0,
  review_count INTEGER NOT NULL DEFAULT 0,
  attributes_json TEXT NOT NULL DEFAULT '{}',
  colors_json TEXT NOT NULL DEFAULT '[]',
  tags_json TEXT NOT NULL DEFAULT '[]',
  gender TEXT NOT NULL DEFAULT 'unisex',
  condition TEXT NOT NULL DEFAULT 'new',
  mrp REAL NOT NULL,
  trend_score INTEGER NOT NULL DEFAULT 0,
  trend_change_pct REAL NOT NULL DEFAULT 0,
  trend_label TEXT NOT NULL DEFAULT 'Steady',
  trend_category TEXT NOT NULL,
  trend_note TEXT NOT NULL DEFAULT '',
  data_source TEXT NOT NULL DEFAULT 'demo',
  created_at TEXT NOT NULL
);
CREATE INDEX idx_products_category ON products(category);
CREATE INDEX idx_products_budget_category ON products(budget_category);

CREATE TABLE retailer_listings (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  retailer_id TEXT NOT NULL,
  retailer_name TEXT NOT NULL,
  retailer_product_id TEXT NOT NULL,
  product_url TEXT NOT NULL,
  current_price REAL NOT NULL,
  mrp REAL NOT NULL,
  shipping_cost REAL NOT NULL DEFAULT 0,
  delivery_days INTEGER NOT NULL DEFAULT 3,
  availability TEXT NOT NULL DEFAULT 'in_stock',
  last_updated TEXT NOT NULL,
  data_source TEXT NOT NULL DEFAULT 'demo',
  pricing_profile TEXT NOT NULL DEFAULT 'fair',
  created_at TEXT NOT NULL
);
CREATE INDEX idx_listings_product ON retailer_listings(product_id);

CREATE TABLE price_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  listing_id TEXT NOT NULL REFERENCES retailer_listings(id) ON DELETE CASCADE,
  recorded_price REAL NOT NULL,
  availability TEXT NOT NULL DEFAULT 'in_stock',
  recorded_at TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'demo',
  UNIQUE(listing_id, recorded_at)
);
CREATE INDEX idx_price_history_listing_date ON price_history(listing_id, recorded_at);

CREATE TABLE wishlists (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  listing_id TEXT REFERENCES retailer_listings(id) ON DELETE SET NULL,
  target_price REAL,
  priority TEXT NOT NULL DEFAULT 'medium',
  desired_date TEXT,
  saved_amount REAL NOT NULL DEFAULT 0 CHECK (saved_amount >= 0),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(user_id, product_id)
);
CREATE INDEX idx_wishlists_user ON wishlists(user_id);

CREATE TABLE price_alerts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  listing_id TEXT NOT NULL REFERENCES retailer_listings(id) ON DELETE CASCADE,
  target_price REAL NOT NULL CHECK (target_price > 0),
  is_active INTEGER NOT NULL DEFAULT 1,
  last_notified_at TEXT,
  last_triggered_price REAL,
  last_checked_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX idx_price_alerts_user ON price_alerts(user_id, is_active);

CREATE TABLE notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  notification_type TEXT NOT NULL DEFAULT 'system',
  href TEXT,
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_notifications_user ON notifications(user_id, is_read, created_at);

CREATE TABLE notification_preferences (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  price_alerts INTEGER NOT NULL DEFAULT 1,
  goal_updates INTEGER NOT NULL DEFAULT 1,
  monthly_review INTEGER NOT NULL DEFAULT 1,
  email_alerts INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);
`,
  },
  {
    id: "002_quick_commerce",
    sql: `
CREATE TABLE qc_items (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  brand TEXT NOT NULL DEFAULT '',
  barcode TEXT,
  net_quantity TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'Groceries',
  image_url TEXT,
  source_type TEXT NOT NULL CHECK (source_type IN ('manual', 'screenshot_ocr', 'open_food_facts')),
  source_attribution TEXT NOT NULL DEFAULT 'User-created item',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX idx_qc_items_user ON qc_items(user_id, updated_at);
CREATE INDEX idx_qc_items_barcode ON qc_items(user_id, barcode);

CREATE TABLE qc_observations (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL REFERENCES qc_items(id) ON DELETE CASCADE,
  retailer TEXT NOT NULL,
  variant TEXT NOT NULL DEFAULT '',
  pincode TEXT,
  listed_price REAL NOT NULL CHECK (listed_price > 0),
  mrp REAL CHECK (mrp IS NULL OR mrp > 0),
  discount_text TEXT,
  observed_at TEXT NOT NULL,
  capture_method TEXT NOT NULL CHECK (capture_method IN ('screenshot_ocr', 'manual', 'open_prices_historical')),
  data_freshness TEXT NOT NULL CHECK (data_freshness IN ('live', 'user_reported', 'historical')),
  verification_status TEXT NOT NULL CHECK (verification_status IN ('user_verified_screenshot', 'ocr_unverified', 'user_reported', 'community_open_data')),
  confidence TEXT NOT NULL CHECK (confidence IN ('high', 'medium', 'low')),
  source_label TEXT NOT NULL,
  source_url TEXT,
  is_private INTEGER NOT NULL DEFAULT 1,
  has_screenshot INTEGER NOT NULL DEFAULT 0,
  ocr_raw_text TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_qc_obs_user_item ON qc_observations(user_id, item_id, observed_at);

CREATE TABLE qc_alerts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL REFERENCES qc_items(id) ON DELETE CASCADE,
  target_price REAL NOT NULL CHECK (target_price > 0),
  pincode TEXT,
  preferred_retailer TEXT,
  recheck_interval_hours INTEGER NOT NULL DEFAULT 72,
  next_recheck_at TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  last_notified_at TEXT,
  last_triggered_price REAL,
  last_trigger_reason TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX idx_qc_alerts_user ON qc_alerts(user_id, is_active);
`,
  },
];
