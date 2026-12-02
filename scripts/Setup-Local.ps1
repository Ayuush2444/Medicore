$ErrorActionPreference = 'Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)
if (!(Test-Path .env)) {
    $keys = @{ POSTGRES_PASSWORD=24; JWT_SECRET=48; DEMO_PASSWORD=15 }
    $values = foreach ($name in $keys.Keys) {
        $secret = node -e "process.stdout.write(require('node:crypto').randomBytes($($keys[$name])).toString('hex'))"
        if ($LASTEXITCODE) { throw "Secret generation failed" }
        "$name=$secret"
    }
    [IO.File]::WriteAllLines((Join-Path (Get-Location) '.env'), $values)
}
if (!(Test-Path .venv/Scripts/python.exe)) {
    python -m venv .venv
    if ($LASTEXITCODE) { throw "Virtual environment creation failed" }
}
.venv/Scripts/python.exe -m pip --no-cache-dir install -r requirements-dev.txt
if ($LASTEXITCODE) { throw "Python dependency installation failed" }
$env:SCARF_ANALYTICS = 'false'
npm.cmd --cache .npm-cache ci --ignore-scripts --no-fund --no-audit
if ($LASTEXITCODE) { throw "Node dependency installation failed" }

