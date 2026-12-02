# Delayed sandbox notification

Incident ID `MC-I03`. Controlled exercise of the local synthetic stack.

## Reproduction

The notification worker was stopped before a synthetic SMS was created. See the [simulation guide](incident-simulation-guide.md) for commands.

## Observed outcome

The notification stayed pending while the worker was stopped. Starting the worker processed the existing row and marked it delivered. [Execution evidence](../../evidence/incidents/03-delivery.log)

## Follow-up

Keep the notification row durable and make the sandbox status transition atomic. Monitor outstanding notification age when adding production-style observability.

