-- DBP Manager · 0005 · Anonimización (funcional 13.8, Ley 25.326).
-- Un pedido de supresión vacía los datos personales del lead. El historial de
-- cambios guarda valores anteriores, así que se permite una sola edición:
-- vaciar old_value y new_value (y anotar el motivo). Nada más se puede cambiar.

DROP TRIGGER change_log_no_update;

CREATE TRIGGER change_log_no_update BEFORE UPDATE ON change_log
WHEN NOT (
  NEW.old_value IS NULL AND NEW.new_value IS NULL
  AND NEW.id = OLD.id AND NEW.entity = OLD.entity AND NEW.entity_id = OLD.entity_id
  AND NEW.field = OLD.field AND NEW.changed_at = OLD.changed_at
  AND coalesce(NEW.changed_by, '') = coalesce(OLD.changed_by, '')
)
BEGIN SELECT RAISE(ABORT, 'El historial no se edita (solo se puede vaciar al anonimizar)'); END;
