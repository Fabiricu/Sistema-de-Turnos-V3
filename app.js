'use strict';

const AUTH = {
  getSession() {
    try {
      const raw = sessionStorage.getItem('serenova_session')
        || localStorage.getItem('serenova_session');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },

  protect() {
    const session = this.getSession();
    if (!session || !session.user) {
      window.location.replace('login.html');
      return null;
    }
    return session;
  },

  logout() {
    sessionStorage.removeItem('serenova_session');
    localStorage.removeItem('serenova_session');
    window.location.replace('login.html');
  },

  canWrite(session) {
    return session && session.rol !== 'vista';
  },
};

let SESSION = null;

let turnos = [];
let clientes = [];
let servicios = [];
let historiasClinicas = [];
let evolucionesClinicas = [];

let turnoIdCounter = 1;
let clienteIdCounter = 1;
let servicioIdCounter = 1;
let historiaIdCounter = 1;
let evolucionIdCounter = 1;

let turnoActualId = null;
let pendingDeleteId = null;
let pacienteHistoriaActualId = null;
let turnoEvolucionActualId = null;
let filteredTurnos = [];
let backendDisponible = false;

const POR_PAGINA = 8;
let paginaActual = 1;

let PROFESIONALES = [
  'Valentina Torres',
  'Lucia Mendez',
  'Sofia Rios',
  'Carolina Vega',
];
let profesionalesCatalogo = [];
const API_BASE_URL = `${window.location.protocol === 'file:' ? 'http://localhost:3000' : window.location.origin}/api`;

const seccionTitulos = {
  dashboard: 'Dashboard',
  'nuevo-turno': 'Nuevo Turno',
  turnos: 'Gestion de Turnos',
  clientes: 'Clientes',
  'historia-clinica': 'Historia Clinica',
  servicios: 'Servicios',
};

document.addEventListener('DOMContentLoaded', async () => {
  SESSION = AUTH.protect();
  if (!SESSION) {
    return;
  }

  renderUserUI(SESSION);
  aplicarPermisos(SESSION);
  setFechaHoy();
  mostrarFecha();
  crearOverlay();
  await inicializarDatos();
});

async function inicializarDatos() {
  try {
    await cargarDatosDesdeBackend();
    backendDisponible = true;
  } catch (error) {
    backendDisponible = false;
    cargarDemoData();
    console.error('No se pudo cargar desde backend. Se usa modo demo.', error);
    showToast('Backend no disponible. Se cargo el modo demo local.', 'warn');
  }

  renderProfessionalOptions();
  renderSelectClientes();
  renderSelectServicios();
  renderTablaClientes();
  renderGridServicios();
  renderTablaTurnos();
  renderHistoriaPacienteSelects();
  renderDashboard();
}

function renderUserUI(session) {
  const coloresRol = {
    admin: 'linear-gradient(135deg,#5e826d,#7a9e87)',
    recepcionista: 'linear-gradient(135deg,#a8864e,#c9a96e)',
    vista: 'linear-gradient(135deg,#c47e79,#d4a5a0)',
  };
  const labels = {
    admin: 'Administrador',
    recepcionista: 'Recepcionista',
    vista: 'Solo lectura',
  };
  const color = coloresRol[session.rol] || coloresRol.admin;
  const inicial = session.avatar || session.nombre[0].toUpperCase();

  ['sidebarAvatar', 'topbarAvatar'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) {
      el.textContent = inicial;
      el.style.background = color;
    }
  });

  ['sidebarNombre', 'topbarNombre'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) {
      el.textContent = session.nombre;
    }
  });

  ['sidebarRol', 'topbarRol'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) {
      el.textContent = labels[session.rol] || session.rol;
    }
  });
}

function aplicarPermisos(session) {
  if (AUTH.canWrite(session)) {
    return;
  }

  ['nuevo-turno'].forEach((sectionId) => {
    const link = document.querySelector(`[data-section="${sectionId}"]`);
    if (link) {
      link.style.opacity = '0.4';
      link.style.pointerEvents = 'none';
      link.title = 'Acceso restringido - Solo lectura';
    }
  });

  ['formTurno', 'formCliente', 'formServicio', 'formHistoriaClinica', 'formEvolucionClinica'].forEach((formId) => {
    const form = document.getElementById(formId);
    if (!form) {
      return;
    }

    form.querySelectorAll('input, textarea, select, button').forEach((node) => {
      if (node.type !== 'button' && node.type !== 'submit') {
        node.disabled = true;
      }
    });
  });
}

function cerrarSesion() {
  new bootstrap.Modal(document.getElementById('modalLogout')).show();
}

function confirmarLogout() {
  AUTH.logout();
}

function cargarDemoData() {
  servicios = [
    { id: sId(), nombre: 'Masaje Relajante', categoria: 'Masajes', duracion: 60, precio: 6500, descripcion: 'Masaje de cuerpo completo con aceites esenciales de lavanda.', requiereHistoriaClinica: true },
    { id: sId(), nombre: 'Masaje de Piedras', categoria: 'Masajes', duracion: 90, precio: 9800, descripcion: 'Termoterapia con piedras volcanicas para liberar tensiones profundas.', requiereHistoriaClinica: true },
    { id: sId(), nombre: 'Facial Hidratante', categoria: 'Faciales', duracion: 45, precio: 5200, descripcion: 'Limpieza profunda e hidratacion intensiva con acido hialuronico.', requiereHistoriaClinica: true },
    { id: sId(), nombre: 'Exfoliacion Corporal', categoria: 'Corporales', duracion: 60, precio: 7000, descripcion: 'Renovacion celular con sales marinas y aceite de argan.', requiereHistoriaClinica: true },
    { id: sId(), nombre: 'Aromaterapia', categoria: 'Aromaterapia', duracion: 60, precio: 5800, descripcion: 'Terapia de relajacion con aceites esenciales personalizados.', requiereHistoriaClinica: true },
    { id: sId(), nombre: 'Bano de Inmersion', categoria: 'Hidroterapia', duracion: 30, precio: 3500, descripcion: 'Bano relajante con sales del Himalaya y petalos de rosa.', requiereHistoriaClinica: true },
  ];

  clientes = [
    { id: cId(), nombre: 'Maria Garcia', telefono: '+54 11 1234-5678', email: 'maria@gmail.com', fechaNac: '1985-03-22', notas: 'Alergia a la lavanda' },
    { id: cId(), nombre: 'Laura Fernandez', telefono: '+54 11 2345-6789', email: 'laura@gmail.com', fechaNac: '1990-07-14', notas: '' },
    { id: cId(), nombre: 'Ana Martinez', telefono: '+54 11 3456-7890', email: 'ana@gmail.com', fechaNac: '1978-11-03', notas: 'Prefiere musica suave' },
    { id: cId(), nombre: 'Carla Lopez', telefono: '+54 11 4567-8901', email: 'carla@gmail.com', fechaNac: '1995-05-30', notas: '' },
    { id: cId(), nombre: 'Sofia Romero', telefono: '+54 11 5678-9012', email: 'sofia@gmail.com', fechaNac: '1988-09-17', notas: '' },
  ];

  historiasClinicas = [
    { id: hId(), clienteId: 1, grupoSanguineo: 'A+', alergias: 'Lavanda', medicacionActual: 'Ninguna', antecedentesRelevantes: 'Piel sensible en cambios de estacion.', contraindicaciones: 'Evitar aceites con lavanda y exfoliantes agresivos.', consentimientoFirmado: true, aptoTratamiento: true, ultimaActualizacion: new Date(Date.now() - 86400000).toISOString() },
    { id: hId(), clienteId: 2, grupoSanguineo: '0+', alergias: '', medicacionActual: 'Suplemento de hierro', antecedentesRelevantes: 'Rosacea leve.', contraindicaciones: 'Evitar vapor excesivo y productos muy abrasivos.', consentimientoFirmado: true, aptoTratamiento: true, ultimaActualizacion: new Date(Date.now() - 172800000).toISOString() },
  ];

  const hoy = new Date();
  const ayer = new Date(hoy);
  ayer.setDate(ayer.getDate() - 1);
  const manana = new Date(hoy);
  manana.setDate(manana.getDate() + 1);

  turnos = [
    mkTurno(1, 1, '09:00', toDateInput(hoy), 'Confirmado', 'Control de tension muscular.', 'Valentina Torres'),
    mkTurno(2, 2, '10:00', toDateInput(hoy), 'Pendiente', '', 'Lucia Mendez'),
    mkTurno(3, 3, '11:30', toDateInput(hoy), 'Confirmado', '', 'Sofia Rios'),
    mkTurno(4, 4, '14:00', toDateInput(hoy), 'Completado', '', 'Carolina Vega'),
    mkTurno(5, 1, '15:00', toDateInput(hoy), 'Cancelado', 'Cliente cancelo por viaje.', 'Valentina Torres'),
    mkTurno(2, 5, '09:30', toDateInput(ayer), 'Completado', '', 'Lucia Mendez'),
    mkTurno(3, 6, '11:00', toDateInput(ayer), 'Completado', '', 'Carolina Vega'),
    mkTurno(4, 2, '09:00', toDateInput(manana), 'Pendiente', '', 'Lucia Mendez'),
    mkTurno(1, 3, '12:00', toDateInput(manana), 'Confirmado', '', 'Sofia Rios'),
  ];

  evolucionesClinicas = [
    { id: eId(), historiaId: getHistoriaByClienteId(1).id, clienteId: 1, turnoId: turnos.find((turno) => turno.clienteId === 1 && turno.estado === 'Confirmado')?.id || null, profesional: 'Valentina Torres', fechaRegistro: new Date(Date.now() - 5400000).toISOString(), motivoConsulta: 'Tension muscular cervical y estres post viaje.', evaluacion: 'Buena respuesta al masaje, sin dolor a la palpacion, tolerancia adecuada.', indicaciones: 'Hidratacion y control en 7 dias.', observacionesPrivadas: 'Reducir intensidad en trapecio izquierdo.' },
    { id: eId(), historiaId: getHistoriaByClienteId(2).id, clienteId: 2, turnoId: null, profesional: 'Lucia Mendez', fechaRegistro: new Date(Date.now() - 108000000).toISOString(), motivoConsulta: 'Evaluacion previa para facial hidratante.', evaluacion: 'Rosacea leve. Conviene protocolo suave y sin fragancias.', indicaciones: 'No aplicar exfoliacion fuerte durante la primera sesion.', observacionesPrivadas: 'Seguimiento de tolerancia cutanea en 48 horas.' },
  ];
}

