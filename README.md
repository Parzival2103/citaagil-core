# Cita Ágil

Cita Ágil organiza reservas, clientes y pagos de salones, jardines y espacios de eventos. Una instalación es una empresa. Este repositorio es esa aplicación: Next.js, PostgreSQL y un worker.

## Requisitos

- Node.js 24 (`.nvmrc`)
- pnpm 12
- Docker, para PostgreSQL de desarrollo

## Arranque

```bash
cp .env.example .env
pnpm install
pnpm db:up
pnpm db:migrate
OPERATOR=tu-nombre pnpm cli create-owner --email tu@correo.local --name "Tu nombre" --password 'ContraseñaLarga123'
pnpm dev
```

La aplicación queda en http://localhost:3000. En otro proceso: `pnpm worker`.

## Documentación

- Toda la documentación, por audiencia: [docs/README.md](docs/README.md)
- Protocolo de trabajo: [AGENTS.md](AGENTS.md)
- Especificación: [docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md](docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md)
