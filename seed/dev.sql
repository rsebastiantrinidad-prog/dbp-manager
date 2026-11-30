-- Datos INVENTADOS para desarrollo local (nunca para la base real).
-- Fechas relativas a hoy. Se puede repetir sin duplicar.
-- Uso: npm run db:seed:local

INSERT OR IGNORE INTO leads (id, company, contact_name, origin_key, origin_detail, industry_key, stage_key, status, paused_until, lost_reason,
  value_amount, value_currency, next_action_date, next_action_text, last_interaction_at, created_at, created_by, updated_by) VALUES
  ('01DEVLEAD00000000000000001', 'Agro Demo SA (demo)',     'Lucía Ejemplo', 'referido', 'Derivado por un cliente', 'agro',     'propuesta',   'active', NULL, NULL, 250000000, 'ARS', date('now', '-3 hours', '-2 days'), 'Llamar por la propuesta', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-6 days'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-30 days'), 'owner', 'owner'),
  ('01DEVLEAD00000000000000002', 'Coaching Ficticio (demo)', NULL,            'linkedin', NULL,                       'coaching', 'reunion',     'active', NULL, NULL,    150000, 'USD', date('now', '-3 hours', '+1 days'), 'Reunión de diagnóstico', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-1 days'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-10 days'), 'owner', 'owner'),
  ('01DEVLEAD00000000000000003', 'Ferretería Inventada (demo)', NULL,         'scrappy',  'Lista Córdoba centro',     'otro',     'prospecto',   'active', NULL, NULL, NULL, NULL, NULL, NULL, NULL, strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-40 days'), 'owner', 'owner'),
  ('01DEVLEAD00000000000000004', NULL, 'Martín Ejemplo (demo)',               'instagram', NULL,                      NULL,       'contactado',  'active', NULL, NULL,  80000000, 'ARS', date('now', '-3 hours', '+3 days'), 'Mandar caso de éxito', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-2 days'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-3 days'), 'owner', 'owner'),
  ('01DEVLEAD00000000000000005', 'Estudio Muestra (demo)',  NULL,             'evento',   'Feria de pymes',           'otro',     'negociacion', 'active', NULL, NULL, 400000000, 'ARS', date('now', '-3 hours'), 'Cerrar alcance', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-4 days'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-25 days'), 'owner', 'owner'),
  ('01DEVLEAD00000000000000006', 'Comercio Ficticio (demo)', NULL,            'web',      NULL,                       'otro',     'contactado',  'paused', date('now', '-3 hours', '+20 days'), NULL, NULL, NULL, NULL, NULL, strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-20 days'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-35 days'), 'owner', 'owner'),
  ('01DEVLEAD00000000000000007', 'Cliente Ganado (demo)',   NULL,             'referido', NULL,                       'agro',     'ganado',      'won',    NULL, NULL, 300000000, 'ARS', NULL, NULL, strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-15 days'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-60 days'), 'owner', 'owner'),
  ('01DEVLEAD00000000000000008', 'Lead Perdido (demo)',     NULL,             'scrappy',  NULL,                       'otro',     'perdido',     'lost',   NULL, 'Sin presupuesto este año', NULL, NULL, NULL, NULL, strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-18 days'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-50 days'), 'owner', 'owner');

