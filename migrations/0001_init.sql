-- Initial schema for cloudlab-web-db.
-- Media columns hold R2 object keys in the cloudlab-web-assets bucket.

CREATE TABLE apps (
  id               TEXT PRIMARY KEY,
  name             TEXT NOT NULL,
  tagline          TEXT NOT NULL,
  categories       TEXT NOT NULL DEFAULT '[]', -- JSON array of strings
  accent           TEXT NOT NULL,
  icon_key         TEXT NOT NULL,
  hero_key         TEXT,
  screenshot_keys  TEXT NOT NULL DEFAULT '[]', -- JSON array of R2 keys
  rating_score     REAL,
  rating_count     INTEGER,
  app_store_url    TEXT NOT NULL,
  page_path        TEXT NOT NULL,
  sort_order       INTEGER NOT NULL DEFAULT 0,
  is_published     INTEGER NOT NULL DEFAULT 1,
  updated_at       TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE contact_messages (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT NOT NULL,
  email       TEXT NOT NULL,
  topic       TEXT,
  message     TEXT NOT NULL,
  country     TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_contact_messages_created_at ON contact_messages (created_at);

-- Seed: mirrors the summaries in lib/apps.ts.
INSERT INTO apps (id, name, tagline, categories, accent, icon_key, hero_key, screenshot_keys, rating_score, rating_count, app_store_url, page_path, sort_order) VALUES
(
  'cloud-music', 'Cloud Music', 'Your music. Offline. Forever.', '["Music","Offline"]', '#7B6EE8',
  'apps/cloud-music/icon.png', 'apps/cloud-music/mockup-hero-1.png',
  '["apps/cloud-music/screenshots/ss-1.png","apps/cloud-music/screenshots/ss-2.png","apps/cloud-music/screenshots/ss-3.png","apps/cloud-music/screenshots/ss-4.png","apps/cloud-music/screenshots/ss-5.png"]',
  4.8, 12847, 'https://apps.apple.com/app/cloud-music-player-offline/id1389203210', '/apps/cloud-music', 1
),
(
  'videoxpert', 'VideoXpert', 'Edit video. Like a pro.', '["Video","Creator"]', '#E8855A',
  'apps/videoxpert/icon.png', 'apps/videoxpert/mockup-hero-1.png',
  '["apps/videoxpert/screenshots/ss-1.png","apps/videoxpert/screenshots/ss-2.png","apps/videoxpert/screenshots/ss-3.png","apps/videoxpert/screenshots/ss-4.png","apps/videoxpert/screenshots/ss-5.png"]',
  4.7, 8934, 'https://apps.apple.com/app/videoxpert/id1565898859', '/apps/videoxpert', 2
);
