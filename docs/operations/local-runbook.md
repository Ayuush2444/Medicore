# Local runbook

Start and seed the stack using INSTALLATION.md. Check `docker compose ps -a` after startup. The migration service should exit with code 0. PostgreSQL, API, Redis and analytics have readiness checks. Use `docker compose logs --tail 40 worker api` to investigate a failed API or delayed notification.

If orchestration is interrupted during an incident drill, restart affected services with `docker compose up -d`. Use the backup verification script to rehearse a logical restore into a disposable database. Stop services with `docker compose down`.


## Optional HTTPS profile

The optional Compose override binds the unprivileged reverse proxy on loopback port 8443. Add a locally issued localhost certificate and readable private key as `infrastructure/nginx/tls/localhost.crt` and `infrastructure/nginx/tls/localhost.key` before starting the proxy. Keep the key in the ignored TLS directory.

```powershell
docker compose -f docker-compose.yml -f compose.tls.yml config --quiet
docker compose -f docker-compose.yml -f compose.tls.yml up -d --wait
```

The override passed static Compose validation. TLS startup and browser certificate trust remain unverified.