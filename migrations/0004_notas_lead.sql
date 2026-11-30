-- DBP Manager · 0004 · Notas del lead (funcional 13.7: la última nota de Scrappy
-- pasa a ser la primera nota del lead). Texto libre, editable en la ficha.
ALTER TABLE leads ADD COLUMN notes TEXT;
