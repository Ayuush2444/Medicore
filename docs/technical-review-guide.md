# Technical review

Sign in as a synthetic patient and submit an appointment within the seeded doctor's availability. Explain how the Next.js rewrite forwards the request, how the API checks the session and patient ownership, and how the transaction combines idempotency, scheduling constraints, audit history and notification enqueueing. Then review the parallel booking case and the consent-controlled FHIR test in the integration suite.

Inspect the incident and backup logs for runtime demonstrations. Check PROJECT_STATUS.md and the assessment matrix before representing any criterion as complete.

