# Clinical schema

MediCore uses the PostgreSQL driver and explicit parameterized SQL. This preserves direct control over exclusion constraints, composite foreign keys, transaction isolation and row locks.

```mermaid
erDiagram
  ROLES ||--o{ USERS : categorizes
  USERS ||--o| PATIENTS : owns
  USERS ||--o| STAFF : employs
  USERS ||--o{ SESSIONS : authenticates
  DEPARTMENTS ||--o{ STAFF : groups
  PATIENTS ||--o{ APPOINTMENTS : books
  STAFF ||--o{ APPOINTMENTS : provides
  STAFF ||--o{ PROVIDER_SCHEDULES : defines
  APPOINTMENTS ||--o| ENCOUNTERS : starts
  ENCOUNTERS ||--o{ LAB_ORDERS : requests
  LAB_ORDERS ||--o| LAB_RESULTS : reports
  ENCOUNTERS ||--o{ DIAGNOSES : records
  ENCOUNTERS ||--o{ PRESCRIPTIONS : issues
  PATIENTS ||--o{ INVOICES : billed
  INVOICES ||--o| PAYMENTS : settles
  PATIENTS ||--o{ CONSENTS : grants
  PATIENTS ||--o{ NOTIFICATIONS : receives
```

The migration runs inside a transaction under an advisory lock and records its version after successful execution. Appointment exclusion constraints use half-open ranges so adjacent appointments can share a boundary. Foreign keys across encounter and lab records include patient identity. Take a verified backup before applying a future migration and rehearse restoration against a separate database.

