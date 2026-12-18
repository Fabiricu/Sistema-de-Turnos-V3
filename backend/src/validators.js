'use strict';

const { AppError } = require('./errors');

const VALID_APPOINTMENT_STATES = ['Pendiente', 'Confirmado', 'Completado', 'Cancelado'];

function requiredString(value, label, max = 250) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new AppError(400, `${label} es obligatorio.`);
  }

  const normalized = value.trim();
  if (normalized.length > max) {
    throw new AppError(400, `${label} supera el maximo permitido de ${max} caracteres.`);
  }

  return normalized;
}

function optionalString(value, label, max = 2000) {
  if (value === undefined || value === null || value === '') {
    return '';
  }

  if (typeof value !== 'string') {
    throw new AppError(400, `${label} debe ser texto.`);
  }

  const normalized = value.trim();
  if (normalized.length > max) {
    throw new AppError(400, `${label} supera el maximo permitido de ${max} caracteres.`);
  }

  return normalized;
}

function optionalBoolean(value, fallback = false) {
  if (value === undefined || value === null || value === '') {
    return fallback;
  }
  return Boolean(value);
}

function positiveInteger(value, label) {
  const numeric = Number(value);
  if (!Number.isInteger(numeric) || numeric <= 0) {
    throw new AppError(400, `${label} debe ser un entero positivo.`);
  }
  return numeric;
}

function validatePatient(payload) {
  return {
    nombre: requiredString(payload.nombre, 'Nombre', 120),
    documento: optionalString(payload.documento, 'Documento', 40),
    telefono: requiredString(payload.telefono, 'Telefono', 40),
    email: optionalString(payload.email, 'Email', 160),
    fechaNacimiento: optionalString(payload.fechaNacimiento, 'Fecha de nacimiento', 20),
    genero: optionalString(payload.genero, 'Genero', 40),
    contactoEmergenciaNombre: optionalString(payload.contactoEmergenciaNombre, 'Contacto de emergencia', 120),
    contactoEmergenciaTelefono: optionalString(payload.contactoEmergenciaTelefono, 'Telefono de emergencia', 40),
    observaciones: optionalString(payload.observaciones, 'Observaciones', 1000),
  };
}

function validateAppointment(payload) {
  const estado = requiredString(payload.estado || 'Pendiente', 'Estado', 30);
  if (!VALID_APPOINTMENT_STATES.includes(estado)) {
    throw new AppError(400, 'Estado de turno invalido.');
  }

  return {
    patientId: positiveInteger(payload.patientId, 'Paciente'),
    serviceId: positiveInteger(payload.serviceId, 'Servicio'),
    professionalId: positiveInteger(payload.professionalId, 'Profesional'),
    fecha: requiredString(payload.fecha, 'Fecha', 20),
    hora: requiredString(payload.hora, 'Hora', 5),
    estado,
    notas: optionalString(payload.notas, 'Notas', 1000),
  };
}

function validateMedicalRecord(payload) {
  return {
    grupoSanguineo: optionalString(payload.grupoSanguineo, 'Grupo sanguineo', 12),
    alergias: optionalString(payload.alergias, 'Alergias', 1000),
    medicacionActual: optionalString(payload.medicacionActual, 'Medicacion actual', 1000),
    antecedentesRelevantes: optionalString(payload.antecedentesRelevantes, 'Antecedentes relevantes', 2000),
    contraindicaciones: optionalString(payload.contraindicaciones, 'Contraindicaciones', 2000),
    consentimientoFirmado: optionalBoolean(payload.consentimientoFirmado, false),
    aptoTratamiento: optionalBoolean(payload.aptoTratamiento, true),
  };
}

function validateClinicalNote(payload) {
  return {
    appointmentId: payload.appointmentId ? positiveInteger(payload.appointmentId, 'Turno') : null,
    professionalId: positiveInteger(payload.professionalId, 'Profesional'),
    motivoConsulta: requiredString(payload.motivoConsulta, 'Motivo de consulta', 1500),
    evaluacion: requiredString(payload.evaluacion, 'Evaluacion', 3000),
    indicaciones: optionalString(payload.indicaciones, 'Indicaciones', 2000),
    observacionesPrivadas: optionalString(payload.observacionesPrivadas, 'Observaciones privadas', 2000),
  };
}

function validateService(payload) {
  return {
    nombre: requiredString(payload.nombre, 'Nombre del servicio', 120),
    categoria: requiredString(payload.categoria, 'Categoria', 80),
    duracion: positiveInteger(payload.duracion ?? payload.duracionMinutos, 'Duracion'),
    precio: Number(payload.precio),
    descripcion: optionalString(payload.descripcion, 'Descripcion', 2000),
    requiereHistoriaClinica: optionalBoolean(payload.requiereHistoriaClinica, true),
  };
}

module.exports = {
  VALID_APPOINTMENT_STATES,
  validatePatient,
  validateAppointment,
  validateMedicalRecord,
  validateClinicalNote,
  validateService,
};
