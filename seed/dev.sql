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