async function cargarDatosDesdeBackend() {
  const [pacientesApi, serviciosApi, turnosApi, profesionalesApi] = await Promise.all([
    apiRequest('/pacientes'),
    apiRequest('/servicios'),
    apiRequest('/turnos'),
    apiRequest('/profesionales'),
  ]);

  profesionalesCatalogo = profesionalesApi;
  PROFESIONALES = profesionalesApi.map((profesional) => profesional.nombre);
  clientes = pacientesApi.map(normalizePatient);
  servicios = serviciosApi.map(normalizeService);
  turnos = turnosApi.map(normalizeAppointment);
  historiasClinicas = [];
  evolucionesClinicas = [];

  await Promise.all(clientes.map((cliente) => sincronizarHistoriaClinicaCliente(cliente.id)));
  recalcularContadores();
}

async function sincronizarHistoriaClinicaCliente(clienteId) {
  const response = await apiRequest(`/pacientes/${clienteId}/historia-clinica`);
  const historia = normalizeMedicalRecord(response.record);
  const notas = Array.isArray(response.notes) ? response.notes.map(normalizeClinicalNote) : [];

  historiasClinicas = historiasClinicas.filter((item) => item.clienteId !== clienteId);
  historiasClinicas.push(historia);

  evolucionesClinicas = evolucionesClinicas.filter((item) => item.clienteId !== clienteId);
  evolucionesClinicas.push(...notas);
}

async function apiRequest(path, options = {}) {
  const token = SESSION?.token;
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
    ...options,
  });

  if (response.status === 401) {
    AUTH.logout();
    throw new Error('La sesion expiro. Inicia sesion nuevamente.');
  }
  if (response.status === 403) {
    const forbidden = await response.json();
    throw new Error(forbidden.error || 'No tienes permisos para realizar esta accion.');
  }

  if (response.status === 204) {
    return null;
  }

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Error al comunicarse con la API.');
  }

  return data;
}

function normalizePatient(patient) {
  return {
    id: patient.id,
    nombre: patient.nombre,
    telefono: patient.telefono || '',
    email: patient.email || '',
    fechaNac: patient.fechaNacimiento || patient.fechaNac || '',
    notas: patient.observaciones || patient.notas || '',
  };
}

function normalizeService(service) {
  return {
    id: service.id,
    nombre: service.nombre,
    categoria: service.categoria,
    duracion: Number(service.duracion ?? service.duracionMinutos ?? 0),
    precio: Number(service.precio ?? 0),
    descripcion: service.descripcion || '',
    requiereHistoriaClinica: service.requiereHistoriaClinica !== false,
  };
}

function normalizeAppointment(appointment) {
  const cliente = clientes.find((item) => item.id === Number(appointment.patientId ?? appointment.clienteId));
  const servicio = servicios.find((item) => item.id === Number(appointment.serviceId ?? appointment.servicioId));

  return {
    id: appointment.id,
    clienteId: Number(appointment.patientId ?? appointment.clienteId),
    clienteNombre: appointment.patientName || appointment.clienteNombre || cliente?.nombre || 'Paciente',
    servicioId: Number(appointment.serviceId ?? appointment.servicioId),
    servicioNombre: appointment.serviceName || appointment.servicioNombre || servicio?.nombre || 'Servicio',
    profesional: appointment.professionalName || appointment.profesional || getProfessionalNameById(appointment.professionalId),
    fecha: appointment.fecha,
    hora: String(appointment.hora || '').slice(0, 5),
    duracion: Number(appointment.duracion ?? servicio?.duracion ?? 0),
    precio: Number(appointment.precio ?? servicio?.precio ?? 0),
    estado: appointment.estado,
    notas: appointment.notas || '',
  };
}

function normalizeMedicalRecord(record) {
  return {
    id: record.id,
    clienteId: Number(record.patientId ?? record.clienteId),
    grupoSanguineo: record.grupoSanguineo || '',
    alergias: record.alergias || '',
    medicacionActual: record.medicacionActual || '',
    antecedentesRelevantes: record.antecedentesRelevantes || '',
    contraindicaciones: record.contraindicaciones || '',
    consentimientoFirmado: Boolean(record.consentimientoFirmado),
    aptoTratamiento: record.aptoTratamiento !== false,
    ultimaActualizacion: record.ultimaActualizacion || new Date().toISOString(),
  };
}

function normalizeClinicalNote(note) {
  return {
    id: note.id,
    historiaId: Number(note.medicalRecordId ?? note.historiaId),
    clienteId: Number(note.patientId ?? note.clienteId),
    turnoId: note.appointmentId ?? note.turnoId ?? null,
    profesional: note.professionalName || note.profesional || getProfessionalNameById(note.professionalId),
    fechaRegistro: note.fechaRegistro,
    motivoConsulta: note.motivoConsulta || '',
    evaluacion: note.evaluacion || '',
    indicaciones: note.indicaciones || '',
    observacionesPrivadas: note.observacionesPrivadas || '',
  };
}

