CREATE TABLE usuarios (
  id BIGSERIAL PRIMARY KEY,
  username VARCHAR(80) NOT NULL UNIQUE,
  nombre VARCHAR(120) NOT NULL,
  email VARCHAR(160) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  rol VARCHAR(30) NOT NULL CHECK (rol IN ('admin', 'recepcionista', 'profesional', 'vista')),
  activo BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE profesionales (
  id BIGSERIAL PRIMARY KEY,
  usuario_id BIGINT REFERENCES usuarios(id),
  nombre VARCHAR(120) NOT NULL,
  matricula VARCHAR(60),
  especialidad VARCHAR(120),
  activo BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE pacientes (
  id BIGSERIAL PRIMARY KEY,
  nombre VARCHAR(120) NOT NULL,
  documento VARCHAR(40),
  telefono VARCHAR(40) NOT NULL,
  email VARCHAR(160),
  fecha_nacimiento DATE,
  genero VARCHAR(40),
  contacto_emergencia_nombre VARCHAR(120),
  contacto_emergencia_telefono VARCHAR(40),
  observaciones TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE servicios (
  id BIGSERIAL PRIMARY KEY,
  nombre VARCHAR(120) NOT NULL UNIQUE,
  categoria VARCHAR(80) NOT NULL,
  duracion_minutos INTEGER NOT NULL CHECK (duracion_minutos > 0),
  precio NUMERIC(10, 2) NOT NULL CHECK (precio >= 0),
  descripcion TEXT,
  requiere_historia_clinica BOOLEAN NOT NULL DEFAULT TRUE,
  activo BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE historias_clinicas (
  id BIGSERIAL PRIMARY KEY,
  paciente_id BIGINT NOT NULL UNIQUE REFERENCES pacientes(id) ON DELETE CASCADE,
  grupo_sanguineo VARCHAR(12),
  alergias TEXT,
  medicacion_actual TEXT,
  antecedentes_relevantes TEXT,
  contraindicaciones TEXT,
  consentimiento_firmado BOOLEAN NOT NULL DEFAULT FALSE,
  apto_tratamiento BOOLEAN NOT NULL DEFAULT TRUE,
  ultima_actualizacion TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE turnos (
  id BIGSERIAL PRIMARY KEY,
  paciente_id BIGINT NOT NULL REFERENCES pacientes(id),
  servicio_id BIGINT NOT NULL REFERENCES servicios(id),
  profesional_id BIGINT REFERENCES profesionales(id),
  fecha DATE NOT NULL,
  hora TIME NOT NULL,
  fecha_inicio TIMESTAMPTZ,
  fecha_fin TIMESTAMPTZ,
  estado VARCHAR(30) NOT NULL CHECK (estado IN ('Pendiente', 'Confirmado', 'Completado', 'Cancelado')),
  notas TEXT,
  created_by BIGINT REFERENCES usuarios(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_turnos_paciente_fecha ON turnos (paciente_id, fecha DESC);
CREATE INDEX idx_turnos_profesional_fecha ON turnos (profesional_id, fecha DESC);

CREATE TABLE evoluciones_clinicas (
  id BIGSERIAL PRIMARY KEY,
  historia_clinica_id BIGINT NOT NULL REFERENCES historias_clinicas(id) ON DELETE CASCADE,
  turno_id BIGINT REFERENCES turnos(id) ON DELETE SET NULL,
  profesional_id BIGINT REFERENCES profesionales(id),
  fecha_registro TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  motivo_consulta TEXT NOT NULL,
  evaluacion TEXT NOT NULL,
  indicaciones TEXT,
  observaciones_privadas TEXT,
  signos_vitales_json JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_evoluciones_historia_fecha ON evoluciones_clinicas (historia_clinica_id, fecha_registro DESC);
CREATE INDEX idx_evoluciones_turno ON evoluciones_clinicas (turno_id);
