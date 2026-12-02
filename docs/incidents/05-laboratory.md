# Laboratory result linked to the wrong patient

Incident ID `MC-I05`. Controlled exercise of the local synthetic stack.

## Reproduction

A rolled-back fixture attempted to attach a result for one synthetic patient to another patient's order. See the [simulation guide](incident-simulation-guide.md) for commands.

## Observed outcome

The composite foreign key rejected the mismatched patient. The matching insert succeeded inside the same drill, then the fixture rolled back. [Execution evidence](../../evidence/incidents/05-laboratory.log)

## Follow-up

Maintain the patient-bound composite foreign key and derive patient identity from the order in the API. Retain the integrity drill as a migration regression check.

