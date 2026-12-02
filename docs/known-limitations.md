# Known limitations

- Staff provisioning, activation and deactivation are available. Nurse assignment and schedule creation are API operations. User role editing and broader administrative settings remain pending.
- The dashboard lists live records and workflow actions. Dashboard analytics charts, coverage reports and several advanced administration screens are pending.
- Redis responds in Compose. Notifications currently use a PostgreSQL outbox. Persistent failed-job handling and a Redis-backed queue or cache are pending.
- FHIR uses a deliberately limited local R4 subset. Imports enter a staging inbox, and external validation, upstream exchange and retries are pending.
- Analytics accepts explicit synthetic payloads. The application has no live operational analytics dashboard. A local benchmark measures CSV processing and in-process API response times.
- The secure local environment still needs an HTTPS reverse proxy, separate database roles, audit retention, and broader monitoring.