function recalcularContadores() {
  turnoIdCounter = getNextCounter(turnos);
  clienteIdCounter = getNextCounter(clientes);
  servicioIdCounter = getNextCounter(servicios);
  historiaIdCounter = getNextCounter(historiasClinicas);
  evolucionIdCounter = getNextCounter(evolucionesClinicas);
}

function getNextCounter(collection) {
  return collection.reduce((max, item) => Math.max(max, Number(item.id) || 0), 0) + 1;
}

function getProfessionalIdByName(nombre) {
  return profesionalesCatalogo.find((profesional) => profesional.nombre === nombre)?.id || null;
}

function getProfessionalNameById(id) {
  return profesionalesCatalogo.find((profesional) => profesional.id === Number(id))?.nombre || PROFESIONALES[0] || '';
}

function upsertTurno(turnoNormalizado) {
  const index = turnos.findIndex((turno) => turno.id === turnoNormalizado.id);
  if (index > -1) {
    turnos[index] = turnoNormalizado;
  } else {
    turnos.push(turnoNormalizado);
  }
}

function mkTurno(clienteIdx, servicioIdx, hora, fecha, estado, notas, profesional) {
  const cliente = clientes[clienteIdx - 1];
  const servicio = servicios[servicioIdx - 1];

  return {
    id: tId(),
    clienteId: cliente.id,
    clienteNombre: cliente.nombre,
    servicioId: servicio.id,
    servicioNombre: servicio.nombre,
    profesional: profesional || PROFESIONALES[Math.floor(Math.random() * PROFESIONALES.length)],
    fecha,
    hora,
    duracion: servicio.duracion,
    precio: servicio.precio,
    estado,
    notas,
  };
}

function tId() { return turnoIdCounter++; }
function cId() { return clienteIdCounter++; }
function sId() { return servicioIdCounter++; }
function hId() { return historiaIdCounter++; }
function eId() { return evolucionIdCounter++; }

function showSection(id, linkEl) {
  document.querySelectorAll('.content-section').forEach((section) => section.classList.remove('active'));
  document.querySelectorAll('.sidebar-nav .nav-link').forEach((link) => link.classList.remove('active'));

  const section = document.getElementById(`section-${id}`);
  const link = linkEl || document.querySelector(`[data-section="${id}"]`);

  if (section) {
    section.classList.add('active');
  }
  if (link) {
    link.classList.add('active');
  }

  document.getElementById('topbarTitle').textContent = seccionTitulos[id] || id;

  if (id === 'dashboard') renderDashboard();
  if (id === 'turnos') renderTablaTurnos();
  if (id === 'clientes') {
    renderSelectClientes();
    renderTablaClientes();
  }
  if (id === 'servicios') {
    renderSelectServicios();
    renderGridServicios();
  }
  if (id === 'historia-clinica') {
    renderHistoriaPacienteSelects();
    renderHistoriaClinica();
  }

  cerrarSidebar();
  return false;
}

function toggleSidebar() {
  document.getElementById('sidebar').classList.toggle('open');
  document.querySelector('.sidebar-overlay').classList.toggle('show');
}

function cerrarSidebar() {
  document.getElementById('sidebar').classList.remove('open');
  document.querySelector('.sidebar-overlay')?.classList.remove('show');
}

function crearOverlay() {
  const overlay = document.createElement('div');
  overlay.className = 'sidebar-overlay';
  overlay.onclick = cerrarSidebar;
  document.body.appendChild(overlay);
}

function mostrarFecha() {
  const options = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
  document.getElementById('topbarDate').textContent = new Date().toLocaleDateString('es-AR', options);
}

function setFechaHoy() {
  const input = document.getElementById('inputFecha');
  if (input) {
    input.value = toDateInput(new Date());
  }
}

function actualizarKPIs() {
  const hoy = toDateInput(new Date());
  const turnosDeHoy = turnos.filter((turno) => turno.fecha === hoy);
  document.getElementById('kpiHoy').textContent = turnosDeHoy.length;
  document.getElementById('kpiConfirmados').textContent = turnosDeHoy.filter((turno) => turno.estado === 'Confirmado').length;
  document.getElementById('kpiPendientes').textContent = turnosDeHoy.filter((turno) => turno.estado === 'Pendiente').length;
  document.getElementById('kpiClientes').textContent = clientes.length;
}

function renderDashboard() {
  actualizarKPIs();

  const hoy = toDateInput(new Date());
  const proximosTurnos = turnos
    .filter((turno) => turno.fecha === hoy && turno.estado !== 'Cancelado')
    .sort((a, b) => a.hora.localeCompare(b.hora))
    .slice(0, 6);

  const turnosContainer = document.getElementById('dashboardTurnos');
  if (proximosTurnos.length === 0) {
    turnosContainer.innerHTML = '<div class="empty-state"><i class="bi bi-calendar-x"></i><p>No hay turnos para hoy.</p></div>';
  } else {
    turnosContainer.innerHTML = proximosTurnos.map((turno) => `
      <div class="dash-item">
        <div class="dash-time">${turno.hora}</div>
        <div class="dash-info">
          <div class="dash-cliente">${turno.clienteNombre}</div>
          <div class="dash-servicio">${turno.servicioNombre} · ${turno.profesional}</div>
        </div>
        <span class="badge-spa badge-${turno.estado.toLowerCase()}">${turno.estado}</span>
      </div>
    `).join('');
  }

  const counts = {};
  turnos.forEach((turno) => {
    counts[turno.servicioNombre] = (counts[turno.servicioNombre] || 0) + 1;
  });
  const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const max = sorted[0]?.[1] || 1;

  document.getElementById('dashboardServicios').innerHTML = sorted.map(([nombre, cantidad]) => `
    <div class="sbar-item">
      <div class="sbar-header"><span>${nombre}</span><span>${cantidad} turno${cantidad > 1 ? 's' : ''}</span></div>
      <div class="sbar-track"><div class="sbar-fill" style="width:${(cantidad / max * 100).toFixed(0)}%"></div></div>
    </div>
  `).join('');
}

function renderSelectClientes() {
  const select = document.getElementById('selectCliente');
  if (!select) {
    return;
  }

  const currentValue = select.value;
  select.innerHTML = '<option value="">Seleccionar cliente...</option>'
    + clientes.map((cliente) => `<option value="${cliente.id}" ${String(cliente.id) === currentValue ? 'selected' : ''}>${cliente.nombre}</option>`).join('');
}

function renderSelectServicios() {
  const selectForm = document.getElementById('selectServicio');
  const selectFilter = document.getElementById('filtroServicio');

  if (selectForm) {
    const currentValue = selectForm.value;
    selectForm.innerHTML = '<option value="">Seleccionar servicio...</option>'
      + servicios.map((servicio) => `<option value="${servicio.id}" ${String(servicio.id) === currentValue ? 'selected' : ''}>${servicio.nombre}</option>`).join('');
  }

  if (selectFilter) {
    const currentValue = selectFilter.value;
    selectFilter.innerHTML = '<option value="">Todos</option>'
      + servicios.map((servicio) => `<option value="${servicio.nombre}" ${servicio.nombre === currentValue ? 'selected' : ''}>${servicio.nombre}</option>`).join('');
  }
}

function renderProfessionalOptions() {
  const options = PROFESIONALES.map((profesional) => `<option value="${profesional}">${profesional}</option>`).join('');
  ['selectProfesional', 'evolucionProfesional'].forEach((id) => {
    const select = document.getElementById(id);
    if (!select) {
      return;
    }

    const currentValue = select.value;
    select.innerHTML = '<option value="">Seleccionar profesional...</option>' + options;
    if (currentValue) {
      select.value = currentValue;
    }
  });
}

function onServicioChange() {
  const servicioId = Number(document.getElementById('selectServicio').value);
  const servicio = servicios.find((item) => item.id === servicioId);

  document.getElementById('inputDuracion').value = servicio ? `${servicio.duracion} min` : '';
  document.getElementById('inputPrecio').value = servicio ? servicio.precio : '';
}

