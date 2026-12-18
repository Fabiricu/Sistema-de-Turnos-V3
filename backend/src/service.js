'use strict';

const crypto = require('node:crypto');
const { AppError } = require('./errors');
const {
  VALID_APPOINTMENT_STATES,
  validatePatient,
  validateAppointment,
  validateMedicalRecord,
  validateClinicalNote,
  validateService,
} = require('./validators');

class ClinicService {
  constructor(pool) {
    this.pool = pool;
  }

  async listPatients() {
    const { rows } = await this.pool.query(`
      SELECT
        p.id,
        p.nombre,
        p.documento,
        p.telefono,
        p.email,
        p.fecha_nacimiento AS "fechaNacimiento",
        p.genero,
        p.contacto_emergencia_nombre AS "contactoEmergenciaNombre",
        p.contacto_emergencia_telefono AS "contactoEmergenciaTelefono",
        p.observaciones,
        hc.id IS NOT NULL AS "hasMedicalRecord",
        hc.ultima_actualizacion AS "medicalRecordUpdatedAt",
        COUNT(t.id)::int AS "appointmentCount"
      FROM pacientes p
      LEFT JOIN historias_clinicas hc ON hc.paciente_id = p.id
      LEFT JOIN turnos t ON t.paciente_id = p.id
      GROUP BY p.id, hc.id
      ORDER BY p.nombre ASC
    `);

    return rows;
  }

  async authenticate(username, password) {
    if (!username || !password) {
      throw new AppError(400, 'Usuario y contraseña son obligatorios.');
    }

    const passwordHash = hashPassword(password);
    const { rows } = await this.pool.query(`
      SELECT id, username, nombre, rol
      FROM usuarios
      WHERE username = $1 AND password_hash = $2 AND activo = TRUE
      LIMIT 1
    `, [username, passwordHash]);

    const user = rows[0];
    if (!user) {
      throw new AppError(401, 'Credenciales invalidas.');
    }

    return {
      user: user.username,
      userId: user.id,
      nombre: user.nombre,
      rol: user.rol,
      avatar: user.nombre[0].toUpperCase(),
      loginAt: new Date().toISOString(),
    };
  }

  async getPatient(patientId) {
    const { rows } = await this.pool.query(`
      SELECT
        p.id,
        p.nombre,
        p.documento,
        p.telefono,
        p.email,
        p.fecha_nacimiento AS "fechaNacimiento",
        p.genero,
        p.contacto_emergencia_nombre AS "contactoEmergenciaNombre",
        p.contacto_emergencia_telefono AS "contactoEmergenciaTelefono",
        p.observaciones,
        hc.id IS NOT NULL AS "hasMedicalRecord",
        hc.ultima_actualizacion AS "medicalRecordUpdatedAt",
        (
          SELECT COUNT(*)::int
          FROM turnos t
          WHERE t.paciente_id = p.id
        ) AS "appointmentCount"
      FROM pacientes p
      LEFT JOIN historias_clinicas hc ON hc.paciente_id = p.id
      WHERE p.id = $1
      LIMIT 1
    `, [patientId]);

    const patient = rows[0];
    if (!patient) {
      throw new AppError(404, 'Paciente no encontrado.');
    }

    return patient;
  }

  async createPatient(payload) {
    const data = validatePatient(payload);
    const { rows } = await this.pool.query(`
      INSERT INTO pacientes (
        nombre, documento, telefono, email, fecha_nacimiento, genero,
        contacto_emergencia_nombre, contacto_emergencia_telefono, observaciones
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
      RETURNING id
    `, [
      data.nombre,
      data.documento || null,
      data.telefono,
      data.email || null,
      data.fechaNacimiento || null,
      data.genero || null,
      data.contactoEmergenciaNombre || null,
      data.contactoEmergenciaTelefono || null,
      data.observaciones || null,
    ]);

    return this.getPatient(rows[0].id);
  }

  async deletePatient(patientId) {
    await this.getPatient(patientId);

    const { rows } = await this.pool.query(
      'SELECT COUNT(*)::int AS count FROM turnos WHERE paciente_id = $1',
      [patientId],
    );

    if (rows[0].count > 0) {
      throw new AppError(409, 'No se puede eliminar el paciente porque tiene turnos asociados.');
    }

    await this.pool.query('DELETE FROM pacientes WHERE id = $1', [patientId]);
  }

