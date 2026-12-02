# Windows installation

1. Start Docker Desktop and run `docker info` to confirm engine access.
2. From the project root, run `powershell.exe -NoProfile -File .\scripts\Setup-Local.ps1` to provision the local Python and Node environments and generate local secrets.
3. Start the services with `docker compose up -d --build --wait`.
4. Apply synthetic seed data with `docker compose run --build --rm seed`.
5. Open the loopback addresses and sign in using the README account table.

Use `docker compose logs migrate api web analytics worker` to diagnose startup failures. Confirm that the workspace can access npm and PyPI when installation reports DNS errors. Check local port availability if port 3000 or 8000 is occupied.

Run FastAPI directly during development with `.venv/Scripts/python.exe -m uvicorn analytics.app:app --port 8000` after stopping the Compose analytics container. Prefer Compose for the Node API, frontend and worker because it keeps the database on a private network.


The commands use Windows PowerShell 5.1, which ships with Windows. If Compose already started successfully and the seed command reported that the synthetic accounts are ready, open the app and sign in. Host dependencies are needed for local development and test scripts.