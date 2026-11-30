-- DBP Manager · 0001 · Sistema (spec técnico, sección 7.1).
-- Convenciones (sección 6): ids de texto, fechas ISO 8601 en UTC, enumerados con
-- CHECK, auditoría en cada fila y nada se borra (trigger BEFORE DELETE).

PRAGMA foreign_keys = ON;

-- ---------------------------------------------------------------------------
-- Usuarios. La identidad la da Cloudflare Access; la app decide quién entra.
-- La fila 'owner' no tiene mail: lo reclama la primera identidad que entra.
-- ---------------------------------------------------------------------------
CREATE TABLE users (
  id          TEXT PRIMARY KEY,
  email       TEXT UNIQUE CHECK (email IS NULL OR (email = lower(trim(email)) AND email LIKE '%_@_%')),
  name        TEXT,
  role        TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member')),
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  created_by  TEXT,
  updated_by  TEXT,
  last_seen_at TEXT,
  disabled_at TEXT
);

CREATE TRIGGER users_no_delete BEFORE DELETE ON users
BEGIN SELECT RAISE(ABORT, 'Nada se borra: dar de baja con disabled_at'); END;

INSERT INTO users (id, email, role) VALUES ('owner', NULL, 'admin');

-- ---------------------------------------------------------------------------
-- Ajustes: clave → valor JSON. Los edita el admin en Config.
-- ---------------------------------------------------------------------------
CREATE TABLE settings (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL CHECK (json_valid(value)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  created_by TEXT REFERENCES users (id),
  updated_by TEXT REFERENCES users (id)
);

CREATE TRIGGER settings_no_delete BEFORE DELETE ON settings
BEGIN SELECT RAISE(ABORT, 'Nada se borra: los ajustes se editan'); END;

-- Valores por defecto (funcional 12.3 y 13.6). Se pueden repetir sin duplicar.
INSERT OR IGNORE INTO settings (key, value) VALUES
  ('reference_currency', '"ARS"'),
  ('reference_rate_usd_ars', 'null'),          -- cotización de referencia, se carga a mano
  ('traffic_light_thresholds', '{"yellow":10,"red":25}'), -- brecha en puntos
  ('yesno_warning_days', '14'),
  ('kr_stale_days', '7'),
  ('lead_stalled_days', '14'),
  ('weekly_worked_leads_goal', '10');

-- ---------------------------------------------------------------------------
-- Catálogos: etapas, orígenes y rubros de leads (MVP-1); categorías de
-- finanzas (MVP-2). La clave no cambia nunca; renombrar cambia la etiqueta.
-- ---------------------------------------------------------------------------
CREATE TABLE catalog_items (
  id          TEXT PRIMARY KEY,
  kind        TEXT NOT NULL CHECK (kind IN ('lead_stage', 'lead_origin', 'industry')),
  key         TEXT NOT NULL CHECK (key GLOB '[a-z0-9_]*' AND length(key) > 0),
  label       TEXT NOT NULL CHECK (length(trim(label)) > 0),
  sort        INTEGER NOT NULL DEFAULT 0,
  probability INTEGER CHECK (probability IS NULL OR probability BETWEEN 0 AND 100),
  is_terminal INTEGER NOT NULL DEFAULT 0 CHECK (is_terminal IN (0, 1)),
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  created_by  TEXT REFERENCES users (id),
  updated_by  TEXT REFERENCES users (id),
  disabled_at TEXT,
  UNIQUE (kind, key),
  CHECK (kind = 'lead_stage' OR probability IS NULL)
);

CREATE INDEX catalog_items_kind_idx ON catalog_items (kind, sort);

CREATE TRIGGER catalog_items_no_delete BEFORE DELETE ON catalog_items
BEGIN SELECT RAISE(ABORT, 'Nada se borra: dar de baja con disabled_at'); END;

CREATE TRIGGER catalog_items_key_fixed BEFORE UPDATE OF kind, key ON catalog_items
WHEN NEW.kind <> OLD.kind OR NEW.key <> OLD.key
BEGIN SELECT RAISE(ABORT, 'La clave de un catálogo no cambia: renombrar cambia la etiqueta'); END;

-- ---------------------------------------------------------------------------
-- Historial de ediciones (objetivos, Key Results, leads y Config).
-- ---------------------------------------------------------------------------
CREATE TABLE change_log (
  id         TEXT PRIMARY KEY,
  entity     TEXT NOT NULL,
  entity_id  TEXT NOT NULL,
  field      TEXT NOT NULL,
  old_value  TEXT,
  new_value  TEXT,
  reason     TEXT,
  changed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  changed_by TEXT REFERENCES users (id)
);

CREATE INDEX change_log_entity_idx ON change_log (entity, entity_id, changed_at);

CREATE TRIGGER change_log_no_delete BEFORE DELETE ON change_log
BEGIN SELECT RAISE(ABORT, 'El historial no se borra'); END;

CREATE TRIGGER change_log_no_update BEFORE UPDATE ON change_log
BEGIN SELECT RAISE(ABORT, 'El historial no se edita'); END;
