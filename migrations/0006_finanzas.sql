-- DBP Manager · 0006 · Finanzas (MVP-2). Spec: docs/spec-mvp2-finanzas.md y
-- funcional 14. Finanzas de gestión, no contable. Nada se borra: un
-- movimiento equivocado se anula con motivo.

PRAGMA foreign_keys = ON;

-- Categorías (funcional 11). "retiros_dueno" es una clave fija: las reglas la
-- dejan fuera del resultado y la cuentan en el gasto mensual.
INSERT OR IGNORE INTO catalog_items (id, kind, key, label, sort) VALUES
  ('exp_impuestos',    'expense_category', 'impuestos',     'Impuestos y monotributo',     1),
  ('exp_herramientas', 'expense_category', 'herramientas',  'Herramientas y software',     2),
  ('exp_marketing',    'expense_category', 'marketing',     'Marketing y publicidad',      3),
  ('exp_honorarios',   'expense_category', 'honorarios',    'Honorarios y terceros',       4),
  ('exp_servicios',    'expense_category', 'servicios',     'Servicios',                   5),
  ('exp_capacitacion', 'expense_category', 'capacitacion',  'Capacitación',                6),
  ('exp_retiros',      'expense_category', 'retiros_dueno', 'Retiros del dueño',           7),
  ('exp_otros',        'expense_category', 'otros',         'Otros',                      99),
  ('inc_consultoria',  'income_category',  'consultoria',   'Consultoría',                 1),
  ('inc_proyectos',    'income_category',  'proyectos',     'Proyectos',                   2),
  ('inc_capacitaciones','income_category', 'capacitaciones','Capacitaciones y cursos',     3),
  ('inc_recurrentes',  'income_category',  'recurrentes',   'Recurrentes y mantenimiento', 4),
  ('inc_otros',        'income_category',  'otros',         'Otros',                      99);

CREATE TABLE accounts (
  id              TEXT PRIMARY KEY,
  name            TEXT NOT NULL CHECK (length(trim(name)) > 0),
  currency        TEXT NOT NULL CHECK (currency IN ('ARS', 'USD')),
  opening_balance INTEGER NOT NULL DEFAULT 0, -- centavos
  opening_date    TEXT NOT NULL CHECK (opening_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  sort            INTEGER NOT NULL DEFAULT 0,
  created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  created_by      TEXT REFERENCES users (id),
  updated_by      TEXT REFERENCES users (id),
  disabled_at     TEXT
);

CREATE TRIGGER accounts_no_delete BEFORE DELETE ON accounts
BEGIN SELECT RAISE(ABORT, 'Nada se borra: dar de baja con disabled_at'); END;

-- Cuentas por defecto en 0: el admin carga el saldo inicial y su fecha en Config.
INSERT OR IGNORE INTO accounts (id, name, currency, opening_balance, opening_date, sort) VALUES
  ('acc_banco_ars', 'Banco en pesos',    'ARS', 0, '2026-12-01', 1),
  ('acc_mp',        'Mercado Pago',      'ARS', 0, '2026-12-01', 2),
  ('acc_usd',       'Cuenta en dólares', 'USD', 0, '2026-12-01', 3),
  ('acc_efectivo',  'Efectivo',          'ARS', 0, '2026-12-01', 4);

CREATE TABLE recurring_transactions (
  id           TEXT PRIMARY KEY,
  kind         TEXT NOT NULL CHECK (kind IN ('income', 'expense')),
  amount       INTEGER NOT NULL CHECK (amount > 0),
  currency     TEXT NOT NULL CHECK (currency IN ('ARS', 'USD')),
  category_key TEXT NOT NULL,
  account_id   TEXT NOT NULL REFERENCES accounts (id),
  counterparty TEXT,
  description  TEXT NOT NULL CHECK (length(trim(description)) > 0),
  day_of_month INTEGER NOT NULL CHECK (day_of_month BETWEEN 1 AND 28),
  start_month  TEXT NOT NULL CHECK (start_month GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]'),
  end_month    TEXT CHECK (end_month IS NULL OR end_month GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]'),
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  created_by   TEXT REFERENCES users (id),
  updated_by   TEXT REFERENCES users (id),
  disabled_at  TEXT
);

CREATE TRIGGER recurring_no_delete BEFORE DELETE ON recurring_transactions
BEGIN SELECT RAISE(ABORT, 'Nada se borra: dar de baja con disabled_at'); END;

CREATE TABLE transactions (
  id               TEXT PRIMARY KEY,
  kind             TEXT NOT NULL CHECK (kind IN ('income', 'expense')),
  amount           INTEGER NOT NULL CHECK (amount > 0), -- centavos, en su moneda
  currency         TEXT NOT NULL CHECK (currency IN ('ARS', 'USD')),
  rate             REAL CHECK (rate IS NULL OR rate > 0), -- pesos por dólar (solo USD)
  amount_ars       INTEGER NOT NULL CHECK (amount_ars >= 0), -- centavos de pesos
  category_key     TEXT NOT NULL,
  account_id       TEXT NOT NULL REFERENCES accounts (id),
  counterparty     TEXT,
  lead_id          TEXT REFERENCES leads (id),
  description      TEXT,
  status           TEXT NOT NULL DEFAULT 'settled' CHECK (status IN ('pending', 'settled')),
  date             TEXT NOT NULL CHECK (date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  expected_date    TEXT CHECK (expected_date IS NULL OR expected_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  settled_date     TEXT CHECK (settled_date IS NULL OR settled_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  invoice_number   TEXT,
  recurring_id     TEXT REFERENCES recurring_transactions (id),
  recurring_period TEXT,
  voided_at        TEXT,
  void_reason      TEXT,
  created_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  created_by       TEXT REFERENCES users (id),
  updated_by       TEXT REFERENCES users (id),
  CHECK ((status = 'settled') = (settled_date IS NOT NULL)),
  CHECK (currency = 'ARS' OR rate IS NOT NULL),
  CHECK (voided_at IS NULL OR coalesce(trim(void_reason), '') <> ''),
  CHECK (kind = 'income' OR invoice_number IS NULL)
);

CREATE INDEX transactions_date_idx ON transactions (date);
CREATE INDEX transactions_settled_idx ON transactions (status, settled_date);
CREATE INDEX transactions_expected_idx ON transactions (status, expected_date);
CREATE INDEX transactions_account_idx ON transactions (account_id, settled_date);
CREATE UNIQUE INDEX transactions_recurring_idx ON transactions (recurring_id, recurring_period) WHERE recurring_id IS NOT NULL;

CREATE TRIGGER transactions_no_delete BEFORE DELETE ON transactions
BEGIN SELECT RAISE(ABORT, 'Nada se borra: anular con motivo'); END;

-- Ajustes de Finanzas. El tope lo carga el admin (no viene de ARCA).
INSERT OR IGNORE INTO settings (key, value) VALUES
  ('monotributo_cap', 'null'),
  ('cap_thresholds', '{"yellow":80,"red":95}'),
  ('cap_months_warning', '3');