INSERT OR IGNORE INTO interactions (id, lead_id, at, type, summary, created_by, updated_by) VALUES
  ('01DEVINT000000000000000001', '01DEVLEAD00000000000000001', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-6 days'), 'proposal', 'Se envió la propuesta (demo).', 'owner', 'owner'),
  ('01DEVINT000000000000000002', '01DEVLEAD00000000000000002', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-1 days'), 'meeting', 'Primera reunión (demo).', 'owner', 'owner'),
  ('01DEVINT000000000000000003', '01DEVLEAD00000000000000004', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-2 days'), 'whatsapp', 'Respondió el mensaje (demo).', 'owner', 'owner'),
  ('01DEVINT000000000000000004', '01DEVLEAD00000000000000005', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-4 days'), 'call', 'Llamada de negociación (demo).', 'owner', 'owner');

INSERT OR IGNORE INTO lead_stage_history (id, lead_id, from_stage, to_stage, at, by) VALUES
  ('01DEVHIS000000000000000001', '01DEVLEAD00000000000000002', 'contactado', 'reunion', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-1 days'), 'owner'),
  ('01DEVHIS000000000000000002', '01DEVLEAD00000000000000001', 'reunion', 'propuesta', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-6 days'), 'owner'),
  ('01DEVHIS000000000000000003', '01DEVLEAD00000000000000001', 'contactado', 'reunion', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-12 days'), 'owner');

-- Finanzas (inventado). Saldos iniciales hace 6 meses y movimientos en esos meses.
UPDATE accounts SET opening_balance = 150000000, opening_date = date('now', '-3 hours', 'start of month', '-6 months') WHERE id = 'acc_banco_ars' AND opening_balance = 0;
UPDATE accounts SET opening_balance = 200000, opening_date = date('now', '-3 hours', 'start of month', '-6 months') WHERE id = 'acc_usd' AND opening_balance = 0;

INSERT OR IGNORE INTO transactions (id, kind, amount, currency, rate, amount_ars, category_key, account_id, counterparty, description, status, date, expected_date, settled_date, invoice_number, created_by, updated_by) VALUES
  ('01DEVTX0000000000000000001', 'income',  80000000, 'ARS', NULL, 80000000, 'consultoria', 'acc_banco_ars', 'Cliente Demo A (demo)', 'Consultoría mensual', 'settled', date('now','-3 hours','start of month','-5 months','+4 days'), NULL, date('now','-3 hours','start of month','-5 months','+10 days'), 'C-0001-00000001', 'owner', 'owner'),
  ('01DEVTX0000000000000000002', 'income',  95000000, 'ARS', NULL, 95000000, 'proyectos',   'acc_banco_ars', 'Cliente Demo B (demo)', 'Proyecto de automatización', 'settled', date('now','-3 hours','start of month','-3 months','+2 days'), NULL, date('now','-3 hours','start of month','-3 months','+15 days'), 'C-0001-00000002', 'owner', 'owner'),
  ('01DEVTX0000000000000000003', 'income', 120000000, 'ARS', NULL,120000000, 'consultoria', 'acc_mp',        'Cliente Demo A (demo)', 'Consultoría', 'settled', date('now','-3 hours','start of month','-1 months','+3 days'), NULL, date('now','-3 hours','start of month','-1 months','+8 days'), 'C-0001-00000003', 'owner', 'owner'),
  ('01DEVTX0000000000000000004', 'income',  60000000, 'ARS', NULL, 60000000, 'capacitaciones','acc_banco_ars','Cliente Demo C (demo)', 'Taller', 'pending', date('now','-3 hours','-20 days'), date('now','-3 hours','-5 days'), NULL, 'C-0001-00000004', 'owner', 'owner'),
  ('01DEVTX0000000000000000005', 'income',     50000, 'USD', 1200, 60000000, 'proyectos',   'acc_usd',       'Cliente Exterior (demo)', 'Desarrollo', 'pending', date('now','-3 hours','-2 days'), date('now','-3 hours','+12 days'), NULL, NULL, 'owner', 'owner'),
  ('01DEVTX0000000000000000006', 'expense',  4500000, 'ARS', NULL,  4500000, 'herramientas','acc_mp',        'Software Demo (demo)', 'Suscripciones', 'settled', date('now','-3 hours','start of month','-2 months','+5 days'), NULL, date('now','-3 hours','start of month','-2 months','+5 days'), NULL, 'owner', 'owner'),
  ('01DEVTX0000000000000000007', 'expense', 30000000, 'ARS', NULL, 30000000, 'retiros_dueno','acc_banco_ars', NULL, 'Retiro', 'settled', date('now','-3 hours','start of month','-1 months','+20 days'), NULL, date('now','-3 hours','start of month','-1 months','+20 days'), NULL, 'owner', 'owner'),
  ('01DEVTX0000000000000000008', 'expense', 12000000, 'ARS', NULL, 12000000, 'honorarios',  'acc_banco_ars', 'Diseñadora Demo (demo)', 'Diseño', 'settled', date('now','-3 hours','start of month','-3 months','+12 days'), NULL, date('now','-3 hours','start of month','-3 months','+12 days'), NULL, 'owner', 'owner');

INSERT OR IGNORE INTO recurring_transactions (id, kind, amount, currency, category_key, account_id, counterparty, description, day_of_month, start_month, created_by, updated_by) VALUES
  ('01DEVREC000000000000000001', 'expense', 3500000, 'ARS', 'impuestos', 'acc_banco_ars', 'ARCA', 'Monotributo (demo)', 20, strftime('%Y-%m', 'now', '-3 hours', 'start of month', '-2 months'), 'owner', 'owner');
