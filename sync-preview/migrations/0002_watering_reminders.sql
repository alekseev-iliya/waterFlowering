CREATE TABLE IF NOT EXISTS watering_reminders (
  day TEXT NOT NULL,
  chat_id TEXT NOT NULL,
  PRIMARY KEY (day, chat_id)
);
