# Local change review

This simulated review records proposed changes and the checks reviewers would require before acceptance.

| Request | Review owners | Acceptance evidence | Disposition |
| --- | --- | --- | --- |
| MC-001 Prevent overlapping provider bookings | Database owner, application reviewer | Exclusion constraints and concurrent HTTP test | Candidate for approval after local test |
| MC-002 Require exchange consent for FHIR export | Privacy reviewer, application reviewer | Consent withdrawal blocks export and successful export is audited | Candidate for approval after local test |
| MC-003 Restore a synthetic backup into a separate database | Operations reviewer | Restore verification log and matching table counts | Candidate for approval after restore exercise |

For schema changes, record the previous and new invariants, lock impact, migration test, restore procedure and approval decision. For access changes, list roles, resource relationships, denial cases and required audit records. Any failed privacy or integrity check blocks simulated approval until it is resolved and rerun.

