-- Reminders (ADR 0012): a device is a phone that turned reminders on, with no account. It is keyed
-- by the SHA-256 of a secret only the phone holds, and keeps its Web Push subscription and the
-- list of notifications the phone last sent. The sender's run removes a notification a day past
-- its time, a device that has not sent a list for 30 days, and a device start a day old.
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
-- A subscription is one phone's: a device that sends one another device had takes it over.
CREATE UNIQUE INDEX reminder_devices_endpoint ON reminder_devices (endpoint);

-- Each new device, by the SHA-256 of the network that started it (client-ip.ts), so one network
-- can start only so many a day. It holds the address's hash, not the address: unsalted, an IPv4
-- hash can be reversed by trying every address, so it is removed after a day. `device` is the
-- device's id, so a phone that turns reminders off and on again is one start.
CREATE TABLE reminder_device_starts (
  network TEXT NOT NULL,
  device TEXT NOT NULL,
  at BIGINT NOT NULL
);

CREATE INDEX reminder_device_starts_network ON reminder_device_starts (network, at);
