CREATE TABLE IF NOT EXISTS plants (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  interval INTEGER NOT NULL CHECK (interval BETWEEN 1 AND 36500),
  last_watering TEXT NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0 CHECK (deleted IN (0, 1))
);

CREATE TABLE IF NOT EXISTS sync_ops (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  op_id TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL CHECK (kind IN ('add','interval','water','delete')),
  plant_id TEXT NOT NULL,
  name TEXT,
  interval INTEGER,
  last_watering TEXT
);

-- Applying an operation and recording its ID happen in the same transaction.
-- Retrying an already accepted ID never fires this trigger again.
CREATE TRIGGER IF NOT EXISTS apply_plant_op AFTER INSERT ON sync_ops
BEGIN
  INSERT INTO plants (id, name, interval, last_watering)
    SELECT NEW.plant_id, NEW.name, NEW.interval, NEW.last_watering
    WHERE NEW.kind = 'add'
    ON CONFLICT(id) DO NOTHING;
  UPDATE plants SET interval = NEW.interval
    WHERE NEW.kind = 'interval' AND id = NEW.plant_id AND deleted = 0;
  UPDATE plants SET last_watering = NEW.last_watering
    WHERE NEW.kind = 'water' AND id = NEW.plant_id AND deleted = 0
      AND NEW.last_watering > last_watering;
  UPDATE plants SET deleted = 1
    WHERE NEW.kind = 'delete' AND id = NEW.plant_id;
END;
