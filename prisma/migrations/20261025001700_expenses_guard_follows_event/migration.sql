-- I-03: reprogramar cambia el salón del evento y la FK compuesta lo arrastra al gasto.
-- Ese cambio de venue_id se permite solo si el gasto es del evento y el salón nuevo
-- es el del evento. El resto de las columnas sigue prohibido; status solo POSTED → VOIDED.
CREATE OR REPLACE FUNCTION expenses_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF ROW(NEW.amount, NEW.category, NEW.method, NEW.spent_at, NEW.recorded_at, NEW.event_id, NEW.concept, NEW.supplier_name, NEW.note, NEW.by_id)
     IS DISTINCT FROM
     ROW(OLD.amount, OLD.category, OLD.method, OLD.spent_at, OLD.recorded_at, OLD.event_id, OLD.concept, OLD.supplier_name, OLD.note, OLD.by_id) THEN
    RAISE EXCEPTION 'I-03: un gasto no se edita; se anula' USING ERRCODE = 'P0001';
  END IF;
  IF NEW.venue_id IS DISTINCT FROM OLD.venue_id
     AND NOT (
       NEW.event_id IS NOT NULL
       AND EXISTS (
         SELECT 1 FROM events e
         WHERE e.id = NEW.event_id AND e.venue_id = NEW.venue_id
       )
     ) THEN
    RAISE EXCEPTION 'I-03: un gasto no se edita; se anula' USING ERRCODE = 'P0001';
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status AND NOT (OLD.status::text = 'POSTED' AND NEW.status::text = 'VOIDED') THEN
    RAISE EXCEPTION 'I-03: un gasto solo pasa de POSTED a VOIDED' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END $$;
