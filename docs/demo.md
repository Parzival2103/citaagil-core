# Local demo

## Credentials

| Field    | Value                 |
| -------- | --------------------- |
| Email    | `demo@citaagil.local` |
| Password | `DemoPass123!`        |
| Mode     | `APP_MODE=rehearsal`  |

Override with `DEMO_EMAIL` / `DEMO_PASSWORD` / `DEMO_NAME` in `.env` before `pnpm seed:demo`.

## Start

```bash
pnpm install
cp .env.demo .env
pnpm db:up
pnpm db:deploy
pnpm seed:demo
pnpm dev
```

Open http://localhost:3000 — you should land on `/login`, then the platform skeleton after sign-in.
