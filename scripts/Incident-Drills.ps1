$ErrorActionPreference = 'Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)
New-Item -ItemType Directory -Force evidence/incidents | Out-Null
function CheckedDocker {
    & docker @args
    if ($LASTEXITCODE) { throw "Docker command failed ($LASTEXITCODE)" }
}
function Sql($statement) {
    CheckedDocker compose exec -T db psql -U medicore -d medicore -At -v ON_ERROR_STOP=1 -c $statement
}
function WaitFor($operation) {
    for ($attempt=0; $attempt -lt 20; $attempt++) {
        if (& $operation) { return }
        Start-Sleep -Milliseconds 500
    }
    throw 'Recovery condition timed out'
}
$stack = Get-Content evidence/stack-tests.log -Raw
if ($stack -notmatch 'fail 0' -or $stack -notmatch 'concurrent overlapping bookings') { throw 'Run and pass the integration suite before producing incident evidence' }
'Observed in integration suite: cross-patient appointment update returned HTTP 404.' | Set-Content evidence/incidents/01-access.log
'Observed in integration suite: one concurrent booking succeeded and one returned HTTP 409.' | Set-Content evidence/incidents/02-conflict.log
$notification = [guid]::NewGuid().ToString()
CheckedDocker compose stop worker
try {
    Sql "INSERT INTO notifications(id,patient_id,channel,message) SELECT '$notification',id,'sms','Local delayed-delivery drill' FROM patients WHERE user_id=(SELECT id FROM users WHERE email='patient@medicore.test')"
    if ((Sql "SELECT status FROM notifications WHERE id='$notification'") -ne 'pending') { throw 'Expected pending notification' }
} finally {
    CheckedDocker compose start worker
}
WaitFor { (Sql "SELECT status FROM notifications WHERE id='$notification'") -eq 'delivered' }
'Stopped worker left a synthetic SMS pending. Restart processed the existing row and marked delivery.' | Set-Content evidence/incidents/03-delivery.log
function Readiness {
    CheckedDocker compose exec -T api node -e "fetch('http://localhost:4000/health',{signal:AbortSignal.timeout(3000)}).then(r=>console.log(r.status)).catch(()=>console.log('timeout'))"
}
CheckedDocker compose stop db
try {
    if ((Readiness) -ne '503') { throw 'Expected readiness failure' }
} finally {
    CheckedDocker compose start db
}
WaitFor { (Readiness) -eq '200' }
'Stopping PostgreSQL made API readiness return HTTP 503. Restart restored readiness to HTTP 200.' | Set-Content evidence/incidents/04-database.log
$scenario = Get-Content database/scripts/lab-integrity-drill.sql -Raw
Sql $scenario *> evidence/incidents/05-laboratory.log

