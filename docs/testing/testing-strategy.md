# Testing strategy

Run the static and unit checks with `powershell.exe -NoProfile -File .\scripts\Test-Local.ps1`. Run the Node stack integration suite after starting and seeding Compose. It covers authentication for seven roles, concurrent bookings, patient isolation, role restrictions, validation, FHIR exchange consent, auditing, notification delivery, refresh rotation and revocation. Run Playwright against the local web container using the README command.

