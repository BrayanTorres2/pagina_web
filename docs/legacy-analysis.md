# Analisis del legacy

## Tecnologia actual

- App React + Vite dentro de `legacy/corazonroto-main`.
- UI basada en componentes visuales, pero con persistencia simulada.
- Autenticacion, carrito y puntos manejados en cliente.

## Pantallas detectadas

- Inicio
- Menu
- Delivery / carrito / checkout / factura
- Reservas
- Login
- Perfil
  - Cliente
  - Admin

## Estados y reglas del negocio encontradas

### Autenticacion

- Existen dos roles: `admin` y `client`.
- El login usa usuarios mock hardcodeados.
- La sesion se guarda en `localStorage`.

### Menu

- El menu se filtra por categorias: `Todas`, `Entradas`, `Principales`, `Postres`, `Bebidas`.
- Los platos son un arreglo estatico con nombre, precio, categoria e imagen.

### Carrito y pedido

- El carrito vive solo en memoria del navegador.
- Permite agregar, quitar y ajustar cantidades.
- Existe una tarifa fija de domicilio de `24.000 COP`.
- El checkout captura nombre, telefono, direccion y notas.
- Al confirmar genera una factura visual simulada.

### Fidelizacion

- El cliente gana `1 punto por cada 10.000 COP`.
- Puede canjear recompensas:
  - 10% de descuento
  - Postre gratis
  - Plato principal gratis
- En el legacy solo el descuento afecta realmente el total.

### Reservas

- La reserva guarda nombre, telefono, email, fecha, hora, numero de personas y notas.
- La confirmacion se genera solo en UI, sin backend.

### Perfil cliente

- Muestra resumen, pedidos, reservas, favoritos y puntos.
- Los datos historicos son mock.

### Perfil admin

- Muestra KPIs, pedidos, reservas y configuracion.
- Todo el tablero es mock.

## Problemas detectados

- No hay persistencia real.
- No existe backend ni API.
- No hay base de datos.
- La facturacion es solo decorativa.
- El programa de puntos no es transaccional.
- Hay inconsistencias de localizacion y textos.
- El set de datos contiene errores de codificacion.

## Decision de reescritura

Se reimplementa la misma experiencia con:

- Frontend SPA en HTML/CSS/JavaScript.
- API Node/Express.
- PostgreSQL para usuarios, menu, pedidos, reservas y recompensas.
- Sesion basada en cookie segura.
- Estructura compatible con Cloud Run y Cloud SQL.
