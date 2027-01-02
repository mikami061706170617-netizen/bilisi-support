-- D1 schema for the partner-listing portal (free plan is enough to start)
CREATE TABLE IF NOT EXISTS agents(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL, phone TEXT NOT NULL UNIQUE, lang TEXT DEFAULT 'en',
  status TEXT NOT NULL DEFAULT 'pending',      -- pending | active | blocked
  token_hash TEXT, terms TEXT, consent_at TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS listings(
  id INTEGER PRIMARY KEY AUTOINCREMENT, agent_id INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',      -- pending | live | rejected | closed
  kind TEXT, district TEXT, price REAL, currency TEXT, area REAL, bedrooms INTEGER,
  cadastral TEXT, kitchen TEXT, note TEXT, photos TEXT,   -- photos: JSON array of R2 keys
  flagged INTEGER DEFAULT 0, flag_words TEXT, admin_note TEXT,
  views INTEGER DEFAULT 0, enquiries INTEGER DEFAULT 0,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP, live_at TEXT);
CREATE INDEX IF NOT EXISTS l_status ON listings(status);
CREATE INDEX IF NOT EXISTS l_cad ON listings(cadastral);
CREATE TABLE IF NOT EXISTS closures(
  id INTEGER PRIMARY KEY AUTOINCREMENT, listing_id INTEGER NOT NULL,
  closed_on TEXT, final_price REAL, commission REAL, fee_due REAL, cadastral TEXT, proof_key TEXT,
  status TEXT NOT NULL DEFAULT 'reported',     -- reported | verified | invoiced | paid
  admin_note TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
