# MediCore

MediCore is a local hospital operations platform for the Project 03 educational assessment. The system uses synthetic accounts, appointment workflow, clinical records, simulated billing, and a notification sandbox.

## Start on Windows

Prerequisites are Node.js 24 with npm, Python 3.11, PowerShell, and a running Docker Desktop engine with Docker Compose. Edge is used for local browser tests.

```powershell
powershell.exe -NoProfile -File .\scripts\Setup-Local.ps1
docker compose up -d --build --wait
docker compose run --build --rm seed
docker compose ps
```

Open [MediCore](http://127.0.0.1:3000). Use an account from the table and the `DEMO_PASSWORD` value from the ignored local `.env` file.

| Role | Synthetic account |
| --- | --- |
| Patient | patient@medicore.test |
| Second patient | patient2@medicore.test |
| Receptionist | receptionist@medicore.test |
| Doctor | doctor@medicore.test |
| Nurse | nurse@medicore.test |
| Laboratory technician | lab@medicore.test |
| Billing officer | billing@medicore.test |
| Administrator | admin@medicore.test |

The migration service exits after applying the PostgreSQL schema. The seed service provisions accounts and upcoming provider availability. Node services and FastAPI run in separate non-root containers, and PostgreSQL and Redis have no published ports. Shut down the containers with `docker compose down`.

## API and analytics

- [Express Swagger](http://127.0.0.1:3000/api/v1/docs/index.html)
- [Express OpenAPI](http://127.0.0.1:3000/api/v1/openapi.json)
- [Postman collection](http://127.0.0.1:3000/api/v1/postman.json)
- [FastAPI Swagger](http://127.0.0.1:8000/docs)

## Run checks and capture evidence

```powershell
powershell.exe -NoProfile -File .\scripts\Test-Local.ps1
# Include scans, Compose and browser tests
powershell.exe -NoProfile -File .\scripts\Test-Local.ps1 -Full
node --env-file=.env --test tests/integration/stack.test.mjs
node --env-file=.env node_modules/@playwright/test/cli.js test
powershell.exe -NoProfile -File .\scripts\Backup-Verify.ps1
```

See [installation](INSTALLATION.md), the [assessment matrix](docs/assessment-matrix.md), [evidence index](docs/evidence-index.md), and [project status](PROJECT_STATUS.md).

