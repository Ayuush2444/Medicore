# Unauthorized appointment access

Incident ID `MC-I01`. Controlled exercise of the local synthetic stack.

## Reproduction

A synthetic patient submitted a cancellation for a different patient's appointment. See the [simulation guide](incident-simulation-guide.md) for commands.

## Observed outcome

The protected route evaluated the appointment against the caller's patient ID and returned HTTP 404. [Execution evidence](../../evidence/incidents/01-access.log)

## Follow-up

Keep ownership predicates on every patient mutation. The integration test exercises the denial through HTTP with two separate sessions.

