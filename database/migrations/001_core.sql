CREATE EXTENSION IF NOT EXISTS btree_gist;
CREATE TABLE roles (name text PRIMARY KEY);
INSERT INTO roles VALUES ('patient'),('receptionist'),('doctor'),('nurse'),('lab'),('billing'),('admin');
CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE CHECK (email = lower(email)),
  password_hash text NOT NULL,
  display_name text NOT NULL,
  role text NOT NULL REFERENCES roles,
  active boolean NOT NULL DEFAULT true
);
CREATE TABLE departments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  description text NOT NULL DEFAULT ''
);
CREATE TABLE staff (
  user_id uuid PRIMARY KEY REFERENCES users,
  department_id uuid NOT NULL REFERENCES departments
);
CREATE TABLE patients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid UNIQUE REFERENCES users,
  full_name text NOT NULL,
  birth_date date NOT NULL CHECK (birth_date <= CURRENT_DATE)
);
CREATE TABLE care_assignments (
  staff_id uuid NOT NULL REFERENCES staff,
  patient_id uuid NOT NULL REFERENCES patients,
  PRIMARY KEY (staff_id, patient_id)
);
CREATE TABLE provider_schedules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id uuid NOT NULL REFERENCES staff,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  CHECK (starts_at < ends_at),
  EXCLUDE USING gist (provider_id WITH =, tstzrange(starts_at,ends_at,'[)') WITH &&)
);
CREATE TABLE appointments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES patients,
  provider_id uuid NOT NULL REFERENCES staff,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'requested'
    CHECK (status IN ('requested','confirmed','checked_in','in_progress','completed','cancelled','no_show')),
  CHECK (ends_at - starts_at BETWEEN interval '5 minutes' AND interval '120 minutes'),
  UNIQUE (id, patient_id),
  EXCLUDE USING gist (provider_id WITH =, tstzrange(starts_at,ends_at,'[)') WITH &&)
    WHERE (status NOT IN ('cancelled','no_show')),
  EXCLUDE USING gist (patient_id WITH =, tstzrange(starts_at,ends_at,'[)') WITH &&)
    WHERE (status NOT IN ('cancelled','no_show'))
);
CREATE INDEX appointments_patient_start ON appointments (patient_id, starts_at DESC);
CREATE TABLE waiting_list (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES patients,
  provider_id uuid NOT NULL REFERENCES staff,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (patient_id, provider_id)
);
CREATE TABLE encounters (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id uuid NOT NULL UNIQUE,
  patient_id uuid NOT NULL,
  summary text NOT NULL,
  released boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed')),
  FOREIGN KEY (appointment_id,patient_id) REFERENCES appointments (id,patient_id),
  UNIQUE (id,patient_id)
);
CREATE TABLE diagnoses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  encounter_id uuid NOT NULL REFERENCES encounters,
  author_id uuid NOT NULL REFERENCES staff,
  code text NOT NULL,
  description text NOT NULL
);
CREATE TABLE nursing_observations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  encounter_id uuid NOT NULL REFERENCES encounters,
  author_id uuid NOT NULL REFERENCES staff,
  note text NOT NULL
);
CREATE TABLE prescriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  encounter_id uuid NOT NULL REFERENCES encounters,
  author_id uuid NOT NULL REFERENCES staff,
  medication text NOT NULL,
  instructions text NOT NULL,
  status text NOT NULL DEFAULT 'issued' CHECK (status IN ('issued','cancelled'))
);
CREATE TABLE lab_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  encounter_id uuid NOT NULL,
  patient_id uuid NOT NULL,
  technician_id uuid REFERENCES staff,
  test_code text NOT NULL,
  status text NOT NULL DEFAULT 'ordered' CHECK (status IN ('ordered','collected','reported','validated','cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (encounter_id,patient_id) REFERENCES encounters (id,patient_id),
  UNIQUE (id,patient_id)
);
CREATE TABLE lab_results (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL UNIQUE,
  patient_id uuid NOT NULL,
  value numeric NOT NULL,
  unit text NOT NULL CHECK (length(unit) > 0),
  reported_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (order_id,patient_id) REFERENCES lab_orders (id,patient_id)
);
CREATE TABLE invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES patients,
  description text NOT NULL,
  amount_cents integer NOT NULL CHECK (amount_cents > 0),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','paid','void'))
);
CREATE TABLE payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id uuid NOT NULL UNIQUE REFERENCES invoices,
  reference text NOT NULL UNIQUE,
  amount_cents integer NOT NULL CHECK (amount_cents > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE consents (
  patient_id uuid NOT NULL REFERENCES patients,
  scope text NOT NULL CHECK (scope IN ('clinical','exchange')),
  granted boolean NOT NULL,
  changed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (patient_id,scope)
);
CREATE TABLE audit_logs (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id uuid REFERENCES users,
  action text NOT NULL,
  resource text NOT NULL,
  resource_id uuid,
  request_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users,
  refresh_digest text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz
);
CREATE TABLE idempotency (
  actor_id uuid NOT NULL REFERENCES users,
  operation text NOT NULL,
  key text NOT NULL,
  fingerprint text NOT NULL,
  response jsonb,
  PRIMARY KEY (actor_id,operation,key)
);
CREATE TABLE notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES patients,
  appointment_id uuid REFERENCES appointments,
  channel text NOT NULL CHECK (channel IN ('email','sms')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','delivered','failed')),
  message text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX notifications_pending ON notifications (created_at) WHERE status = 'pending';
CREATE INDEX audit_created_at ON audit_logs (created_at);

