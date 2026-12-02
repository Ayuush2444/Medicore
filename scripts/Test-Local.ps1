param([switch]$Full)
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)
New-Item -ItemType Directory -Force evidence | Out-Null
$steps = [ordered]@{
    'node-tests' = { npm.cmd test }
    'typecheck' = { npm.cmd run typecheck }
    'python-tests' = { .venv/Scripts/python.exe -m pytest -q analytics/tests }
    'python-lint' = { .venv/Scripts/python.exe -m ruff check analytics }
    'python-format' = { .venv/Scripts/python.exe -m ruff format --check analytics }
    'compose-config' = { docker compose config --quiet }
}
if ($Full) {
    $steps['npm-audit'] = { npm.cmd --cache .npm-cache audit --json }
    $steps['python-audit'] = { .venv/Scripts/python.exe -m pip_audit -r requirements-dev.txt --progress-spinner off --format json }
    $steps['docker-build'] = { docker compose up -d --build --wait }
    $steps['synthetic-seed'] = { docker compose run --build --rm seed }
    $steps['migrations'] = { docker compose exec -T db psql -U medicore -d medicore -v ON_ERROR_STOP=1 -Atc 'SELECT version FROM schema_migrations ORDER BY version' }
    $steps['stack-tests'] = { node --env-file=.env --test tests/integration/stack.test.mjs }
    $steps['browser-tests'] = { node --env-file=.env node_modules/@playwright/test/cli.js test }
}
$report = foreach ($entry in $steps.GetEnumerator()) {
    & $entry.Value *> "evidence/$($entry.Key).log"
    [pscustomobject]@{ step=$entry.Key; exitCode=$LASTEXITCODE }
}
$report | ConvertTo-Json | Set-Content -Encoding utf8 evidence/pipeline.json
$report | Format-Table
if ($report.exitCode | Where-Object { $_ -ne 0 }) { exit 1 }