async function guardarTurno(event) {
  event.preventDefault();

  if (!AUTH.canWrite(SESSION)) {
    showToast('No tienes permisos para modificar turnos.', 'error');
    return;
  }

  const clienteId = Number(document.getElementById('selectCliente').value);
  const servicioId = Number(document.getElementById('selectServicio').value);
  const profesional = document.getElementById('selectProfesional').value;
  const fecha = document.getElementById('inputFecha').value;
  const hora = document.getElementById('selectHora').value;
  const estado = document.querySelector('input[name="estado"]:checked')?.value || 'Pendiente';
  const notas = document.getElementById('inputNotas').value.trim();

  const cliente = clientes.find((item) => item.id === clienteId);
  const servicio = servicios.find((item) => item.id === servicioId);

  if (!cliente || !servicio || !profesional || !fecha || !hora) {
    showToast('Completa cliente, servicio, profesional, fecha y hora.', 'warn');
    return;
  }

  const conflicto = turnos.find((turno) =>
    turno.id !== turnoActualId
    && turno.profesional === profesional
    && turno.fecha === fecha
    && turno.hora === hora
    && turno.estado !== 'Cancelado'
  );

  if (conflicto) {
    showToast('El profesional ya tiene un turno en ese horario.', 'error');
    return;
  }

  try {
    if (backendDisponible) {
      const professionalId = getProfessionalIdByName(profesional);
      if (!professionalId) {
        throw new Error('No se pudo identificar el profesional seleccionado.');
      }

      const payload = {
        patientId: cliente.id,
        serviceId: servicio.id,
        professionalId,
        fecha,
        hora,
        estado,
        notas,
      };

      const response = turnoActualId
        ? await apiRequest(`/turnos/${turnoActualId}`, { method: 'PUT', body: JSON.stringify(payload) })
        : await apiRequest('/turnos', { method: 'POST', body: JSON.stringify(payload) });

      upsertTurno(normalizeAppointment(response));
      await sincronizarHistoriaClinicaCliente(cliente.id);
      recalcularContadores();
    } else if (turnoActualId) {
      const index = turnos.findIndex((turno) => turno.id === turnoActualId);
      if (index > -1) {
        turnos[index] = {
          ...turnos[index],
          clienteId: cliente.id,
          clienteNombre: cliente.nombre,
          servicioId: servicio.id,
          servicioNombre: servicio.nombre,
          profesional,
          fecha,
          hora,
          duracion: servicio.duracion,
          precio: servicio.precio,
          estado,
          notas,
        };
      }
    } else {
      ensureHistoriaClinica(clienteId);
      turnos.push({
        id: tId(),
        clienteId: cliente.id,
        clienteNombre: cliente.nombre,
        servicioId: servicio.id,
        servicioNombre: servicio.nombre,
        profesional,
        fecha,
        hora,
        duracion: servicio.duracion,
        precio: servicio.precio,
        estado,
        notas,
      });
    }
  } catch (error) {
    showToast(error.message || 'No se pudo guardar el turno.', 'error');
    return;
  }

  showToast(turnoActualId ? 'Turno actualizado correctamente.' : 'Turno guardado correctamente.');

  resetForm();
  renderTablaTurnos();
  renderTablaClientes();
  renderHistoriaPacienteSelects();
  renderHistoriaClinica();
  renderDashboard();
}

function resetForm() {
  document.getElementById('formTurno').reset();
  document.getElementById('inputDuracion').value = '';
  document.getElementById('inputPrecio').value = '';
  setFechaHoy();
  turnoActualId = null;
}

function renderTablaTurnos() {
  const buscar = (document.getElementById('filtroBuscar')?.value || '').toLowerCase();
  const estado = document.getElementById('filtroEstado')?.value || '';
  const fecha = document.getElementById('filtroFecha')?.value || '';
  const servicio = document.getElementById('filtroServicio')?.value || '';

  filteredTurnos = turnos.filter((turno) => {
    const matchBuscar = !buscar
      || turno.clienteNombre.toLowerCase().includes(buscar)
      || turno.servicioNombre.toLowerCase().includes(buscar);
    const matchEstado = !estado || turno.estado === estado;
    const matchFecha = !fecha || turno.fecha === fecha;
    const matchServicio = !servicio || turno.servicioNombre === servicio;
    return matchBuscar && matchEstado && matchFecha && matchServicio;
  }).sort((a, b) => `${b.fecha}${b.hora}`.localeCompare(`${a.fecha}${a.hora}`));

  const total = filteredTurnos.length;
  const totalPags = Math.max(1, Math.ceil(total / POR_PAGINA));
  if (paginaActual > totalPags) {
    paginaActual = 1;
  }

  const inicio = (paginaActual - 1) * POR_PAGINA;
  const pagina = filteredTurnos.slice(inicio, inicio + POR_PAGINA);
  const tbody = document.getElementById('tablaTurnos');
  const empty = document.getElementById('emptyTurnos');

  if (pagina.length === 0) {
    tbody.innerHTML = '';
    empty.classList.remove('d-none');
  } else {
    empty.classList.add('d-none');
    tbody.innerHTML = pagina.map((turno) => `
      <tr>
        <td class="text-muted" style="font-size:12px">#${turno.id}</td>
        <td>
          <div style="font-weight:500">${turno.clienteNombre}</div>
          <div style="font-size:11px;color:var(--muted)">${tieneHistoriaClinica(turno.clienteId) ? 'Historia clinica activa' : 'Sin historia clinica'}</div>
        </td>
        <td>${turno.servicioNombre}</td>
        <td style="font-size:13px;color:var(--muted)">${turno.profesional}</td>
        <td>${formatFecha(turno.fecha)}</td>
        <td><span style="font-family:var(--font-display);font-size:17px;font-weight:600;color:var(--sage)">${turno.hora}</span></td>
        <td>
          <select class="form-select-spa" style="padding:5px 10px;font-size:12px;width:auto" onchange="cambiarEstado(${turno.id}, this.value)">
            ${['Pendiente', 'Confirmado', 'Completado', 'Cancelado'].map((item) => `<option ${turno.estado === item ? 'selected' : ''}>${item}</option>`).join('')}
          </select>
        </td>
        <td style="font-family:var(--font-display);font-size:18px;font-weight:600">$${Number(turno.precio).toLocaleString('es-AR')}</td>
        <td class="text-center">
          <button class="btn-tbl btn-tbl-view" onclick="verTurno(${turno.id})" title="Ver detalle"><i class="bi bi-eye"></i></button>
          <button class="btn-tbl btn-tbl-edit" onclick="editarTurno(${turno.id})" title="Editar"><i class="bi bi-pencil"></i></button>
          <button class="btn-tbl btn-tbl-view" onclick="abrirHistoriaClinica(${turno.clienteId}, ${turno.id})" title="Historia clinica"><i class="bi bi-journal-medical"></i></button>
          <button class="btn-tbl btn-tbl-del" onclick="confirmarEliminar(${turno.id})" title="Eliminar"><i class="bi bi-trash"></i></button>
        </td>
      </tr>
    `).join('');
  }

  document.getElementById('turnosInfo').textContent = total > 0
    ? `Mostrando ${inicio + 1}-${Math.min(inicio + POR_PAGINA, total)} de ${total} turnos`
    : '';

  renderPaginacion(totalPags, total);
}

function renderPaginacion(totalPags, totalItems) {
  const container = document.getElementById('paginacion');
  container.innerHTML = '';
  if (!totalItems || totalPags <= 1) {
    return;
  }

  for (let index = 1; index <= totalPags; index += 1) {
    const button = document.createElement('button');
    button.className = `page-btn${index === paginaActual ? ' active' : ''}`;
    button.textContent = index;
    button.onclick = () => {
      paginaActual = index;
      renderTablaTurnos();
    };
    container.appendChild(button);
  }
}