  async listAppointments() {
    const { rows } = await this.pool.query(`
      SELECT
        t.id,
        t.paciente_id AS "patientId",
        t.servicio_id AS "serviceId",
        t.profesional_id AS "professionalId",
        t.fecha,
        to_char(t.hora, 'HH24:MI') AS hora,
        t.estado,
        t.notas,
        p.nombre AS "patientName",
        s.nombre AS "serviceName",
        s.categoria AS "serviceCategory",
        s.duracion_minutos AS duracion,
        s.precio,
        s.requiere_historia_clinica AS "requiresMedicalRecord",
        pr.nombre AS "professionalName",
        hc.id IS NOT NULL AS "hasMedicalRecord"
      FROM turnos t
      JOIN pacientes p ON p.id = t.paciente_id
      JOIN servicios s ON s.id = t.servicio_id
      LEFT JOIN profesionales pr ON pr.id = t.profesional_id
      LEFT JOIN historias_clinicas hc ON hc.paciente_id = p.id
      ORDER BY t.fecha DESC, t.hora DESC
    `);

    return rows;
  }

  async getAppointment(appointmentId) {
    const { rows } = await this.pool.query(`
      SELECT
        t.id,
        t.paciente_id AS "patientId",
        t.servicio_id AS "serviceId",
        t.profesional_id AS "professionalId",
        t.fecha,
        to_char(t.hora, 'HH24:MI') AS hora,
        t.estado,
        t.notas,
        p.nombre AS "patientName",
        s.nombre AS "serviceName",
        s.categoria AS "serviceCategory",
        s.duracion_minutos AS duracion,
        s.precio,
        s.requiere_historia_clinica AS "requiresMedicalRecord",
        pr.nombre AS "professionalName",
        hc.id IS NOT NULL AS "hasMedicalRecord"
      FROM turnos t
      JOIN pacientes p ON p.id = t.paciente_id
      JOIN servicios s ON s.id = t.servicio_id
      LEFT JOIN profesionales pr ON pr.id = t.profesional_id
      LEFT JOIN historias_clinicas hc ON hc.paciente_id = p.id
      WHERE t.id = $1
      LIMIT 1
    `, [appointmentId]);

    const appointment = rows[0];
    if (!appointment) {
      throw new AppError(404, 'Turno no encontrado.');
    }

    return appointment;
  }

