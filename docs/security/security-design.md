# Application security

| Actor | Server policy |
| --- | --- |
| Patient | Own profile, appointments, released encounters, medication records, validated lab results, invoices, notifications and consent |
| Receptionist | Demographics, scheduling, appointments and waiting list |
| Doctor | Assigned patient workflows with active clinical consent |
| Nurse | Assigned patients with active clinical consent |
| Lab technician | Assigned laboratory orders with active clinical consent |
| Billing officer | Invoice and simulated payment operations |
| Administrator | Staff and department visibility, audit review, operational scheduling and FHIR inbox |

The API signs 10-minute access JWTs, checks the corresponding session row and current role on every protected request, rotates opaque refresh tokens, and revokes the session on logout. It stores scrypt password hashes and SHA-256 refresh-token digests. The browser holds tokens in React state. Login throttling is process-local. Mutation audit entries record actor, resource, action and request ID without request bodies.

The current installation uses local HTTP, a private Compose data network, and synthetic records. The database bootstrap role currently also serves the application. Audit retention, broader security testing and separate least-privilege database roles remain open.

