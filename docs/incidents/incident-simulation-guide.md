# Local incident simulation

Run the stack integration suite first. Then run `powershell.exe -NoProfile -File .\scripts\Incident-Drills.ps1` on the synthetic Compose stack. The script deliberately interrupts PostgreSQL and the notification worker and restores each in a `finally` block. Run the drills while the stack is idle.

| Incident | Cause exercised | Containment and recovery | Evidence |
| --- | --- | --- | --- |
| MC-I01 Unauthorized access | Patient presents another patient's appointment ID | Ownership predicate denies mutation with a generic unavailable response | 01-access.log and stack-tests.log |
| MC-I02 Booking conflict | Simultaneous requests overlap one provider's schedule | PostgreSQL commits one booking and rejects the other | 02-conflict.log and stack-tests.log |
| MC-I03 Delayed notification | Worker is stopped | Restart worker and verify it claims the existing row | 03-delivery.log |
| MC-I04 Database outage | PostgreSQL is stopped | Restart PostgreSQL and wait for readiness to recover | 04-database.log |
| MC-I05 Wrong patient association | Laboratory order and result reference different patients | Composite foreign key rejects the result. Transaction rolls back synthetic fixture changes. | 05-laboratory.log |

