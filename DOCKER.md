# Docker deployment

Docker runs the existing backend and frontend without replacing the application
architecture.

## Start

1. Create `backend/.env` from the existing environment example.
2. From the repository root run:

```bash
docker compose up --build
```

3. Open `http://localhost:3010`.

The API is available at `http://localhost:8010`. Backend data is stored in the
`softinza-data` Docker volume.

Both containers expose a health check. The frontend waits for the backend
health endpoint before starting, and can be inspected with:

```bash
docker compose ps
```

## Configuration

The frontend API URL is a build-time value. For a deployed server, build with:

```bash
NEXT_PUBLIC_API_BASE=https://api.example.com docker compose build frontend
```

Set the backend `FRONTEND_ORIGIN` to the actual frontend origin. Do not set
`ALLOW_PRIVATE_URLS=true` in production.

## Notes

- Monitoring still runs inside the backend process. Keep the backend container
  running continuously.
- Chromium is not installed by the backend image by default. Install the
  project's supported Playwright browser in a custom image before enabling deep
  browser checks in production.
- Use MongoDB for multi-instance or durable production persistence; the mounted
  file volume is intended for simple self-hosted deployments.
