CREATE TABLE IF NOT EXISTS qr_attendance_tokens (
  id BIGSERIAL PRIMARY KEY,
  token VARCHAR(128) UNIQUE NOT NULL,
  action_type VARCHAR(20) NOT NULL CHECK (action_type IN ('check_in','check_out')),
  shift_type_id INT NOT NULL REFERENCES shift_types(id),
  schedule_date DATE NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by INT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS qr_attendance_logs (
  id BIGSERIAL PRIMARY KEY,
  token_id BIGINT REFERENCES qr_attendance_tokens(id) ON DELETE SET NULL,
  doctor_id INT REFERENCES doctors(id) ON DELETE SET NULL,
  action_type VARCHAR(20) CHECK (action_type IN ('check_in','check_out')),
  scan_time TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  status VARCHAR(20) NOT NULL CHECK (status IN ('success','failed')),
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_qr_tokens_active ON qr_attendance_tokens(schedule_date,is_active,expires_at);
CREATE INDEX IF NOT EXISTS idx_qr_logs_scan_time ON qr_attendance_logs(scan_time DESC);
