-- Reminders (ADR 0012): a device is a phone that turned reminders on, with no account. It is keyed
-- by the SHA-256 of a secret only the phone holds, and keeps its Web Push subscription and the
-- list of notifications the phone last sent. The sender's run removes a notification a day past
-- its time and a device that has not sent a list for 30 days.
CREATE TABLE reminder_devices (
  id TEXT PRIMARY KEY,
  endpoint TEXT NOT NULL,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  updated_at BIGINT NOT NULL
);

CREATE TABLE reminder_notifications (
  device_id TEXT NOT NULL REFERENCES reminder_devices (id) ON DELETE CASCADE,
  at BIGINT NOT NULL,
  tag TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  sent BOOLEAN NOT NULL,
  PRIMARY KEY (device_id, at, tag)
);

-- The sender's claim reads the unsent notifications by time across every device.
CREATE INDEX reminder_notifications_due ON reminder_notifications (sent, at);
CREATE INDEX reminder_devices_updated ON reminder_devices (updated_at);
