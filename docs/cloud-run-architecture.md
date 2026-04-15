# Arquitectura objetivo

## Componentes

- `public/`: frontend estatico servido por Express.
- `src/server.js`: API HTTP y entrega de archivos estaticos.
- `src/db.js`: conexion PostgreSQL, esquema y seed inicial.
- `src/data/`: catalogo de menu y recompensas.
- `cloudbuild.yaml`: pipeline para construir imagen y desplegar a Cloud Run.
- `Dockerfile`: contenedor listo para Cloud Run.

## Flujo

1. El navegador carga `index.html`.
2. `public/app.js` consume la API `/api/...`.
3. Express valida sesion via cookie `cr_session`.
4. PostgreSQL persiste usuarios, pedidos, reservas y canjes.
5. Cloud Run sirve frontend y backend desde el mismo servicio.

## Modelo de datos

- `users`
- `sessions`
- `menu_items`
- `reward_redemptions`
- `orders`
- `order_items`
- `reservations`

## Reglas de negocio implementadas

- Login por email y password.
- Roles `admin` y `client`.
- Puntos: `1 punto por cada 10.000 COP`.
- Recompensas:
  - `discount`: porcentaje sobre subtotal.
  - `free_dessert`: descuenta el postre mas costoso presente en el pedido.
  - `free_main`: descuenta el principal mas costoso presente en el pedido.
- Domicilio:
  - `24.000 COP` por defecto.
  - `0 COP` si el subtotal despues de descuento es mayor o igual a `200.000 COP`.
- Reserva validada con fecha futura.

## Despliegue continuo recomendado

1. Crear instancia de Cloud SQL PostgreSQL.
2. Crear base y usuario de aplicacion.
3. Guardar `DATABASE_URL` como variable/secretos del servicio.
4. Crear repositorio Artifact Registry.
5. Configurar trigger de Cloud Build sobre `main`.
6. Cloud Build ejecuta `cloudbuild.yaml` y actualiza Cloud Run.

## Variables minimas

- `DATABASE_URL`
- `PORT`
- `AUTO_MIGRATE=true`
- `SEED_SAMPLE_DATA=true` solo en ambientes iniciales
