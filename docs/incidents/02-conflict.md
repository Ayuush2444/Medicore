# Concurrent provider booking

Incident ID `MC-I02`. Controlled exercise of the local synthetic stack.

## Reproduction

Two synthetic patients requested an identical slot at the same time. See the [simulation guide](incident-simulation-guide.md) for commands.

## Observed outcome

The PostgreSQL exclusion constraint let one transaction commit. The other request returned HTTP 409. [Execution evidence](../../evidence/incidents/02-conflict.log)

## Follow-up

Keep the availability and insert inside the transaction and retain the database exclusion constraint. The API test sends both requests concurrently.