function filtrarTurnos() {
  paginaActual = 1;
  renderTablaTurnos();
}

function limpiarFiltros() {
  document.getElementById('filtroBuscar').value = '';
  document.getElementById('filtroEstado').value = '';
  document.getElementById('filtroFecha').value = '';
  document.getElementById('filtroServicio').value = '';
  paginaActual = 1;
  renderTablaTurnos();
}

async function cambiarEstado(id, estado) {
  if (!AUTH.canWrite(SESSION)) {
    showToast('No tienes permisos para actualizar estados.', 'error');
    renderTablaTurnos();
    return;
  }

  const turno = turnos.find((item) => item.id === id);
  if (!turno) {
    return;
  }

  try {
    if (backendDisponible) {
      const response = await apiRequest(`/turnos/${id}/estado`, {
        method: 'PATCH',
        body: JSON.stringify({ estado }),
      });
      upsertTurno(normalizeAppointment(response));
      await sincronizarHistoriaClinicaCliente(turno.clienteId);
    } else {
      turno.estado = estado;
      if (estado === 'Completado') {
        ensureHistoriaClinica(turno.clienteId);
      }
    }
  } catch (error) {
    showToast(error.message || 'No se pudo actualizar el estado.', 'error');
    renderTablaTurnos();
    return;
  }

  renderTablaTurnos();
  renderDashboard();
  renderHistoriaClinica();
  showToast(`Estado actualizado a "${estado}".`);
}

function verTurno(id) {
  const turno = turnos.find((item) => item.id === id);
  if (!turno) {
    return;
  }

  turnoActualId = id;
  const historia = getHistoriaByClienteId(turno.clienteId);
  const evoluciones = getEvolucionesByClienteId(turno.clienteId).length;

  document.getElementById('modalTurnoBody').innerHTML = `
    <div class="detail-grid">
      <div class="detail-item"><div class="detail-key">Cliente</div><div class="detail-val">${turno.clienteNombre}</div></div>
      <div class="detail-item"><div class="detail-key">Servicio</div><div class="detail-val">${turno.servicioNombre}</div></div>
      <div class="detail-item"><div class="detail-key">Profesional</div><div class="detail-val">${turno.profesional}</div></div>
      <div class="detail-item"><div class="detail-key">Fecha</div><div class="detail-val">${formatFecha(turno.fecha)}</div></div>
      <div class="detail-item"><div class="detail-key">Hora</div><div class="detail-val" style="font-family:var(--font-display);font-size:22px;font-weight:600;color:var(--sage)">${turno.hora}</div></div>
      <div class="detail-item"><div class="detail-key">Duracion</div><div class="detail-val">${turno.duracion} minutos</div></div>
      <div class="detail-item"><div class="detail-key">Estado</div><div class="detail-val"><span class="badge-spa badge-${turno.estado.toLowerCase()}">${turno.estado}</span></div></div>
      <div class="detail-item"><div class="detail-key">Precio</div><div class="detail-val" style="font-family:var(--font-display);font-size:24px;font-weight:600;color:var(--sage-dark)">$${Number(turno.precio).toLocaleString('es-AR')}</div></div>
      <div class="detail-item"><div class="detail-key">Historia clinica</div><div class="detail-val">${historia ? 'Activa' : 'Pendiente de carga'}</div></div>
      <div class="detail-item"><div class="detail-key">Evoluciones</div><div class="detail-val">${evoluciones}</div></div>
      ${turno.notas ? `<div class="detail-item" style="grid-column:1/-1"><div class="detail-key">Notas</div><div class="detail-val" style="font-size:14px;color:var(--muted)">${turno.notas}</div></div>` : ''}
    </div>
  `;

  new bootstrap.Modal(document.getElementById('modalTurno')).show();
}

function editarTurnoModal() {
  if (!turnoActualId) {
    return;
  }

  bootstrap.Modal.getInstance(document.getElementById('modalTurno'))?.hide();
  editarTurno(turnoActualId);
}

function abrirHistoriaDesdeTurnoActual() {
  if (!turnoActualId) {
    return;
  }

  const turno = turnos.find((item) => item.id === turnoActualId);
  if (!turno) {
    return;
  }

  bootstrap.Modal.getInstance(document.getElementById('modalTurno'))?.hide();
  abrirHistoriaClinica(turno.clienteId, turno.id);
}

function editarTurno(id) {
  const turno = turnos.find((item) => item.id === id);
  if (!turno) {
    return;
  }

  turnoActualId = id;
  showSection('nuevo-turno', document.querySelector('[data-section="nuevo-turno"]'));

  setTimeout(() => {
    renderSelectClientes();
    renderSelectServicios();
    document.getElementById('selectCliente').value = turno.clienteId;
    document.getElementById('selectServicio').value = turno.servicioId;
    document.getElementById('selectProfesional').value = turno.profesional;
    document.getElementById('inputFecha').value = turno.fecha;
    document.getElementById('selectHora').value = turno.hora;
    document.getElementById('inputDuracion').value = `${turno.duracion} min`;
    document.getElementById('inputPrecio').value = turno.precio;
    document.getElementById('inputNotas').value = turno.notas || '';
    const radio = document.querySelector(`input[name="estado"][value="${turno.estado}"]`);
    if (radio) {
      radio.checked = true;
    }
  }, 50);
}

function confirmarEliminar(id) {
  pendingDeleteId = id;
  new bootstrap.Modal(document.getElementById('modalConfirm')).show();
  document.getElementById('btnConfirmEliminar').onclick = () => {
    eliminarTurno(pendingDeleteId);
    bootstrap.Modal.getInstance(document.getElementById('modalConfirm'))?.hide();
  };
}

async function eliminarTurno(id) {
  if (!AUTH.canWrite(SESSION)) {
    showToast('No tienes permisos para eliminar turnos.', 'error');
    return;
  }

  try {
    if (backendDisponible) {
      await apiRequest(`/turnos/${id}`, { method: 'DELETE' });
    }
    turnos = turnos.filter((turno) => turno.id !== id);
  } catch (error) {
    showToast(error.message || 'No se pudo eliminar el turno.', 'error');
    return;
  }

  renderTablaTurnos();
  renderTablaClientes();
  renderHistoriaClinica();
  renderDashboard();
  showToast('Turno eliminado.', 'warn');
}

async function guardarCliente(event) {
  event.preventDefault();

  if (!AUTH.canWrite(SESSION)) {
    showToast('No tienes permisos para registrar clientes.', 'error');
    return;
  }

  const nombre = document.getElementById('clienteNombre').value.trim();
  const telefono = document.getElementById('clienteTelefono').value.trim();
  const email = document.getElementById('clienteEmail').value.trim();

  if (!nombre || !telefono) {
    showToast('Nombre y telefono son obligatorios.', 'warn');
    return;
  }

  if (clientes.some((cliente) => cliente.nombre.toLowerCase() === nombre.toLowerCase())) {
    showToast('Ya existe un cliente con ese nombre.', 'error');
    return;
  }

  let cliente;
  try {
    if (backendDisponible) {
      const response = await apiRequest('/pacientes', {
        method: 'POST',
        body: JSON.stringify({
          nombre,
          telefono,
          email,
          fechaNacimiento: document.getElementById('clienteFecha').value,
          observaciones: document.getElementById('clienteNotas').value.trim(),
        }),
      });
      cliente = normalizePatient(response);
      clientes.push(cliente);
      await apiRequest(`/pacientes/${cliente.id}/historia-clinica`, {
        method: 'PUT',
        body: JSON.stringify({}),
      });
      await sincronizarHistoriaClinicaCliente(cliente.id);
      recalcularContadores();
    } else {
      cliente = {
        id: cId(),
        nombre,
        telefono,
        email,
        fechaNac: document.getElementById('clienteFecha').value,
        notas: document.getElementById('clienteNotas').value.trim(),
      };
      clientes.push(cliente);
      ensureHistoriaClinica(cliente.id, { silent: true });
    }
  } catch (error) {
    showToast(error.message || 'No se pudo registrar el cliente.', 'error');
    return;
  }

  document.getElementById('formCliente').reset();
  renderTablaClientes();
  renderSelectClientes();
  renderHistoriaPacienteSelects();
  renderDashboard();
  showToast('Cliente registrado correctamente.');
}

