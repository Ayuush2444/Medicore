# MediCore project status

MediCore runs as a local Docker Compose application with PostgreSQL, Express, Next.js, FastAPI, Redis and a PostgreSQL-backed notification worker. Synthetic seed records support demonstration of the seven roles. The project has source, documented setup, test suites and evidence for the 15 assessment areas.

The full assessment remains in progress. Review [the 15-assessment matrix](docs/assessment-matrix.md) and the [known limitations](docs/known-limitations.md) before presenting the project. Remaining priorities include a Redis-backed cache or queue, durable failed-notification handling, a live operational analytics view, full field-level API contracts, separate database roles, audit retention, and local TLS runtime verification.

## Verified implementation

- Local Docker build, migrations and service readiness
- Role sign-in and patient record isolation
- Concurrent PostgreSQL booking exclusion and idempotency
- Clinical workflow from check-in through encounter close and lab-result validation
- Staff provisioning and deactivation
- Session rotation and revocation, consent-gated FHIR access and audit logging
- CSV processing and synthetic analytics tests and benchmark
- Five incident drills covering unauthorized access, booking conflict, delayed notifications, database outage and incorrect laboratory record association
- Logical backup restored and compared in a separate local PostgreSQL database

See [the evidence index](docs/evidence-index.md) for captured reports, screenshots, API specifications, and incident logs. Use [the Windows installation guide](INSTALLATION.md) for setup.

## Latest execution

The Windows setup script completed. The full local pipeline passed all 13 steps. The final test reports count 47 passing checks across 6 Node unit tests, 12 Python tests, 20 live stack checks and 9 Playwright tests. Both dependency scanners reported zero known findings for the audited dependency sets. The evidence includes 12 browser screenshots, four FHIR API responses and five incident logs. Screen recordings are pending.

PostgreSQL, Redis, Express, Next.js and FastAPI reported healthy in Compose. The notification worker was running and passed the notification delivery check. Both migrations applied. The latest backup and restore comparison matched 10 users, 6 appointments and 3 laboratory results.

## Scope decisions

The project follows the user's local-only instructions for change review, CI and hosting. It uses PostgreSQL with parameterized SQL for direct control of the booking and data integrity constraints. The notification worker uses a transactional database outbox. Redis currently runs as a private service. GitHub, deployment, public hosting and global dependency installation were excluded from execution.

