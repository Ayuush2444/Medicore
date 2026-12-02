# Service communication

The browser talks to Next.js on loopback. Next.js rewrites versioned API requests to Express on the Compose web network. Express and the sandbox worker communicate with PostgreSQL on an internal network. The worker claims a small batch of queued notification rows with `SKIP LOCKED` and marks delivery atomically. The Python service accepts explicit synthetic datasets over its own loopback endpoint.

