# CargoPrener

- `frontend/` — React site, served by nginx
- `backend/` — Go API and Postgres migrations

## Run it on any computer

You need [Docker Desktop](https://www.docker.com/products/docker-desktop/) (Windows, macOS) or Docker Engine with the Compose plugin (Linux). Nothing else: no Node, Go or Postgres install.

1. Get the code and create the settings file:

   ```bash
   git clone https://github.com/ranzai32/cargopreneur.git
   cd cargopreneur
   cp .env.example .env
   ```

   On Windows PowerShell, use `Copy-Item .env.example .env` instead of `cp`.

2. Open `.env` and replace the `replace-with-…` values with your own passwords and a long random `JWT_SECRET`. The password inside `DATABASE_URL` must match `POSTGRES_PASSWORD`.

3. Start everything (the first build takes a few minutes):

   ```bash
   docker compose up --build
   ```

4. Open http://localhost:8081. Log in as admin with `ADMIN_EMAIL` / `ADMIN_PASSWORD` from `.env`.

The API creates the database tables and demo data on first start. Postgres runs inside Docker, so you don't need pgAdmin. To look at the data:

```bash
docker compose exec postgres psql -U cargoprener -d cargoprener
```

### Open it from a phone or another computer

Devices on the same Wi-Fi can open `http://<this computer's IP>:8081`. Find the IP with `ipconfig` (Windows) or `ip addr` (Linux/macOS). The site calls the API on its own address under `/api`, so nothing else needs configuring. If it doesn't load, allow port 8081 through the computer's firewall.

### Everyday commands

| What | Command |
| --- | --- |
| Start | `docker compose up -d` |
| Start after pulling new code | `docker compose up -d --build` |
| See what's running | `docker compose ps -a` |
| Logs | `docker compose logs -f api` |
| Stop (keeps data) | `docker compose down` |
| Stop and erase the database and photos | `docker compose down -v` |

### Supplier accounts

No page creates supplier logins yet. Register a normal account, have the admin add the supplier on `/admin/suppliers`, then link them:

```bash
docker compose exec postgres psql -U cargoprener -d cargoprener -c "UPDATE users SET role='supplier', supplier_id=(SELECT id FROM suppliers WHERE name='Supplier name') WHERE email='you@example.com';"
```

Log out and back in. The supplier panel is at `/supplier`.

## Tests

- Backend: `cd backend && go test ./...`, with no database needed.
- End to end against the running stack: `node e2e/api-e2e.mjs` (Node 18+).
- Test cases and manual scenarios: [docs/TEST_CASES.md](docs/TEST_CASES.md) and [docs/USER_ADMIN_SCENARIOS.md](docs/USER_ADMIN_SCENARIOS.md).

## More

- API details and running the API without Docker: [backend/README.md](backend/README.md)
- Frontend development (`npm run dev`): [frontend/README.md](frontend/README.md)
- Demo mode without a backend: build the frontend with `VITE_USE_MOCKS=true`.
