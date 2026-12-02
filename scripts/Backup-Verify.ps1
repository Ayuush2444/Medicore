$ErrorActionPreference = 'Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)
New-Item -ItemType Directory -Force database/backups,evidence | Out-Null
$stamp = Get-Date -Format yyyyMMddHHmmssfff
$name = "restore_$stamp"
$remoteDump = "/tmp/medicore_$stamp.dump"
function CheckedDocker {
    & docker @args
    if ($LASTEXITCODE) { throw "Docker command failed ($LASTEXITCODE)" }
}
try {
    CheckedDocker compose exec -T db pg_dump -U medicore -Fc -f $remoteDump medicore
    CheckedDocker compose cp "db:$remoteDump" "database/backups/$stamp.dump"
    CheckedDocker compose exec -T db createdb -U medicore $name
    CheckedDocker compose exec -T db pg_restore -U medicore -d $name --exit-on-error $remoteDump
    $query = "SELECT 'users',count(*) FROM users UNION ALL SELECT 'appointments',count(*) FROM appointments UNION ALL SELECT 'lab_results',count(*) FROM lab_results ORDER BY 1"
    $source = CheckedDocker compose exec -T db psql -U medicore -d medicore -Atc $query
    $restored = CheckedDocker compose exec -T db psql -U medicore -d $name -Atc $query
    if (($source -join '|') -ne ($restored -join '|')) { throw 'Restore comparison failed' }
    @('Restore verification passed.','Matched source and restored counts:') + $restored |
        Set-Content evidence/backup-restore.log
    Get-Content evidence/backup-restore.log
} finally {
    docker compose exec -T db dropdb -U medicore --if-exists $name
    docker compose exec -T db rm -f $remoteDump
}
