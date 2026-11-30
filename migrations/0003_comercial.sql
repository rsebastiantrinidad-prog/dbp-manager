-- DBP Manager · 0003 · Comercial (spec técnico 7.3, funcional 13).
-- Leads, interacciones, historial de etapas y auditoría de importaciones.
-- Los leads son datos personales (Ley 25.326): nada se borra; un pedido de
-- supresión se resuelve anonimizando (anonymized_at).

PRAGMA foreign_keys = ON;

ALTER TABLE catalog_items RENAME TO catalog_items_old;
-- (SQLite no permite cambiar un CHECK: se recrea la tabla para sumar los tipos
-- de las etapas siguientes sin otra migración de estructura.)
CREATE TABLE catalog_items (
  id          TEXT PRIMARY KEY,
  kind        TEXT NOT NULL CHECK (kind IN ('lead_stage', 'lead_origin', 'industry', 'income_category', 'expense_category')),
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
INSERT INTO catalog_items SELECT * FROM catalog_items_old;
DROP TRIGGER catalog_items_no_delete;
DROP TRIGGER catalog_items_key_fixed;
DROP TABLE catalog_items_old;

CREATE INDEX catalog_items_kind_idx ON catalog_items (kind, sort);

CREATE TRIGGER catalog_items_no_delete BEFORE DELETE ON catalog_items
BEGIN SELECT RAISE(ABORT, 'Nada se borra: dar de baja con disabled_at'); END;

CREATE TRIGGER catalog_items_key_fixed BEFORE UPDATE OF kind, key ON catalog_items
WHEN NEW.kind <> OLD.kind OR NEW.key <> OLD.key
BEGIN SELECT RAISE(ABORT, 'La clave de un catálogo no cambia: renombrar cambia la etiqueta'); END;

-- ---------------------------------------------------------------------------
-- Datos iniciales (funcional 11 y 13). Se pueden repetir sin duplicar.
-- ---------------------------------------------------------------------------
INSERT OR IGNORE INTO catalog_items (id, kind, key, label, sort, probability, is_terminal) VALUES
  ('stage_prospecto',  'lead_stage', 'prospecto',  'Prospecto',          1,   5, 0),
  ('stage_contactado', 'lead_stage', 'contactado', 'Contactado',         2,  10, 0),
  ('stage_reunion',    'lead_stage', 'reunion',    'Reunión',            3,  25, 0),
  ('stage_propuesta',  'lead_stage', 'propuesta',  'Propuesta enviada',  4,  40, 0),
  ('stage_negociacion','lead_stage', 'negociacion','Negociación',        5,  70, 0),
  ('stage_ganado',     'lead_stage', 'ganado',     'Ganado',             6, 100, 1),
  ('stage_perdido',    'lead_stage', 'perdido',    'Perdido',            7,   0, 1);

INSERT OR IGNORE INTO catalog_items (id, kind, key, label, sort) VALUES
  ('origin_referido',  'lead_origin', 'referido',        'Referido',        1),
  ('origin_scrappy',   'lead_origin', 'scrappy',         'Scrappy',         2),
  ('origin_linkedin',  'lead_origin', 'linkedin',        'LinkedIn',        3),
  ('origin_instagram', 'lead_origin', 'instagram',       'Instagram',       4),
  ('origin_evento',    'lead_origin', 'evento',          'Evento o feria',  5),
  ('origin_web',       'lead_origin', 'web',             'Web',             6),
  ('origin_otro',      'lead_origin', 'otro',            'Otro',            7),
  ('origin_sin_esp',   'lead_origin', 'sin_especificar', 'Sin especificar', 8),
  ('industry_agro',     'industry', 'agro',     'Agro',     1),
  ('industry_coaching', 'industry', 'coaching', 'Coaching', 2),
  ('industry_otro',     'industry', 'otro',     'Otro',    99);

-- ---------------------------------------------------------------------------
-- Leads
-- ---------------------------------------------------------------------------
CREATE TABLE leads (
  id                  TEXT PRIMARY KEY,
  company             TEXT,
  contact_name        TEXT,
  role                TEXT,
  phone               TEXT,
  email               TEXT,
  industry_key        TEXT,
  origin_key          TEXT NOT NULL,
  origin_detail       TEXT,
  pain                TEXT,
  stage_key           TEXT NOT NULL DEFAULT 'prospecto',
  status              TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'won', 'lost')),
  paused_until        TEXT CHECK (paused_until IS NULL OR paused_until GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  lost_reason         TEXT,
  value_amount        INTEGER CHECK (value_amount IS NULL OR value_amount >= 0), -- centavos
  value_currency      TEXT CHECK (value_currency IS NULL OR value_currency IN ('ARS', 'USD')),
  probability         INTEGER CHECK (probability IS NULL OR probability BETWEEN 0 AND 100),
  next_action_date    TEXT CHECK (next_action_date IS NULL OR next_action_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  next_action_text    TEXT,
  priority            TEXT CHECK (priority IS NULL OR priority IN ('high', 'medium', 'low')),
  tags                TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(tags)),
  address             TEXT,
  maps_url            TEXT,
  scrappy_score       INTEGER CHECK (scrappy_score IS NULL OR scrappy_score BETWEEN 0 AND 100),
  scrappy_rating      REAL,
  scrappy_reviews     INTEGER,
  external_id         TEXT UNIQUE,
  last_interaction_at TEXT,
  anonymized_at       TEXT,
  created_at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  created_by          TEXT REFERENCES users (id),
  updated_by          TEXT REFERENCES users (id),
  disabled_at         TEXT,
  -- Alcanza con empresa o contacto (los anonimizados quedan sin ninguno).
  CHECK (anonymized_at IS NOT NULL OR coalesce(trim(company), '') <> '' OR coalesce(trim(contact_name), '') <> ''),
  CHECK ((value_amount IS NULL) = (value_currency IS NULL)),
  CHECK (status <> 'paused' OR paused_until IS NOT NULL)
);