  async createAppointment(payload) {
    const data = validateAppointment(payload);
    const client = await this.pool.connect();

    try {
      await client.query('BEGIN');
      await this.ensurePatientExists(data.patientId, client);
      const service = await this.ensureServiceExists(data.serviceId, client);
      await this.ensureProfessionalExists(data.professionalId, client);
      await this.ensureProfessionalSlotAvailable(data.professionalId, data.fecha, data.hora, null, client);

      if (service.requiereHistoriaClinica) {
        await this.ensureMedicalRecord(data.patientId, client);
      }

      const createdBy = null;
      const { rows } = await client.query(`
        INSERT INTO turnos (paciente_id, servicio_id, profesional_id, fecha, hora, estado, notas, created_by)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
        RETURNING id
      `, [
        data.patientId,
        data.serviceId,
        data.professionalId,
        data.fecha,
        data.hora,
        data.estado,
        data.notas || null,
        createdBy,
      ]);

      await client.query('COMMIT');
      return this.getAppointment(rows[0].id);
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async updateAppointment(appointmentId, payload) {
    await this.getAppointment(appointmentId);
    const data = validateAppointment(payload);
    const client = await this.pool.connect();

    try {
      await client.query('BEGIN');
      await this.ensurePatientExists(data.patientId, client);
      const service = await this.ensureServiceExists(data.serviceId, client);
      await this.ensureProfessionalExists(data.professionalId, client);
      await this.ensureProfessionalSlotAvailable(data.professionalId, data.fecha, data.hora, appointmentId, client);

      if (service.requiereHistoriaClinica) {
        await this.ensureMedicalRecord(data.patientId, client);
      }

      await client.query(`
        UPDATE turnos
        SET paciente_id = $1,
            servicio_id = $2,
            profesional_id = $3,
            fecha = $4,
            hora = $5,
            estado = $6,
            notas = $7,
            updated_at = NOW()
        WHERE id = $8
      `, [
        data.patientId,
        data.serviceId,
        data.professionalId,
        data.fecha,
        data.hora,
        data.estado,
        data.notas || null,
        appointmentId,
      ]);

      await client.query('COMMIT');
      return this.getAppointment(appointmentId);
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async updateAppointmentStatus(appointmentId, payload) {
    await this.getAppointment(appointmentId);
    const estado = payload && payload.estado;

    if (!estado) {
      throw new AppError(400, 'Estado es obligatorio.');
    }
    if (!VALID_APPOINTMENT_STATES.includes(estado)) {
      throw new AppError(400, 'Estado de turno invalido.');
    }

    await this.pool.query(`
      UPDATE turnos
      SET estado = $1, updated_at = NOW()
      WHERE id = $2
    `, [estado, appointmentId]);

    return this.getAppointment(appointmentId);
  }

  async deleteAppointment(appointmentId) {
    await this.getAppointment(appointmentId);
    await this.pool.query('DELETE FROM turnos WHERE id = $1', [appointmentId]);
  }

  async getMedicalRecord(patientId) {
    const patient = await this.getPatient(patientId);
    const record = await this.ensureMedicalRecord(patientId);
    const notes = await this.listClinicalNotes(patientId);
    return { patient, record, notes };
  }

  async upsertMedicalRecord(patientId, payload) {
    await this.getPatient(patientId);
    const data = validateMedicalRecord(payload);

    const { rows } = await this.pool.query(`
      INSERT INTO historias_clinicas (
        paciente_id, grupo_sanguineo, alergias, medicacion_actual,
        antecedentes_relevantes, contraindicaciones,
        consentimiento_firmado, apto_tratamiento, ultima_actualizacion
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,NOW())
      ON CONFLICT (paciente_id) DO UPDATE SET
        grupo_sanguineo = EXCLUDED.grupo_sanguineo,
        alergias = EXCLUDED.alergias,
        medicacion_actual = EXCLUDED.medicacion_actual,
        antecedentes_relevantes = EXCLUDED.antecedentes_relevantes,
        contraindicaciones = EXCLUDED.contraindicaciones,
        consentimiento_firmado = EXCLUDED.consentimiento_firmado,
        apto_tratamiento = EXCLUDED.apto_tratamiento,
        ultima_actualizacion = NOW(),
        updated_at = NOW()
      RETURNING
        id,
        paciente_id AS "patientId",
        grupo_sanguineo AS "grupoSanguineo",
        alergias,
        medicacion_actual AS "medicacionActual",
        antecedentes_relevantes AS "antecedentesRelevantes",
        contraindicaciones,
        consentimiento_firmado AS "consentimientoFirmado",
        apto_tratamiento AS "aptoTratamiento",
        ultima_actualizacion AS "ultimaActualizacion"
    `, [
      patientId,
      data.grupoSanguineo || null,
      data.alergias || null,
      data.medicacionActual || null,
      data.antecedentesRelevantes || null,
      data.contraindicaciones || null,
      data.consentimientoFirmado,
      data.aptoTratamiento,
    ]);

    return rows[0];
  }

  async listClinicalNotes(patientId) {
    const record = await this.ensureMedicalRecord(patientId);

    const { rows } = await this.pool.query(`
      SELECT
        ec.id,
        ec.historia_clinica_id AS "medicalRecordId",
        ec.turno_id AS "appointmentId",
        hc.paciente_id AS "patientId",
        ec.profesional_id AS "professionalId",
        ec.fecha_registro AS "fechaRegistro",
        ec.motivo_consulta AS "motivoConsulta",
        ec.evaluacion,
        ec.indicaciones,
        ec.observaciones_privadas AS "observacionesPrivadas",
        p.nombre AS "professionalName",
        t.id AS "appointment_id",
        t.paciente_id AS "appointment_patientId",
        t.servicio_id AS "appointment_serviceId",
        t.profesional_id AS "appointment_professionalId",
        t.fecha AS "appointment_fecha",
        to_char(t.hora, 'HH24:MI') AS "appointment_hora",
        t.estado AS "appointment_estado",
        t.notas AS "appointment_notas"
      FROM evoluciones_clinicas ec
      JOIN historias_clinicas hc ON hc.id = ec.historia_clinica_id
      LEFT JOIN profesionales p ON p.id = ec.profesional_id
      LEFT JOIN turnos t ON t.id = ec.turno_id
      WHERE ec.historia_clinica_id = $1
      ORDER BY ec.fecha_registro DESC
    `, [record.id]);

    return rows.map((row) => ({
      id: row.id,
      medicalRecordId: row.medicalRecordId,
      appointmentId: row.appointmentId,
      patientId: row.patientId,
      professionalId: row.professionalId,
      fechaRegistro: row.fechaRegistro,
      motivoConsulta: row.motivoConsulta,
      evaluacion: row.evaluacion,
      indicaciones: row.indicaciones,
      observacionesPrivadas: row.observacionesPrivadas,
      professionalName: row.professionalName,
      appointment: row.appointment_id ? {
        id: row.appointment_id,
        patientId: row.appointment_patientId,
        serviceId: row.appointment_serviceId,
        professionalId: row.appointment_professionalId,
        fecha: row.appointment_fecha,
        hora: row.appointment_hora,
        estado: row.appointment_estado,
        notas: row.appointment_notas,
      } : null,
    }));
  }

  async createClinicalNote(patientId, payload) {
    const data = validateClinicalNote(payload);
    const client = await this.pool.connect();

    try {
      await client.query('BEGIN');
      const record = await this.ensureMedicalRecord(patientId, client);
      await this.ensureProfessionalExists(data.professionalId, client);

      if (data.appointmentId) {
        const { rows } = await client.query(
          'SELECT paciente_id FROM turnos WHERE id = $1 LIMIT 1',
          [data.appointmentId],
        );
        if (!rows[0]) {
          throw new AppError(404, 'Turno no encontrado.');
        }
        if (rows[0].paciente_id !== patientId) {
          throw new AppError(400, 'El turno no pertenece al paciente indicado.');
        }
      }

      const { rows } = await client.query(`
        INSERT INTO evoluciones_clinicas (
          historia_clinica_id, turno_id, profesional_id, fecha_registro,
          motivo_consulta, evaluacion, indicaciones, observaciones_privadas
        )
        VALUES ($1,$2,$3,NOW(),$4,$5,$6,$7)
        RETURNING id
      `, [
        record.id,
        data.appointmentId,
        data.professionalId,
        data.motivoConsulta,
        data.evaluacion,
        data.indicaciones || null,
        data.observacionesPrivadas || null,
      ]);

      await client.query(
        'UPDATE historias_clinicas SET ultima_actualizacion = NOW(), updated_at = NOW() WHERE id = $1',
        [record.id],
      );

      await client.query('COMMIT');

      const notes = await this.listClinicalNotes(patientId);
      return notes.find((note) => note.id === rows[0].id);
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async listProfessionals() {
    const { rows } = await this.pool.query(`
      SELECT id, usuario_id AS "usuarioId", nombre, matricula, especialidad, activo
      FROM profesionales
      WHERE activo = TRUE
      ORDER BY nombre ASC
    `);

    return rows;
  }

  async listServices() {
    const { rows } = await this.pool.query(`
      SELECT
        id,
        nombre,
        categoria,
        duracion_minutos AS duracion,
        precio,
        descripcion,
        requiere_historia_clinica AS "requiereHistoriaClinica",
        activo
      FROM servicios
      WHERE activo = TRUE
      ORDER BY nombre ASC
    `);

    return rows;
  }

  async createService(payload) {
    const data = validateService(payload);
    if (!Number.isFinite(data.precio) || data.precio < 0) {
      throw new AppError(400, 'Precio debe ser un numero positivo.');
    }

    const { rows } = await this.pool.query(`
      INSERT INTO servicios (
        nombre, categoria, duracion_minutos, precio, descripcion, requiere_historia_clinica, activo
      ) VALUES ($1,$2,$3,$4,$5,$6,TRUE)
      RETURNING
        id,
        nombre,
        categoria,
        duracion_minutos AS duracion,
        precio,
        descripcion,
        requiere_historia_clinica AS "requiereHistoriaClinica",
        activo
    `, [
      data.nombre,
      data.categoria,
      data.duracion,
      data.precio,
      data.descripcion || null,
      data.requiereHistoriaClinica,
    ]).catch((error) => {
      if (error.code === '23505') {
        throw new AppError(409, 'Ya existe un servicio con ese nombre.');
      }
      throw error;
    });

    return rows[0];
  }

  async deleteService(serviceId) {
    await this.ensureServiceExists(serviceId);

    const { rows } = await this.pool.query(
      'SELECT COUNT(*)::int AS count FROM turnos WHERE servicio_id = $1',
      [serviceId],
    );

    if (rows[0].count > 0) {
      throw new AppError(409, 'No se puede eliminar el servicio porque tiene turnos asociados.');
    }

    await this.pool.query('DELETE FROM servicios WHERE id = $1', [serviceId]);
  }

  async ensureMedicalRecord(patientId, client = this.pool) {
    const existing = await client.query(`
      SELECT
        id,
        paciente_id AS "patientId",
        grupo_sanguineo AS "grupoSanguineo",
        alergias,
        medicacion_actual AS "medicacionActual",
        antecedentes_relevantes AS "antecedentesRelevantes",
        contraindicaciones,
        consentimiento_firmado AS "consentimientoFirmado",
        apto_tratamiento AS "aptoTratamiento",
        ultima_actualizacion AS "ultimaActualizacion"
      FROM historias_clinicas
      WHERE paciente_id = $1
      LIMIT 1
    `, [patientId]);

    if (existing.rows[0]) {
      return existing.rows[0];
    }

    const { rows } = await client.query(`
      INSERT INTO historias_clinicas (
        paciente_id, grupo_sanguineo, alergias, medicacion_actual,
        antecedentes_relevantes, contraindicaciones,
        consentimiento_firmado, apto_tratamiento, ultima_actualizacion
      )
      VALUES ($1,NULL,NULL,NULL,NULL,NULL,FALSE,TRUE,NOW())
      RETURNING
        id,
        paciente_id AS "patientId",
        grupo_sanguineo AS "grupoSanguineo",
        alergias,
        medicacion_actual AS "medicacionActual",
        antecedentes_relevantes AS "antecedentesRelevantes",
        contraindicaciones,
        consentimiento_firmado AS "consentimientoFirmado",
        apto_tratamiento AS "aptoTratamiento",
        ultima_actualizacion AS "ultimaActualizacion"
    `, [patientId]);

    return rows[0];
  }

  async ensurePatientExists(patientId, client = this.pool) {
    const { rows } = await client.query('SELECT id FROM pacientes WHERE id = $1 LIMIT 1', [patientId]);
    if (!rows[0]) {
      throw new AppError(404, 'Paciente no encontrado.');
    }
    return rows[0];
  }

  async ensureServiceExists(serviceId, client = this.pool) {
    const { rows } = await client.query(`
      SELECT id, requiere_historia_clinica AS "requiereHistoriaClinica"
      FROM servicios
      WHERE id = $1
      LIMIT 1
    `, [serviceId]);
    if (!rows[0]) {
      throw new AppError(404, 'Servicio no encontrado.');
    }
    return rows[0];
  }

  async ensureProfessionalExists(professionalId, client = this.pool) {
    const { rows } = await client.query('SELECT id FROM profesionales WHERE id = $1 LIMIT 1', [professionalId]);
    if (!rows[0]) {
      throw new AppError(404, 'Profesional no encontrado.');
    }
    return rows[0];
  }

  async ensureProfessionalSlotAvailable(professionalId, fecha, hora, ignoreAppointmentId = null, client = this.pool) {
    const params = [professionalId, fecha, hora];
    let sql = `
      SELECT id
      FROM turnos
      WHERE profesional_id = $1
        AND fecha = $2
        AND hora = $3
        AND estado <> 'Cancelado'
    `;

    if (ignoreAppointmentId) {
      params.push(ignoreAppointmentId);
      sql += ' AND id <> $4';
    }

    sql += ' LIMIT 1';
    const { rows } = await client.query(sql, params);
    if (rows[0]) {
      throw new AppError(409, 'El profesional ya tiene un turno asignado en ese horario.');
    }
  }
}

function hashPassword(password) {
  return crypto.createHash('sha256').update(password).digest('hex');
}

module.exports = { ClinicService };
