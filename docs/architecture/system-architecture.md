# System architecture

```mermaid
flowchart LR
  Browser -->|HTTP on loopback| Next[Next.js role workspace]
  Next -->|API rewrite with bearer token| Express[Express API]
  Express -->|Parameterized SQL and transactions| DB[(PostgreSQL)]
  Worker[Sandbox notification worker] -->|Claim queued rows| DB
  Analyst -->|Synthetic operational records| FastAPI
  Analyst -->|CSV files| Processor[pandas processor]
```

PostgreSQL is the source of truth for the application and session revocation. Analytics accepts explicit synthetic datasets and runs independently of the clinical datastore. Redis is provisioned privately in Compose. The first notification worker uses PostgreSQL row locks and an atomic status write so appointment creation and notification enqueueing commit together.

