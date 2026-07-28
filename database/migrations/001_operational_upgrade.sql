ALTER TABLE attendance ADD COLUMN IF NOT EXISTS punctuality_status VARCHAR(20);
ALTER TABLE attendance ADD COLUMN IF NOT EXISTS work_status VARCHAR(20);
ALTER TABLE attendance ADD COLUMN IF NOT EXISTS minutes_late INT;

UPDATE attendance SET punctuality_status=CASE WHEN status='late' THEN 'late' ELSE 'on_time' END
WHERE punctuality_status IS NULL;
UPDATE attendance SET work_status=CASE WHEN check_out_time IS NULL THEN 'checked_in' ELSE 'completed' END
WHERE work_status IS NULL;
UPDATE attendance SET minutes_late=0 WHERE minutes_late IS NULL;

ALTER TABLE attendance ALTER COLUMN punctuality_status SET DEFAULT 'on_time';
ALTER TABLE attendance ALTER COLUMN punctuality_status SET NOT NULL;
ALTER TABLE attendance ALTER COLUMN work_status SET DEFAULT 'checked_in';
ALTER TABLE attendance ALTER COLUMN work_status SET NOT NULL;
ALTER TABLE attendance ALTER COLUMN minutes_late SET DEFAULT 0;
ALTER TABLE attendance ALTER COLUMN minutes_late SET NOT NULL;

ALTER TABLE notifications ADD COLUMN IF NOT EXISTS notification_type VARCHAR(40) NOT NULL DEFAULT 'general';
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS dedupe_key VARCHAR(180);
CREATE UNIQUE INDEX IF NOT EXISTS idx_notifications_dedupe ON notifications(dedupe_key) WHERE dedupe_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS system_settings (
  id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  grace_period_minutes INT NOT NULL DEFAULT 15 CHECK (grace_period_minutes BETWEEN 0 AND 120),
  minimum_rest_hours INT NOT NULL DEFAULT 8 CHECK (minimum_rest_hours BETWEEN 0 AND 48),
  reminder_hours INT NOT NULL DEFAULT 12 CHECK (reminder_hours BETWEEN 1 AND 72),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
INSERT INTO system_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS audit_logs (
  id BIGSERIAL PRIMARY KEY,
  actor_user_id INT REFERENCES users(id) ON DELETE SET NULL,
  action VARCHAR(80) NOT NULL,
  entity_type VARCHAR(60) NOT NULL,
  entity_id VARCHAR(60),
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at DESC);
