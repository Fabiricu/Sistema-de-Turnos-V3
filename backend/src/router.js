'use strict';

const { AppError } = require('./errors');
const { readJsonBody, sendJson, sendNoContent, parseId } = require('./http');

function createRouter(service, tokenAuth) {
  return async function route(req, res) {
    const url = new URL(req.url, 'http://localhost');
    const { pathname } = url;

    try {
      if (req.method === 'GET' && pathname === '/api/health') {
        return sendJson(res, 200, {
          status: 'ok',
          service: 'serenova-api',
          timestamp: new Date().toISOString(),
        });
      }

      if (req.method === 'POST' && pathname === '/api/auth/login') {
        const payload = await readJsonBody(req);
        const session = service.authenticate(payload.username, payload.password);
        const token = tokenAuth.sign({
          sub: session.userId,
          user: session.user,
          rol: session.rol,
          exp: Date.now() + 1000 * 60 * 60 * 12,
        });
        return sendJson(res, 200, { ...session, token });
      }

      const authPayload = requireAuth(req, tokenAuth);
      req.auth = authPayload;

      if (req.method === 'GET' && pathname === '/api/pacientes') {
        requireRole(req, ['admin', 'recepcionista', 'vista']);
        return sendJson(res, 200, await service.listPatients());
      }

      if (req.method === 'POST' && pathname === '/api/pacientes') {
        requireRole(req, ['admin', 'recepcionista']);
        const payload = await readJsonBody(req);
        const patient = await service.createPatient(payload);
        return sendJson(res, 201, patient);
      }

      const patientMatch = pathname.match(/^\/api\/pacientes\/(\d+)$/);
      if (req.method === 'GET' && patientMatch) {
        requireRole(req, ['admin', 'recepcionista', 'vista']);
        return sendJson(res, 200, await service.getPatient(parseId(patientMatch[1], 'patientId')));
      }
      if (req.method === 'DELETE' && patientMatch) {
        requireRole(req, ['admin']);
        await service.deletePatient(parseId(patientMatch[1], 'patientId'));
        return sendNoContent(res);
      }

      const patientRecordMatch = pathname.match(/^\/api\/pacientes\/(\d+)\/historia-clinica$/);
      if (req.method === 'GET' && patientRecordMatch) {
        requireRole(req, ['admin', 'recepcionista', 'vista']);
        return sendJson(res, 200, await service.getMedicalRecord(parseId(patientRecordMatch[1], 'patientId')));
      }
      if (req.method === 'PUT' && patientRecordMatch) {
        requireRole(req, ['admin', 'recepcionista']);
        const payload = await readJsonBody(req);
        const record = await service.upsertMedicalRecord(parseId(patientRecordMatch[1], 'patientId'), payload);
        return sendJson(res, 200, record);
      }

      const patientNotesMatch = pathname.match(/^\/api\/pacientes\/(\d+)\/evoluciones$/);
      if (req.method === 'GET' && patientNotesMatch) {
        requireRole(req, ['admin', 'recepcionista', 'vista']);
        return sendJson(res, 200, await service.listClinicalNotes(parseId(patientNotesMatch[1], 'patientId')));
      }
      if (req.method === 'POST' && patientNotesMatch) {
        requireRole(req, ['admin', 'recepcionista']);
        const payload = await readJsonBody(req);
        const note = await service.createClinicalNote(parseId(patientNotesMatch[1], 'patientId'), payload);
        return sendJson(res, 201, note);
      }

      if (req.method === 'GET' && pathname === '/api/turnos') {
        requireRole(req, ['admin', 'recepcionista', 'vista']);
        return sendJson(res, 200, await service.listAppointments());
      }

      if (req.method === 'POST' && pathname === '/api/turnos') {
        requireRole(req, ['admin', 'recepcionista']);
        const payload = await readJsonBody(req);
        const appointment = await service.createAppointment(payload);
        return sendJson(res, 201, appointment);
      }

      const appointmentMatch = pathname.match(/^\/api\/turnos\/(\d+)$/);
      if (req.method === 'PUT' && appointmentMatch) {
        requireRole(req, ['admin', 'recepcionista']);
        const payload = await readJsonBody(req);
        const appointment = await service.updateAppointment(parseId(appointmentMatch[1], 'appointmentId'), payload);
        return sendJson(res, 200, appointment);
      }
      if (req.method === 'DELETE' && appointmentMatch) {
        requireRole(req, ['admin', 'recepcionista']);
        await service.deleteAppointment(parseId(appointmentMatch[1], 'appointmentId'));
        return sendNoContent(res);
      }

      const appointmentStatusMatch = pathname.match(/^\/api\/turnos\/(\d+)\/estado$/);
      if (req.method === 'PATCH' && appointmentStatusMatch) {
        requireRole(req, ['admin', 'recepcionista']);
        const payload = await readJsonBody(req);
        const appointment = await service.updateAppointmentStatus(parseId(appointmentStatusMatch[1], 'appointmentId'), payload);
        return sendJson(res, 200, appointment);
      }

      if (req.method === 'GET' && pathname === '/api/profesionales') {
        requireRole(req, ['admin', 'recepcionista', 'vista']);
        return sendJson(res, 200, await service.listProfessionals());
      }

      if (req.method === 'GET' && pathname === '/api/servicios') {
        requireRole(req, ['admin', 'recepcionista', 'vista']);
        return sendJson(res, 200, await service.listServices());
      }
      if (req.method === 'POST' && pathname === '/api/servicios') {
        requireRole(req, ['admin']);
        const payload = await readJsonBody(req);
        const created = await service.createService(payload);
        return sendJson(res, 201, created);
      }

      const serviceMatch = pathname.match(/^\/api\/servicios\/(\d+)$/);
      if (req.method === 'DELETE' && serviceMatch) {
        requireRole(req, ['admin']);
        await service.deleteService(parseId(serviceMatch[1], 'serviceId'));
        return sendNoContent(res);
      }

      throw new AppError(404, 'Ruta no encontrada.');
    } catch (error) {
      if (error instanceof AppError) {
        return sendJson(res, error.statusCode, {
          error: error.message,
          details: error.details || null,
        });
      }

      return sendJson(res, 500, {
        error: 'Error interno del servidor.',
        details: error.message,
      });
    }
  };
}

function requireAuth(req, tokenAuth) {
  const token = tokenAuth.getBearerToken(req);
  if (!token) {
    throw new AppError(401, 'Falta token de autenticacion.');
  }
  return tokenAuth.verify(token);
}

function requireRole(req, allowedRoles) {
  const userRole = req.auth?.rol;
  if (!userRole || !allowedRoles.includes(userRole)) {
    throw new AppError(403, 'No tienes permisos para realizar esta accion.');
  }
}

module.exports = { createRouter };
