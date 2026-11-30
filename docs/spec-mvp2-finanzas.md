# Spec corto de tablas · MVP-2 Finanzas

Estado: 2026-11-30. Qué hace cada pantalla y cada regla: sección 14 del documento funcional. Acá solo
las tablas, las reglas en código y las decisiones de construcción. Solo admin ve y edita Finanzas.

## Tablas (migración 0006)

| Tabla | Columnas clave | Notas |
| -- | -- | -- |
| `catalog_items` | kinds `income_category` y `expense_category` | Categorías del funcional 11. `retiros_dueno` es la clave fija de "Retiros del dueño" |
| `accounts` | id, name, currency (ARS o USD), opening_balance (centavos, puede ser negativo), opening_date, sort, disabled_at | Por defecto: Banco en pesos, Mercado Pago, Cuenta en dólares y Efectivo, en 0. El saldo inicial ya incluye todo lo anterior a su fecha |
| `transactions` | id, kind (income o expense), amount (centavos, > 0), currency, rate (pesos por dólar, solo USD), amount_ars (centavos), category_key, account_id, counterparty, lead_id (opcional), description, status (pending o settled), date, expected_date, settled_date, invoice_number, recurring_id, recurring_period (AAAA-MM), voided_at, void_reason | `date` es la fecha del movimiento; en un ingreso facturado, la fecha de la factura. Único (recurring_id, recurring_period) |
| `recurring_transactions` | id, kind, amount, currency, category_key, account_id, counterparty, description, day_of_month (1 a 28), start_month, end_month, disabled_at | Plantilla mensual |

Ajustes nuevos en `settings`: `monotributo_cap` (centavos de pesos, tope anual de la categoría),
`cap_thresholds` (`{"yellow":80,"red":95}`) y `cap_months_warning` (3).

Nada se borra: un movimiento equivocado se **anula** con motivo (`voided_at`, `void_reason`) y queda en el
historial. Los anulados no cuentan en ninguna regla.

## Reglas (src/lib/finance, funciones puras con pruebas)

- Todo se suma en pesos con `amount_ars`, calculado al guardar con la cotización del movimiento (por
  defecto, la de referencia de Config).
- **Facturado:** ingresos con número de factura, por `date`. **Cobrado:** ingresos cobrados, por
  `settled_date`. **Egresos:** egresos pagados, por `settled_date`.
- **Resultado:** cobrado menos egresos, sin retiros del dueño (se muestran aparte).
- **Caja:** saldo inicial de cada cuenta más cobrados menos pagados con `settled_date` desde su
  `opening_date`. Las cuentas en dólares se pasan a pesos con la cotización de referencia.
- **Gasto mensual promedio:** egresos pagados de los últimos 3 meses completos, con retiros.
  **Runway:** caja / gasto mensual promedio.
- **Cobro vencido:** ingreso pendiente con `expected_date` anterior a hoy (igual para pagos).
- **Tope:** facturado de los últimos 12 meses / `monotributo_cap`. Verde < 80 %, amarillo hasta 95 %, rojo
  por encima. **Meses hasta el tope:** (tope − acumulado) / facturado promedio de los últimos 3 meses
  completos; menos de 3 entra en "Necesitan atención".
- **Proyección a 3 meses:** cobros y pagos pendientes por mes esperado, más los recurrentes que todavía no
  generaron su movimiento.

## Decisiones de construcción

- Los recurrentes generan el movimiento pendiente de cada mes **al abrir Finanzas** (inserción idempotente
  por el índice único). Sin Cron Trigger en el MVP-2.
- Importación por CSV: queda para después (opcional en el funcional).
- Las métricas de Finanzas se suman al catálogo fijo y solo se muestran a un admin, también en el Dash.
