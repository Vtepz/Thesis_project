CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TYPE user_role AS ENUM ('admin','doctor');
CREATE TYPE user_status AS ENUM ('active','inactive');
CREATE TYPE schedule_status AS ENUM ('scheduled','completed','cancelled');
CREATE TYPE attendance_status AS ENUM ('present','late','absent','completed');
CREATE TYPE leave_status AS ENUM ('pending','approved','rejected');

CREATE TABLE users (
  id SERIAL PRIMARY KEY,
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(160) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role user_role NOT NULL DEFAULT 'doctor',
  status user_status NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE departments (
  id SERIAL PRIMARY KEY,
  department_name VARCHAR(100) UNIQUE NOT NULL,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE doctors (
  id SERIAL PRIMARY KEY,
  user_id INT UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  department_id INT REFERENCES departments(id) ON DELETE SET NULL,
  doctor_code VARCHAR(30) UNIQUE NOT NULL,
  specialization VARCHAR(120),
  phone VARCHAR(30),
  gender VARCHAR(20),
  address TEXT,
  date_of_birth DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE shift_types (
  id SERIAL PRIMARY KEY,
  shift_name VARCHAR(80) UNIQUE NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE shift_schedules (
  id SERIAL PRIMARY KEY,
  doctor_id INT NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
  shift_type_id INT NOT NULL REFERENCES shift_types(id),
  schedule_date DATE NOT NULL,
  status schedule_status NOT NULL DEFAULT 'scheduled',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(doctor_id, shift_type_id, schedule_date)
);

CREATE TABLE attendance (
  id SERIAL PRIMARY KEY,
  doctor_id INT NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
  shift_schedule_id INT UNIQUE NOT NULL REFERENCES shift_schedules(id) ON DELETE CASCADE,
  check_in_time TIMESTAMPTZ,
  check_out_time TIMESTAMPTZ,
  attendance_date DATE NOT NULL,
  status attendance_status NOT NULL,
  punctuality_status VARCHAR(20) NOT NULL DEFAULT 'on_time' CHECK (punctuality_status IN ('on_time','late')),
  work_status VARCHAR(20) NOT NULL DEFAULT 'checked_in' CHECK (work_status IN ('checked_in','completed')),
  minutes_late INT NOT NULL DEFAULT 0 CHECK (minutes_late >= 0),
  remarks TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE leave_requests (
  id SERIAL PRIMARY KEY,
  doctor_id INT NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
  leave_type VARCHAR(60) NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  reason TEXT NOT NULL,
  status leave_status NOT NULL DEFAULT 'pending',
  admin_comment TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK(end_date >= start_date)
);

CREATE TABLE notifications (
  id SERIAL PRIMARY KEY,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title VARCHAR(160) NOT NULL,
  message TEXT NOT NULL,
  notification_type VARCHAR(40) NOT NULL DEFAULT 'general',
  dedupe_key VARCHAR(180) UNIQUE,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE system_settings (
  id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  grace_period_minutes INT NOT NULL DEFAULT 15 CHECK (grace_period_minutes BETWEEN 0 AND 120),
  minimum_rest_hours INT NOT NULL DEFAULT 8 CHECK (minimum_rest_hours BETWEEN 0 AND 48),
  reminder_hours INT NOT NULL DEFAULT 12 CHECK (reminder_hours BETWEEN 1 AND 72),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE audit_logs (
  id BIGSERIAL PRIMARY KEY,
  actor_user_id INT REFERENCES users(id) ON DELETE SET NULL,
  action VARCHAR(80) NOT NULL,
  entity_type VARCHAR(60) NOT NULL,
  entity_id VARCHAR(60),
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO system_settings (id) VALUES (1);

CREATE TABLE qr_attendance_tokens (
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

CREATE TABLE qr_attendance_logs (
  id BIGSERIAL PRIMARY KEY,
  token_id BIGINT REFERENCES qr_attendance_tokens(id) ON DELETE SET NULL,
  doctor_id INT REFERENCES doctors(id) ON DELETE SET NULL,
  action_type VARCHAR(20) CHECK (action_type IN ('check_in','check_out')),
  scan_time TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  status VARCHAR(20) NOT NULL CHECK (status IN ('success','failed')),
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_schedules_date ON shift_schedules(schedule_date);
CREATE INDEX idx_attendance_date ON attendance(attendance_date);
CREATE INDEX idx_notifications_user ON notifications(user_id,is_read);
CREATE INDEX idx_audit_logs_created ON audit_logs(created_at DESC);
CREATE INDEX idx_qr_tokens_active ON qr_attendance_tokens(schedule_date,is_active,expires_at);
CREATE INDEX idx_qr_logs_scan_time ON qr_attendance_logs(scan_time DESC);