function filtrarClientes() {
  const query = document.getElementById('buscarCliente').value.toLowerCase();
  renderTablaClientes(query);
}

function renderTablaClientes(filtro = '') {
  const lista = clientes.filter((cliente) =>
    !filtro
    || cliente.nombre.toLowerCase().includes(filtro)
    || cliente.telefono.includes(filtro)
    || cliente.email.toLowerCase().includes(filtro)
  );

  const tbody = document.getElementById('tablaClientes');
  const empty = document.getElementById('emptyClientes');

  if (lista.length === 0) {
    tbody.innerHTML = '';
    empty.classList.remove('d-none');
    return;
  }

  empty.classList.add('d-none');
  tbody.innerHTML = lista.map((cliente) => {
    const cantidadTurnos = turnos.filter((turno) => turno.clienteId === cliente.id).length;
    return `
      <tr>
        <td>
          <div style="display:flex;align-items:center;gap:10px">
            <div class="avatar-sm" style="width:32px;height:32px;font-size:12px;flex-shrink:0">${iniciales(cliente.nombre)}</div>
            <div>
              <div style="font-weight:500">${cliente.nombre}</div>
              ${cliente.notas ? `<div style="font-size:11px;color:var(--muted)">${cliente.notas}</div>` : ''}
            </div>
          </div>
        </td>
        <td>${cliente.telefono}</td>
        <td>${cliente.email || '—'}</td>
        <td class="text-center"><span class="badge-spa badge-confirmado">${cantidadTurnos}</span></td>
        <td class="text-center">
          <button class="btn-tbl btn-tbl-view" onclick="abrirHistoriaClinica(${cliente.id})" title="Historia clinica"><i class="bi bi-journal-medical"></i></button>
          <button class="btn-tbl btn-tbl-del" onclick="eliminarCliente(${cliente.id})" title="Eliminar"><i class="bi bi-trash"></i></button>
        </td>
      </tr>
    `;
  }).join('');
}

async function eliminarCliente(id) {
  if (!AUTH.canWrite(SESSION)) {
    showToast('No tienes permisos para eliminar clientes.', 'error');
    return;
  }

  if (turnos.some((turno) => turno.clienteId === id)) {
    showToast('No se puede eliminar: tiene turnos asociados.', 'error');
    return;
  }

  try {
    if (backendDisponible) {
      await apiRequest(`/pacientes/${id}`, { method: 'DELETE' });
    }
    clientes = clientes.filter((cliente) => cliente.id !== id);
    historiasClinicas = historiasClinicas.filter((historia) => historia.clienteId !== id);
    evolucionesClinicas = evolucionesClinicas.filter((evolucion) => evolucion.clienteId !== id);
  } catch (error) {
    showToast(error.message || 'No se pudo eliminar el cliente.', 'error');
    return;
  }

  renderTablaClientes();
  renderSelectClientes();
  renderHistoriaPacienteSelects();
  renderHistoriaClinica();
  renderDashboard();
  showToast('Cliente eliminado.', 'warn');
}

async function guardarServicio(event) {
  event.preventDefault();

  if (!AUTH.canWrite(SESSION)) {
    showToast('No tienes permisos para registrar servicios.', 'error');
    return;
  }

  const nombre = document.getElementById('servicioNombre').value.trim();
  if (!nombre) {
    showToast('El nombre del servicio es obligatorio.', 'warn');
    return;
  }

  if (servicios.some((servicio) => servicio.nombre.toLowerCase() === nombre.toLowerCase())) {
    showToast('Ya existe un servicio con ese nombre.', 'error');
    return;
  }

  try {
    if (backendDisponible) {
      const response = await apiRequest('/servicios', {
        method: 'POST',
        body: JSON.stringify({
          nombre,
          categoria: document.getElementById('servicioCategoria').value,
          duracion: Number(document.getElementById('servicioDuracion').value),
          precio: Number(document.getElementById('servicioPrecio').value),
          descripcion: document.getElementById('servicioDesc').value.trim(),
          requiereHistoriaClinica: true,
        }),
      });
      servicios.push(normalizeService(response));
      recalcularContadores();
    } else {
      servicios.push({
        id: sId(),
        nombre,
        categoria: document.getElementById('servicioCategoria').value,
        duracion: Number(document.getElementById('servicioDuracion').value),
        precio: Number(document.getElementById('servicioPrecio').value),
        descripcion: document.getElementById('servicioDesc').value.trim(),
        requiereHistoriaClinica: true,
      });
    }
  } catch (error) {
    showToast(error.message || 'No se pudo registrar el servicio.', 'error');
    return;
  }

  document.getElementById('formServicio').reset();
  renderGridServicios();
  renderSelectServicios();
  showToast('Servicio agregado correctamente.');
}

function renderGridServicios() {
  const grid = document.getElementById('gridServicios');
  if (servicios.length === 0) {
    grid.innerHTML = '<div class="col-12"><div class="empty-state"><i class="bi bi-flower1"></i><p>No hay servicios registrados.</p></div></div>';
    return;
  }

  grid.innerHTML = servicios.map((servicio) => `
    <div class="col-md-6">
      <div class="service-card">
        <button class="service-del" onclick="eliminarServicio(${servicio.id})" title="Eliminar"><i class="bi bi-x-lg"></i></button>
        <div class="service-cat">${servicio.categoria}</div>
        <div class="service-name">${servicio.nombre}</div>
        <div class="service-meta">
          <span><i class="bi bi-clock me-1"></i>${servicio.duracion} min</span>
          <span><i class="bi bi-journal-medical me-1"></i>${servicio.requiereHistoriaClinica ? 'Ficha requerida' : 'Sin ficha'}</span>
        </div>
        <div class="service-price">$${Number(servicio.precio).toLocaleString('es-AR')}</div>
        ${servicio.descripcion ? `<div class="service-desc">${servicio.descripcion}</div>` : ''}
      </div>
    </div>
  `).join('');
}

async function eliminarServicio(id) {
  if (!AUTH.canWrite(SESSION)) {
    showToast('No tienes permisos para eliminar servicios.', 'error');
    return;
  }

  if (turnos.some((turno) => turno.servicioId === id)) {
    showToast('No se puede eliminar: hay turnos con este servicio.', 'error');
    return;
  }

  try {
    if (backendDisponible) {
      await apiRequest(`/servicios/${id}`, { method: 'DELETE' });
    }
    servicios = servicios.filter((servicio) => servicio.id !== id);
  } catch (error) {
    showToast(error.message || 'No se pudo eliminar el servicio.', 'error');
    return;
  }

  renderGridServicios();
  renderSelectServicios();
  showToast('Servicio eliminado.', 'warn');
}

function renderHistoriaPacienteSelects() {
  const selectors = [
    document.getElementById('historiaPacienteSelect'),
    document.getElementById('evolucionPaciente'),
  ].filter(Boolean);

  selectors.forEach((select) => {
    const currentValue = select.value;
    select.innerHTML = '<option value="">Seleccionar paciente...</option>'
      + clientes.map((cliente) => `<option value="${cliente.id}" ${String(cliente.id) === currentValue ? 'selected' : ''}>${cliente.nombre}</option>`).join('');
  });
}