CREATE INDEX leads_status_next_idx ON leads (status, next_action_date);
CREATE INDEX leads_stage_idx ON leads (stage_key, status);
CREATE INDEX leads_origin_idx ON leads (origin_key);
CREATE INDEX leads_last_interaction_idx ON leads (last_interaction_at);
CREATE INDEX leads_created_idx ON leads (created_at);

CREATE TRIGGER leads_no_delete BEFORE DELETE ON leads
BEGIN SELECT RAISE(ABORT, 'Nada se borra: dar de baja o anonimizar'); END;

-- ---------------------------------------------------------------------------
-- Interacciones: definen "lead trabajado".
-- ---------------------------------------------------------------------------
CREATE TABLE interactions (
  id          TEXT PRIMARY KEY,
  lead_id     TEXT NOT NULL REFERENCES leads (id),
  at          TEXT NOT NULL,
  type        TEXT NOT NULL CHECK (type IN ('meeting', 'call', 'whatsapp', 'email', 'proposal', 'other')),
  summary     TEXT,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  created_by  TEXT REFERENCES users (id),
  updated_by  TEXT REFERENCES users (id),
  disabled_at TEXT
);

CREATE INDEX interactions_lead_idx ON interactions (lead_id, at);
CREATE INDEX interactions_at_idx ON interactions (at);

CREATE TRIGGER interactions_no_delete BEFORE DELETE ON interactions
BEGIN SELECT RAISE(ABORT, 'Nada se borra: dar de baja con disabled_at'); END;

-- La última interacción del lead se mantiene sola.
CREATE TRIGGER interactions_touch_lead AFTER INSERT ON interactions
WHEN NEW.disabled_at IS NULL
BEGIN
  UPDATE leads SET last_interaction_at = NEW.at
  WHERE id = NEW.lead_id AND (last_interaction_at IS NULL OR last_interaction_at < NEW.at);
END;

-- ---------------------------------------------------------------------------
-- Historial de etapas: de acá sale la conversión entre etapas.
-- ---------------------------------------------------------------------------
CREATE TABLE lead_stage_history (
  id         TEXT PRIMARY KEY,
  lead_id    TEXT NOT NULL REFERENCES leads (id),
  from_stage TEXT,
  to_stage   TEXT NOT NULL,
  at         TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  by         TEXT REFERENCES users (id)
);

CREATE INDEX lead_stage_history_lead_idx ON lead_stage_history (lead_id, at);
CREATE INDEX lead_stage_history_at_idx ON lead_stage_history (at);

CREATE TRIGGER lead_stage_history_no_delete BEFORE DELETE ON lead_stage_history
BEGIN SELECT RAISE(ABORT, 'El historial no se borra'); END;

-- ---------------------------------------------------------------------------
-- Auditoría de importaciones (Scrappy, paso 7).
-- ---------------------------------------------------------------------------
CREATE TABLE import_batches (
  id       TEXT PRIMARY KEY,
  source   TEXT NOT NULL,
  filename TEXT,
  at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  by       TEXT REFERENCES users (id),
  created  INTEGER NOT NULL DEFAULT 0,
  updated  INTEGER NOT NULL DEFAULT 0,
  skipped  INTEGER NOT NULL DEFAULT 0
);

CREATE TRIGGER import_batches_no_delete BEFORE DELETE ON import_batches
BEGIN SELECT RAISE(ABORT, 'El historial no se borra'); END;
