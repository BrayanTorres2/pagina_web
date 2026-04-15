# Corazon Roto Cloud Run

Aplicacion full-stack lista para desplegar en Cloud Run.

## Stack

- Frontend: HTML, CSS y JavaScript vanilla
- Backend: Node.js + Express
- Base de datos: PostgreSQL

## Variables

Revisa `.env.example`.

## Despliegue

1. Crea una base PostgreSQL o Cloud SQL.
2. Configura `DATABASE_URL`.
3. Crea un trigger de Cloud Build sobre `main`.
4. Usa `cloudbuild.yaml` para construir y desplegar en Cloud Run.

La documentacion detallada esta en `docs/`.
