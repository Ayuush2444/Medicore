# Database outage

Incident ID `MC-I04`. Controlled exercise of the local synthetic stack.

## Reproduction

PostgreSQL was stopped while the API remained up. See the [simulation guide](incident-simulation-guide.md) for commands.

## Observed outcome

The original readiness probe could time out. After adding a connection timeout and mapping failures to HTTP 503, the probe returned HTTP 503 during outage and HTTP 200 after recovery. [Execution evidence](../../evidence/incidents/04-database.log)

## Follow-up

Keep the API readiness check tied to a bounded database query. Rerun the interruption drill after database pool or Docker network changes.

