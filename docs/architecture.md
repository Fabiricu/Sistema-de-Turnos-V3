# SERENOVA - Arquitectura propuesta

## Objetivo

Extender el sistema actual de gestion de turnos con un modulo de Historia Clinica que mantenga trazabilidad por paciente, relacione evoluciones con turnos y permita escalar desde un prototipo SPA a una aplicacion cliente-servidor.

## Problemas del estado actual

- La informacion vive solo en memoria dentro de `app.js`.
- No hay separacion entre capa de presentacion, negocio y persistencia.
- Los turnos no tienen trazabilidad clinica.
- No existe validacion centralizada ni manejo consistente de errores.

## Arquitectura propuesta

- `frontend`: SPA existente, ahora extendida con un modulo de Historia Clinica.
- `backend/src/server.js`: API HTTP simple.
- `backend/src/router.js`: ruteo REST.
- `backend/src/service.js`: reglas de negocio y orquestacion.
- `backend/src/validators.js`: validaciones de entrada.
- `backend/src/db.js`: conexion PostgreSQL mediante `pg`.
- `db/schema.sql`: esquema relacional de produccion.
- `db/seed.sql`: datos demo para poblar PostgreSQL.

## Integracion turnos-historia clinica

- Cada `paciente` tiene una `historia_clinica`.
- Cada `turno` referencia a un `paciente`, `servicio` y `profesional`.
- Cada `evolucion_clinica` puede vincularse a un `turno` completado o en seguimiento.
- Los servicios pueden marcar `requiere_historia_clinica = true`.
- Cuando se crea un turno para un servicio clinicamente sensible, el backend asegura que exista historia clinica para el paciente.

## Escalabilidad

- La persistencia se resuelve en PostgreSQL y la API queda estable para evolucionar la UI sin reescribir contratos.
- La historia clinica se divide entre datos persistentes del paciente y evoluciones transaccionales.
- Las rutas y validaciones quedan centralizadas, evitando logica duplicada en el frontend.
- La autenticacion queda desacoplada y la autorizacion por rol se resuelve en backend para evitar confiar solo en la UI.

## Roles y permisos

- `admin`: acceso total, incluyendo alta y baja de servicios y eliminacion de pacientes.
- `recepcionista`: gestion de turnos, pacientes, historias clinicas y evoluciones.
- `vista`: acceso de solo lectura a pacientes, turnos, servicios e historia clinica.

## Puesta en marcha

1. Crear la base PostgreSQL.
2. Ejecutar [schema.sql](C:/Users/PC/Desktop/Sistema%20de%20Gestion%20Turnos%20SPA/db/schema.sql).
3. Ejecutar [seed.sql](C:/Users/PC/Desktop/Sistema%20de%20Gestion%20Turnos%20SPA/db/seed.sql).
4. Definir `DATABASE_URL`.
5. Instalar dependencias con `npm install`.
6. Iniciar con `npm start`.

## Arranque rapido con Docker

1. Copiar [.env.example](C:/Users/PC/Desktop/Sistema%20de%20Gestion%20Turnos%20SPA/.env.example) a `.env`.
2. Ejecutar `npm install`.
3. Ejecutar `docker compose up -d`.
4. Verificar conexion con `npm run db:check`.
5. Iniciar la API con `npm start`.

Notas:
- [docker-compose.yml](C:/Users/PC/Desktop/Sistema%20de%20Gestion%20Turnos%20SPA/docker-compose.yml) monta [schema.sql](C:/Users/PC/Desktop/Sistema%20de%20Gestion%20Turnos%20SPA/db/schema.sql) y [seed.sql](C:/Users/PC/Desktop/Sistema%20de%20Gestion%20Turnos%20SPA/db/seed.sql) en el arranque inicial del contenedor PostgreSQL.
- Si el volumen `postgres_data` ya existia, los scripts de inicializacion no vuelven a correr automaticamente. En ese caso hay que recrear el volumen o ejecutar los SQL manualmente.
