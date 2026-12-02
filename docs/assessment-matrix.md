# MediCore assessment matrix

Statuses are partial against the full brief. Verification evidence is listed in the evidence index. The local-only request replaces requirements in the handbook for GitHub submission and deployment.

| Assessment | Implemented | Verification evidence | Remaining work |
| --- | --- | --- | --- |
| 01 Role-based frontend | Role workspaces, live tables, appointment chart, booking and operational forms. | Browser sign-in and role rendering, booking form evidence. | Dedicated analytics views, broader interaction and failure coverage. |
| 02 Hospital backend APIs | Versioned, validated APIs for scheduling, demographics, clinical records, billing and auditing. | API integration suite and generated OpenAPI/Postman. | Administration settings and wider endpoint coverage. |
| 03 Clinical relational database | Two PostgreSQL migrations, relationships, unique constraints, exclusion constraints, seeds and ER diagram. | Migration and restore logs, parallel booking and lab association exercises. | Query performance profiling, fine-grained database roles and broader schema regression. |
| 04 Clinical data security | Scrypt, JWT sessions, rotating refresh tokens, revocation and scoped role, ownership and consent checks. | Role restrictions, cross-patient denial, consent and session regression tests. | Broader audit coverage, retention and hardened secret rotation. |
| 05 Python clinical data processing | Four synthetic CSV contracts with cleaning and validation reports. | Parameterized pytest cases and generated cleaned CSV/JSON. | More dataset profiles and sustained-load measurement. |
| 06 FastAPI clinical analytics | Seven validated operational metric endpoints and generated API specification. | HTTPX-backed tests and container readiness. | Connected operational analytics views and sustained-load measurement. |
| 07 Appointment and care workflow engine | Booking with availability, idempotency, overlap protection and controlled workflow transitions. | Workflow unit tests and concurrent live booking tests. | Additional workflow branches and conflict recovery. |
| 08 Healthcare interoperability | Local FHIR subset export and inbox, exchange consent and sandbox notification delivery. | FHIR consent and notification smoke tests. | Full FHIR profiles, upstream exchange, retry limits and failed-delivery handling. |
| 09 Docker healthcare environment | Compose for web, API, analytics, database, Redis, migration and notification worker. | Compose build, container status, Redis ping and readiness. | Redis-backed jobs/cache and further runtime configuration hardening. |
| 10 Git and clinical change review | Local simulated schema, privacy and recovery review examples. | Change-review records. | More defect records and formal reviewer sign-off. |
| 11 Healthcare CI/CD | Repeatable local test, type, lint and configuration pipeline. | Pipeline JSON and npm audit. | Integrate all scans, coverage and build checks into one pipeline. |
| 12 Privacy and workflow testing | Regression coverage of booking, clinical input, scope, consent, audit and revocation. | Node stack and workflow logs. | Expand negative scenarios, complete end-to-end clinical flows and collect coverage. |
| 13 Healthcare API documentation | OpenAPI JSON, Swagger UI, Postman collection and analytics API specification. | Loopback API document endpoints and generated files. | Full field-level request/response schemas and captured example responses. |
| 14 Secure hospital deployment | Loopback services, private data network, health checks, optional TLS proxy config, backup and recovery. | Restore log and local backup artifact. | Exercise TLS configuration and complete database role separation, audit retention and monitoring. |
| 15 Healthcare incident simulation | Controlled drills for five failure modes and reproducible procedure. | Incident logs and integration evidence. | Expand remediation evidence and run additional fault variants. |

