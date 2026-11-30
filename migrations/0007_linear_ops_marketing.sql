-- DBP Manager · 0007 · MVP-3: Linear, PoM, Operaciones y Marketing.
-- Spec: docs/spec-mvp3-linear-ops-marketing.md. Las tablas *_cache son copia de
-- Linear (solo lectura); lo que ya no viene se marca con removed_at.

PRAGMA foreign_keys = ON;

CREATE TABLE projects_cache (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  url         TEXT,
  vertical    TEXT CHECK (vertical IS NULL OR vertical IN ('comercial', 'marketing', 'operaciones', 'finanzas', 'transversal')),
  kind        TEXT CHECK (kind IS NULL OR kind IN ('client', 'internal')),
  status_type TEXT NOT NULL,
  status_name TEXT,
  target_date TEXT,
  progress    REAL NOT NULL DEFAULT 0,
  hash        TEXT NOT NULL,
  synced_at   TEXT NOT NULL,
  removed_at  TEXT
);
CREATE INDEX projects_cache_status_idx ON projects_cache (status_type, removed_at);

CREATE TABLE milestones_cache (
  id          TEXT PRIMARY KEY,
  project_id  TEXT NOT NULL,
  name        TEXT NOT NULL,
  target_date TEXT,
  progress    REAL NOT NULL DEFAULT 0,
  sort        REAL NOT NULL DEFAULT 0,
  hash        TEXT NOT NULL,
  synced_at   TEXT NOT NULL,
  removed_at  TEXT
);
CREATE INDEX milestones_cache_project_idx ON milestones_cache (project_id, sort);
CREATE INDEX milestones_cache_date_idx ON milestones_cache (target_date);

CREATE TABLE content_pieces_cache (
  id           TEXT PRIMARY KEY,
  identifier   TEXT,
  title        TEXT NOT NULL,
  url          TEXT,
  channel      TEXT,
  format       TEXT,
  pillar       TEXT,
  state_type   TEXT NOT NULL,
  planned_date TEXT,
  published_at TEXT,
  hash         TEXT NOT NULL,
  synced_at    TEXT NOT NULL,
  removed_at   TEXT
);
CREATE INDEX content_pieces_planned_idx ON content_pieces_cache (planned_date);
CREATE INDEX content_pieces_published_idx ON content_pieces_cache (published_at);

CREATE TABLE piece_metrics (
  id          TEXT PRIMARY KEY,
  piece_id    TEXT NOT NULL,
  measured_on TEXT NOT NULL CHECK (measured_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  impressions INTEGER CHECK (impressions IS NULL OR impressions >= 0),
  reactions   INTEGER CHECK (reactions IS NULL OR reactions >= 0),
  comments    INTEGER CHECK (comments IS NULL OR comments >= 0),
  shares      INTEGER CHECK (shares IS NULL OR shares >= 0),
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  created_by  TEXT REFERENCES users (id)
);
CREATE INDEX piece_metrics_piece_idx ON piece_metrics (piece_id, measured_on);
CREATE TRIGGER piece_metrics_no_delete BEFORE DELETE ON piece_metrics
BEGIN SELECT RAISE(ABORT, 'El historial no se borra'); END;

CREATE TABLE risks (
  id            TEXT PRIMARY KEY,
  title         TEXT NOT NULL CHECK (length(trim(title)) > 0),
  description   TEXT,
  project_id    TEXT,
  probability   INTEGER NOT NULL CHECK (probability BETWEEN 1 AND 3),
  impact        INTEGER NOT NULL CHECK (impact BETWEEN 1 AND 3),
  status        TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'mitigated', 'closed')),
  owner         TEXT,
  mitigation    TEXT,
  review_date   TEXT CHECK (review_date IS NULL OR review_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  closed_reason TEXT,
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  created_by    TEXT REFERENCES users (id),
  updated_by    TEXT REFERENCES users (id),
  disabled_at   TEXT,
  CHECK (status <> 'closed' OR coalesce(trim(closed_reason), '') <> '')
);
CREATE INDEX risks_status_idx ON risks (status, review_date);
CREATE TRIGGER risks_no_delete BEFORE DELETE ON risks
BEGIN SELECT RAISE(ABORT, 'Nada se borra: cerrar el riesgo con motivo'); END;

CREATE TABLE pom_sectors (
  foco_id     TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  vertical    TEXT CHECK (vertical IS NULL OR vertical IN ('comercial', 'marketing', 'operaciones', 'finanzas', 'transversal')),
  weekly_goal INTEGER CHECK (weekly_goal IS NULL OR weekly_goal BETWEEN 1 AND 200),
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  created_by  TEXT REFERENCES users (id),
  updated_by  TEXT REFERENCES users (id)
);
CREATE TRIGGER pom_sectors_no_delete BEFORE DELETE ON pom_sectors
BEGIN SELECT RAISE(ABORT, 'Nada se borra'); END;

CREATE TABLE linear_sync_state (
  key           TEXT PRIMARY KEY,
  last_sync_at  TEXT,
  last_error    TEXT,
  last_error_at TEXT,
  counts        TEXT CHECK (counts IS NULL OR json_valid(counts))
);
INSERT OR IGNORE INTO linear_sync_state (key) VALUES ('linear');

INSERT OR IGNORE INTO settings (key, value) VALUES
  ('deliverable_window_days', '14'),
  ('unmeasured_days', '7'),
  ('channel_goals', '{"LinkedIn":2,"Instagram":3,"Web":0,"Newsletter":1}');
