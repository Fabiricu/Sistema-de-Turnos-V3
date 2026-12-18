TRUNCATE TABLE evoluciones_clinicas, turnos, historias_clinicas, servicios, pacientes, profesionales, usuarios RESTART IDENTITY CASCADE;

INSERT INTO usuarios (id, username, nombre, email, password_hash, rol, activo)
VALUES
  (1, 'admin', 'Administrador', 'admin@serenova.local', '240be518fabd2724ddb6f04eeb1da5967448d7e831c08c8fa822809f74c720a9', 'admin', TRUE),
  (2, 'recepcion', 'Recepcionista', 'recepcion@serenova.local', '8fbb6046e02a07b9493330f1cb40fe9b0a52f1078d74792825505856dd97a8cc', 'recepcionista', TRUE),
  (3, 'vista', 'Solo Lectura', 'vista@serenova.local', 'fc5cb4f52de2416bb61151679667f93870186022bc750a38be3c21e326e54d65', 'vista', TRUE);

INSERT INTO profesionales (id, usuario_id, nombre, especialidad, activo)
VALUES
  (1, NULL, 'Valentina Torres', 'Masoterapeuta', TRUE),
  (2, NULL, 'Lucia Mendez', 'Cosmiatra', TRUE),
  (3, NULL, 'Sofia Rios', 'Estetica corporal', TRUE),
  (4, NULL, 'Carolina Vega', 'Hidroterapia', TRUE);

INSERT INTO pacientes (id, nombre, documento, telefono, email, fecha_nacimiento, observaciones)
VALUES
  (1, 'Maria Garcia', '28123456', '+54 11 1234-5678', 'maria@gmail.com', '1985-03-22', 'Alergia a la lavanda'),
  (2, 'Laura Fernandez', '30123456', '+54 11 2345-6789', 'laura@gmail.com', '1990-07-14', ''),
  (3, 'Ana Martinez', '26123456', '+54 11 3456-7890', 'ana@gmail.com', '1978-11-03', 'Prefiere musica suave');

INSERT INTO servicios (id, nombre, categoria, duracion_minutos, precio, descripcion, requiere_historia_clinica, activo)
VALUES
  (1, 'Masaje Relajante', 'Masajes', 60, 6500, 'Masaje de cuerpo completo con aceites esenciales de lavanda.', TRUE, TRUE),
  (2, 'Facial Hidratante', 'Faciales', 45, 5200, 'Limpieza profunda e hidratacion intensiva con acido hialuronico.', TRUE, TRUE),
  (3, 'Bano de Inmersion', 'Hidroterapia', 30, 3500, 'Bano relajante con sales y petalos.', TRUE, TRUE);

INSERT INTO historias_clinicas (
  id, paciente_id, grupo_sanguineo, alergias, medicacion_actual, antecedentes_relevantes,
  contraindicaciones, consentimiento_firmado, apto_tratamiento, ultima_actualizacion
)
VALUES
  (1, 1, 'A+', 'Lavanda', 'Ninguna', 'Piel sensible', 'Evitar aceites con lavanda', TRUE, TRUE, '2026-04-01T10:00:00Z'),
  (2, 2, '0+', '', 'Suplemento de hierro', 'Rosacea leve', 'Evitar exfoliantes fuertes', TRUE, TRUE, '2026-03-30T15:30:00Z');

INSERT INTO turnos (id, paciente_id, servicio_id, profesional_id, fecha, hora, estado, notas, created_by)
VALUES
  (1, 1, 1, 1, '2026-04-02', '09:00', 'Confirmado', 'Control post viaje.', 1),
  (2, 2, 2, 2, '2026-04-02', '11:00', 'Pendiente', '', 2),
  (3, 1, 3, 4, '2026-04-01', '16:00', 'Completado', 'Sesion completada sin incidentes.', 1);

INSERT INTO evoluciones_clinicas (
  id, historia_clinica_id, turno_id, profesional_id, fecha_registro, motivo_consulta, evaluacion,
  indicaciones, observaciones_privadas
)
VALUES
  (
    1, 1, 3, 4, '2026-04-01T16:45:00Z',
    'Sesion de relajacion e hidroterapia',
    'Buena tolerancia al tratamiento. Sin dolor ni irritacion.',
    'Hidratacion intensa durante 24 horas.',
    'Responder bien a presion moderada.'
  );

SELECT setval(pg_get_serial_sequence('usuarios', 'id'), COALESCE((SELECT MAX(id) FROM usuarios), 1), TRUE);
SELECT setval(pg_get_serial_sequence('profesionales', 'id'), COALESCE((SELECT MAX(id) FROM profesionales), 1), TRUE);
SELECT setval(pg_get_serial_sequence('pacientes', 'id'), COALESCE((SELECT MAX(id) FROM pacientes), 1), TRUE);
SELECT setval(pg_get_serial_sequence('servicios', 'id'), COALESCE((SELECT MAX(id) FROM servicios), 1), TRUE);
SELECT setval(pg_get_serial_sequence('historias_clinicas', 'id'), COALESCE((SELECT MAX(id) FROM historias_clinicas), 1), TRUE);
SELECT setval(pg_get_serial_sequence('turnos', 'id'), COALESCE((SELECT MAX(id) FROM turnos), 1), TRUE);
SELECT setval(pg_get_serial_sequence('evoluciones_clinicas', 'id'), COALESCE((SELECT MAX(id) FROM evoluciones_clinicas), 1), TRUE);
