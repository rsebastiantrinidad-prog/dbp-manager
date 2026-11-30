# Spec corto · MVP-3: Linear, PoM, Operaciones y Marketing

Estado: 2026-11-30. Qué hace cada pantalla: secciones 12, 15, 16 y 17 del documento funcional. Cómo se
integra: sección 12 del spec técnico. Acá van las tablas, la sincronización y las decisiones de construcción.

## Tablas (migración 0007)

| Tabla | Columnas clave | Notas |
| -- | -- | -- |
| `projects_cache` | id (Linear), name, url, vertical, kind (client o internal), status_type, status_name, target_date, progress, hash, synced_at, removed_at | Vertical y tipo salen de las etiquetas del proyecto (funcional 17). Sin etiqueta: "Sin clasificar" |
| `milestones_cache` | id, project_id, name, target_date, progress, sort, hash, synced_at, removed_at | Un hito es un entregable. Completo = avance del 100 % |
| `content_pieces_cache` | id, identifier, title, url, channel, format, pillar, state_type, planned_date, published_at, hash, synced_at, removed_at | Tareas del proyecto "Contenido". Canal, formato y pilar salen de las etiquetas |
| `piece_metrics` | id, piece_id, measured_on, impressions, reactions, comments, shares | Carga manual. Vale la última medición |
| `risks` | id, title, description, project_id, probability (1 a 3), impact (1 a 3), status (open, mitigated o closed), owner, mitigation, review_date, closed_reason | Nada se borra: un riesgo se cierra con motivo |
| `pom_sectors` | foco_id, name, vertical, weekly_goal | Asociación de los focos de PoM con verticales (Config) |
| `linear_sync_state` | key, last_sync_at, last_error, last_error_at, counts | Para mostrar "desactualizado desde" |

Ajustes: `deliverable_window_days` (14), `unmeasured_days` (7) y `channel_goals` (meta semanal de piezas por
canal: LinkedIn, Instagram, Web y Newsletter).

## Sincronización con Linear

- Una sola función de reconciliación: dos consultas GraphQL (proyectos con sus hitos del equipo, y las tareas
  del proyecto "Contenido") y escritura **solo de lo que cambió** (se compara un hash por fila). Lo que ya no
  viene queda con `removed_at` (nada se borra).
- La disparan tres cosas: el webhook firmado (`/api/linear/webhook`, verifica la firma HMAC y la frescura),
  un Cron Trigger diario y el botón "Sincronizar ahora" en Operaciones. Si hubo una sincronización hace menos
  de 30 segundos, el webhook no repite.
- Secrets del Worker: `LINEAR_API_KEY` y `LINEAR_WEBHOOK_SECRET`. Sin clave, Operaciones y Marketing muestran
  cómo configurarla y el resto sigue funcionando.
- Estados: el tipo de estado de Linear manda. Proyecto en curso = `started`. Pieza: backlog = Idea,
  unstarted = Planificada, started = En producción, completed = Publicada (fecha de publicación =
  `completedAt`), canceled = Cancelada.

## PoM (solo lectura)

- Binding `POM_DB` a `pom-db`. Un único módulo (`src/lib/db/pom.ts`) con `SELECT` fijos: focos del usuario
  y bloques por foco y por día, de la persona con el mismo mail que el dueño del manager.
- Bloque de foco = sesión no descartada ni interrumpida. Se cuenta por `pom_day`.
- Sin binding (desarrollo local o `mock`), el módulo devuelve vacío y la pantalla lo explica.

## Key Results automáticos

- Un KR automático elige una métrica del catálogo fijo y toma su valor actual; el avance se calcula como uno
  numérico (de inicial a meta).
