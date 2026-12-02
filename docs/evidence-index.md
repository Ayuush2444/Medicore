# Evidence index

Evidence is generated from the workspace's synthetic data and local processes.

| Artifact | What it records |
| --- | --- |
| [Node tests](../evidence/node-tests.log) | Appointment workflow unit tests |
| [Python tests](../evidence/python-tests.log) | CSV validation and analytics endpoint tests |
| [Stack tests](../evidence/stack-tests.log) | Live API role, privacy, consent and scheduling tests |
| [Browser tests](../evidence/browser-tests.log) | Playwright results for the seven role workspaces |
| [Role screenshots](../evidence/screenshots) | Playwright captures of rendered workflows |
| [Pipeline](../evidence/pipeline.json) | Type, lint, unit and Compose configuration checks |
| [npm audit](../evidence/npm-audit.json) | Registry dependency audit result |
| [Python audit](../evidence/python-audit.json) | Dependency scan for declared Python requirements |
| [Docker startup](../evidence/docker-startup.log) | Local Compose build and startup log |
| [Container status](../evidence/container-status.log) | Running services and migration exit status |
| [Backup verification](../evidence/backup-restore.log) | Source and restored database row-count comparison |
| [Analytics reports](../evidence/analytics) | Cleaned CSV files and validation summaries |
| [Analytics benchmark](../evidence/analytics/benchmark.json) | Single-run CSV processing and five in-process analytics timings for 10,000 rows |
| [FHIR exports](../evidence/fhir) | Four responses from the local FHIR API |
| [OpenAPI and Swagger](http://127.0.0.1:3000/api/v1/docs/index.html) | Running API reference |
| [Incident logs](../evidence/incidents) | Evidence from controlled failure drills |

See [project status](../PROJECT_STATUS.md) for actual verification outcomes.