function renderHistoriaClinica() {
  if (!document.getElementById('section-historia-clinica')) {
    return;
  }

  const selector = document.getElementById('historiaPacienteSelect');
  const selectedId = Number(selector?.value || pacienteHistoriaActualId || 0);

  if (!selectedId) {
    resetHistoriaClinicaView();
    return;
  }

  pacienteHistoriaActualId = selectedId;
  const cliente = clientes.find((item) => item.id === selectedId);
  const historia = ensureHistoriaClinica(selectedId, { silent: true });
  const evoluciones = getEvolucionesByClienteId(selectedId);
  const turnosRelacionados = turnos
    .filter((turno) => turno.clienteId === selectedId)
    .sort((a, b) => `${b.fecha}${b.hora}`.localeCompare(`${a.fecha}${a.hora}`));

  selector.value = String(selectedId);

  document.getElementById('historiaGrupoSanguineo').value = historia.grupoSanguineo || '';
  document.getElementById('historiaAlergias').value = historia.alergias || '';
  document.getElementById('historiaMedicacion').value = historia.medicacionActual || '';
  document.getElementById('historiaAntecedentes').value = historia.antecedentesRelevantes || '';
  document.getElementById('historiaContraindicaciones').value = historia.contraindicaciones || '';
  document.getElementById('historiaConsentimiento').checked = Boolean(historia.consentimientoFirmado);
  document.getElementById('historiaApto').checked = historia.aptoTratamiento !== false;

  document.getElementById('historiaUltimaActualizacion').textContent = formatDateTime(historia.ultimaActualizacion);
  document.getElementById('historiaCantidadEvoluciones').textContent = evoluciones.length;
  document.getElementById('historiaCantidadTurnos').textContent = turnosRelacionados.length;
  document.getElementById('historiaEstadoClinico').textContent = historia.aptoTratamiento ? 'Apto' : 'Observado';

  document.getElementById('historiaPacienteResumen').innerHTML = `
    <div class="history-banner-main">
      <div>
        <div class="history-banner-name">${cliente.nombre}</div>
        <div class="history-banner-meta">${cliente.telefono} · ${cliente.email || 'Sin email'} · ${cliente.fechaNac ? formatFecha(cliente.fechaNac) : 'Sin fecha de nacimiento'}</div>
      </div>
      <div class="history-banner-tags">
        <span class="history-tag">${historia.consentimientoFirmado ? 'Consentimiento firmado' : 'Consentimiento pendiente'}</span>
        <span class="history-tag ${historia.aptoTratamiento ? 'ok' : 'warn'}">${historia.aptoTratamiento ? 'Apto para tratamiento' : 'Requiere revision'}</span>
      </div>
    </div>
  `;

  renderHistoriaTimeline(evoluciones);
  renderHistoriaTurnos(turnosRelacionados);
}

function resetHistoriaClinicaView() {
  document.getElementById('formHistoriaClinica')?.reset();
  document.getElementById('historiaUltimaActualizacion').textContent = '—';
  document.getElementById('historiaCantidadEvoluciones').textContent = '0';
  document.getElementById('historiaCantidadTurnos').textContent = '0';
  document.getElementById('historiaEstadoClinico').textContent = 'Sin evaluar';
  document.getElementById('historiaPacienteResumen').textContent = 'Selecciona un paciente para visualizar su seguimiento clinico.';
  document.getElementById('timelineHistoria').innerHTML = '<div class="empty-inline">No hay evoluciones clinicas cargadas.</div>';
  document.getElementById('historiaTurnosRelacionados').innerHTML = '';
  document.getElementById('historiaTurnosVacios').classList.remove('d-none');
}

function onHistoriaPacienteChange() {
  pacienteHistoriaActualId = Number(document.getElementById('historiaPacienteSelect').value || 0);
  renderHistoriaClinica();
}

async function guardarHistoriaClinica(event) {
  event.preventDefault();

  if (!AUTH.canWrite(SESSION)) {
    showToast('No tienes permisos para editar historias clinicas.', 'error');
    return;
  }

  const clienteId = Number(document.getElementById('historiaPacienteSelect').value || 0);
  if (!clienteId) {
    showToast('Selecciona un paciente para editar la ficha clinica.', 'warn');
    return;
  }

  try {
    if (backendDisponible) {
      const response = await apiRequest(`/pacientes/${clienteId}/historia-clinica`, {
        method: 'PUT',
        body: JSON.stringify({
          grupoSanguineo: document.getElementById('historiaGrupoSanguineo').value.trim(),
          alergias: document.getElementById('historiaAlergias').value.trim(),
          medicacionActual: document.getElementById('historiaMedicacion').value.trim(),
          antecedentesRelevantes: document.getElementById('historiaAntecedentes').value.trim(),
          contraindicaciones: document.getElementById('historiaContraindicaciones').value.trim(),
          consentimientoFirmado: document.getElementById('historiaConsentimiento').checked,
          aptoTratamiento: document.getElementById('historiaApto').checked,
        }),
      });
      historiasClinicas = historiasClinicas.filter((historia) => historia.clienteId !== clienteId);
      historiasClinicas.push(normalizeMedicalRecord(response));
    } else {
      const historia = ensureHistoriaClinica(clienteId, { silent: true });
      historia.grupoSanguineo = document.getElementById('historiaGrupoSanguineo').value.trim();
      historia.alergias = document.getElementById('historiaAlergias').value.trim();
      historia.medicacionActual = document.getElementById('historiaMedicacion').value.trim();
      historia.antecedentesRelevantes = document.getElementById('historiaAntecedentes').value.trim();
      historia.contraindicaciones = document.getElementById('historiaContraindicaciones').value.trim();
      historia.consentimientoFirmado = document.getElementById('historiaConsentimiento').checked;
      historia.aptoTratamiento = document.getElementById('historiaApto').checked;
      historia.ultimaActualizacion = new Date().toISOString();
    }
  } catch (error) {
    showToast(error.message || 'No se pudo actualizar la historia clinica.', 'error');
    return;
  }

  renderHistoriaClinica();
  showToast('Historia clinica actualizada correctamente.');
}

