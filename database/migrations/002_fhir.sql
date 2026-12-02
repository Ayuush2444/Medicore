CREATE TABLE fhir_inbox (
  resource_type text NOT NULL CHECK (resource_type IN ('Patient','Appointment','Encounter','Observation')),
  resource_id text NOT NULL,
  resource jsonb NOT NULL,
  imported_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (resource_type,resource_id)
);
