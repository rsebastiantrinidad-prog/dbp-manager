-- DBP Manager · 0002 · Dash (spec técnico, sección 7.2).
-- Objetivos por Q, Key Results y su historial de valores, métricas ancladas
-- y notas de la semana. Nada se borra.

PRAGMA foreign_keys = ON;

CREATE TABLE objectives (
  id          TEXT PRIMARY KEY,
  quarter     TEXT NOT NULL CHECK (quarter GLOB '[0-9][0-9][0-9][0-9]-Q[1-4]'),
  title       TEXT NOT NULL CHECK (length(trim(title)) > 0),
  vertical    TEXT NOT NULL CHECK (vertical IN ('comercial', 'marketing', 'operaciones', 'finanzas', 'transversal')),
  description TEXT,
  sort        INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  created_by  TEXT REFERENCES users (id),
  updated_by  TEXT REFERENCES users (id),
  disabled_at TEXT
);

CREATE INDEX objectives_quarter_idx ON objectives (quarter, sort);

CREATE TRIGGER objectives_no_delete BEFORE DELETE ON objectives
BEGIN SELECT RAISE(ABORT, 'Nada se borra: dar de baja con disabled_at'); END;

CREATE TABLE key_results (
  id              TEXT PRIMARY KEY,
  objective_id    TEXT NOT NULL REFERENCES objectives (id),
  title           TEXT NOT NULL CHECK (length(trim(title)) > 0),
  type            TEXT NOT NULL CHECK (type IN ('numeric', 'yesno', 'auto')),
  unit            TEXT,
  start_value     REAL,
  target_value    REAL,
  current_value   REAL,
  is_done         INTEGER NOT NULL DEFAULT 0 CHECK (is_done IN (0, 1)),
  target_date     TEXT CHECK (target_date IS NULL OR target_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  metric_key      TEXT,
  thresholds      TEXT CHECK (thresholds IS NULL OR json_valid(thresholds)),
  last_updated_at TEXT,
  sort            INTEGER NOT NULL DEFAULT 0,
  created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  created_by      TEXT REFERENCES users (id),
  updated_by      TEXT REFERENCES users (id),
  disabled_at     TEXT,
  -- Numéricos y automáticos necesitan inicial y meta; los automáticos, su métrica.
  CHECK (type = 'yesno' OR (start_value IS NOT NULL AND target_value IS NOT NULL)),
  CHECK (type <> 'auto' OR metric_key IS NOT NULL)
);

CREATE INDEX key_results_objective_idx ON key_results (objective_id, sort);

CREATE TRIGGER key_results_no_delete BEFORE DELETE ON key_results
BEGIN SELECT RAISE(ABORT, 'Nada se borra: dar de baja con disabled_at'); END;

-- Historial de valores de los KR manuales.
CREATE TABLE kr_updates (
  id            TEXT PRIMARY KEY,
  key_result_id TEXT NOT NULL REFERENCES key_results (id),
  value         REAL,
  is_done       INTEGER CHECK (is_done IS NULL OR is_done IN (0, 1)),
  note          TEXT,
  at            TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  by            TEXT REFERENCES users (id)
);

CREATE INDEX kr_updates_kr_idx ON kr_updates (key_result_id, at);

CREATE TRIGGER kr_updates_no_delete BEFORE DELETE ON kr_updates
BEGIN SELECT RAISE(ABORT, 'El historial no se borra'); END;

-- Métricas que se muestran como tarjetas en el Dash, con orden y meta.
CREATE TABLE pinned_metrics (
  metric_key   TEXT PRIMARY KEY,
  sort         INTEGER NOT NULL DEFAULT 0,
  target_value REAL,
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  created_by   TEXT REFERENCES users (id),
  updated_by   TEXT REFERENCES users (id),
  disabled_at  TEXT
);

CREATE TRIGGER pinned_metrics_no_delete BEFORE DELETE ON pinned_metrics
BEGIN SELECT RAISE(ABORT, 'Nada se borra: desanclar con disabled_at'); END;

-- Notas de la semana (lo decidido en la revisión del lunes).
CREATE TABLE weekly_notes (
  week_start TEXT PRIMARY KEY CHECK (week_start GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  body       TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  created_by TEXT REFERENCES users (id),
  updated_by TEXT REFERENCES users (id)
);

CREATE TRIGGER weekly_notes_no_delete BEFORE DELETE ON weekly_notes
BEGIN SELECT RAISE(ABORT, 'Nada se borra'); END;