function renderHistoriaTimeline(evoluciones) {
  const container = document.getElementById('timelineHistoria');
  if (!evoluciones.length) {
    container.innerHTML = '<div class="empty-inline">No hay evoluciones clinicas cargadas para este paciente.</div>';
    return;
  }

  container.innerHTML = evoluciones.map((evolucion) => `
    <article class="timeline-card">
      <div class="timeline-card-header">
        <div>
          <div class="timeline-card-title">${evolucion.motivoConsulta}</div>
          <div class="timeline-card-meta">${formatDateTime(evolucion.fechaRegistro)} · ${evolucion.profesional}</div>
        </div>
        ${evolucion.turnoId ? `<span class="history-tag">Turno #${evolucion.turnoId}</span>` : '<span class="history-tag">Seguimiento sin turno</span>'}
      </div>
      <div class="timeline-card-body">
        <p><strong>Evaluacion:</strong> ${evolucion.evaluacion}</p>
        ${evolucion.indicaciones ? `<p><strong>Indicaciones:</strong> ${evolucion.indicaciones}</p>` : ''}
        ${evolucion.observacionesPrivadas ? `<p><strong>Observaciones:</strong> ${evolucion.observacionesPrivadas}</p>` : ''}
      </div>
    </article>
  `).join('');
}

function renderHistoriaTurnos(turnosRelacionados) {
  const tbody = document.getElementById('historiaTurnosRelacionados');
  const empty = document.getElementById('historiaTurnosVacios');

  if (!turnosRelacionados.length) {
    tbody.innerHTML = '';
    empty.classList.remove('d-none');
    return;
  }

  empty.classList.add('d-none');
  tbody.innerHTML = turnosRelacionados.map((turno) => `
    <tr>
      <td>${formatFecha(turno.fecha)} ${turno.hora}</td>
      <td>${turno.servicioNombre}</td>
      <td>${turno.profesional}</td>
      <td><span class="badge-spa badge-${turno.estado.toLowerCase()}">${turno.estado}</span></td>
      <td class="text-center">
        <button class="btn-tbl btn-tbl-view" onclick="abrirModalEvolucion(${turno.id})" title="Registrar evolucion"><i class="bi bi-journal-plus"></i></button>
      </td>
    </tr>
  `).join('');
}

function abrirHistoriaClinica(clienteId, turnoId = null) {
  pacienteHistoriaActualId = Number(clienteId);
  turnoEvolucionActualId = turnoId ? Number(turnoId) : null;
  showSection('historia-clinica', document.querySelector('[data-section="historia-clinica"]'));
  renderHistoriaPacienteSelects();
  document.getElementById('historiaPacienteSelect').value = String(clienteId);
  renderHistoriaClinica();
}

function abrirModalEvolucion(turnoId = null) {
  const modal = new bootstrap.Modal(document.getElementById('modalEvolucionClinica'));
  document.getElementById('formEvolucionClinica').reset();
  renderHistoriaPacienteSelects();
  turnoEvolucionActualId = turnoId ? Number(turnoId) : null;

  const pacienteId = turnoId
    ? turnos.find((turno) => turno.id === Number(turnoId))?.clienteId
    : pacienteHistoriaActualId;

  document.getElementById('evolucionFecha').value = formatDateTime(new Date().toISOString());

  if (pacienteId) {
    document.getElementById('evolucionPaciente').value = String(pacienteId);
    onEvolucionPacienteChange();
  } else {
    document.getElementById('evolucionTurno').innerHTML = '<option value="">Sin vincular</option>';
  }

  if (turnoId) {
    document.getElementById('evolucionTurno').value = String(turnoId);
  }

  modal.show();
}

function onEvolucionPacienteChange() {
  const pacienteId = Number(document.getElementById('evolucionPaciente').value || 0);
  const selectTurno = document.getElementById('evolucionTurno');

  if (!pacienteId) {
    selectTurno.innerHTML = '<option value="">Sin vincular</option>';
    return;
  }

  const turnosRelacionados = turnos
    .filter((turno) => turno.clienteId === pacienteId)
    .sort((a, b) => `${b.fecha}${b.hora}`.localeCompare(`${a.fecha}${a.hora}`));

  selectTurno.innerHTML = '<option value="">Sin vincular</option>'
    + turnosRelacionados.map((turno) => `<option value="${turno.id}">#${turno.id} · ${formatFecha(turno.fecha)} ${turno.hora} · ${turno.servicioNombre}</option>`).join('');

  if (turnoEvolucionActualId) {
    selectTurno.value = String(turnoEvolucionActualId);
  }
}

async function guardarEvolucionClinica(event) {
  event.preventDefault();

  if (!AUTH.canWrite(SESSION)) {
    showToast('No tienes permisos para registrar evoluciones.', 'error');
    return;
  }

  const clienteId = Number(document.getElementById('evolucionPaciente').value || 0);
  const motivoConsulta = document.getElementById('evolucionMotivo').value.trim();
  const evaluacion = document.getElementById('evolucionEvaluacion').value.trim();
  const profesional = document.getElementById('evolucionProfesional').value;

  if (!clienteId || !motivoConsulta || !evaluacion || !profesional) {
    showToast('Paciente, profesional, motivo y evaluacion son obligatorios.', 'warn');
    return;
  }

  const turnoId = Number(document.getElementById('evolucionTurno').value || 0) || null;
  if (turnoId) {
    const turno = turnos.find((item) => item.id === turnoId);
    if (!turno || turno.clienteId !== clienteId) {
      showToast('El turno seleccionado no pertenece al paciente.', 'error');
      return;
    }
  }

  try {
    if (backendDisponible) {
      const professionalId = getProfessionalIdByName(profesional);
      if (!professionalId) {
        throw new Error('No se pudo identificar el profesional seleccionado.');
      }

      const response = await apiRequest(`/pacientes/${clienteId}/evoluciones`, {
        method: 'POST',
        body: JSON.stringify({
          appointmentId: turnoId,
          professionalId,
          motivoConsulta,
          evaluacion,
          indicaciones: document.getElementById('evolucionIndicaciones').value.trim(),
          observacionesPrivadas: document.getElementById('evolucionObservaciones').value.trim(),
        }),
      });
      await sincronizarHistoriaClinicaCliente(clienteId);
      const nota = normalizeClinicalNote(response);
      evolucionesClinicas = evolucionesClinicas.filter((item) => item.id !== nota.id);
      evolucionesClinicas.unshift(nota);
    } else {
      const historia = ensureHistoriaClinica(clienteId, { silent: true });
      evolucionesClinicas.unshift({
        id: eId(),
        historiaId: historia.id,
        clienteId,
        turnoId,
        profesional,
        fechaRegistro: new Date().toISOString(),
        motivoConsulta,
        evaluacion,
        indicaciones: document.getElementById('evolucionIndicaciones').value.trim(),
        observacionesPrivadas: document.getElementById('evolucionObservaciones').value.trim(),
      });
      historia.ultimaActualizacion = new Date().toISOString();
    }
  } catch (error) {
    showToast(error.message || 'No se pudo registrar la evolucion clinica.', 'error');
    return;
  }

  bootstrap.Modal.getInstance(document.getElementById('modalEvolucionClinica'))?.hide();
  abrirHistoriaClinica(clienteId, turnoId);
  showToast('Evolucion clinica registrada.');
}

function getHistoriaByClienteId(clienteId) {
  return historiasClinicas.find((historia) => historia.clienteId === Number(clienteId)) || null;
}

function getEvolucionesByClienteId(clienteId) {
  const historia = getHistoriaByClienteId(clienteId);
  if (!historia) {
    return [];
  }

  return evolucionesClinicas
    .filter((evolucion) => evolucion.historiaId === historia.id)
    .sort((a, b) => (b.fechaRegistro || '').localeCompare(a.fechaRegistro || ''));
}

function ensureHistoriaClinica(clienteId, options = {}) {
  let historia = getHistoriaByClienteId(clienteId);
  if (!historia) {
    historia = {
      id: hId(),
      clienteId: Number(clienteId),
      grupoSanguineo: '',
      alergias: '',
      medicacionActual: '',
      antecedentesRelevantes: '',
      contraindicaciones: '',
      consentimientoFirmado: false,
      aptoTratamiento: true,
      ultimaActualizacion: new Date().toISOString(),
    };
    historiasClinicas.push(historia);

    if (!options.silent) {
      showToast('Se creo una historia clinica base para el paciente.', 'warn');
    }
  }

  return historia;
}

function tieneHistoriaClinica(clienteId) {
  return Boolean(getHistoriaByClienteId(clienteId));
}

function formatFecha(value) {
  if (!value) {
    return '—';
  }
  const [year, month, day] = value.split('-');
  return `${day}/${month}/${year}`;
}

function formatDateTime(value) {
  if (!value) {
    return '—';
  }
  const date = new Date(value);
  return date.toLocaleString('es-AR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function toDateInput(date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().split('T')[0];
}

function iniciales(nombre) {
  return nombre.split(' ').map((part) => part[0]).slice(0, 2).join('').toUpperCase();
}

function showToast(msg, tipo = 'success') {
  const toast = document.getElementById('spaToast');
  document.getElementById('toastMsg').textContent = msg;
  toast.className = 'toast spa-toast align-items-center';
  if (tipo === 'error') {
    toast.classList.add('toast-error');
  }
  if (tipo === 'warn') {
    toast.classList.add('toast-warn');
  }
  bootstrap.Toast.getOrCreateInstance(toast, { delay: 3500 }).show();
}
