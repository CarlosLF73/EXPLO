// ============================================================
// Control de Coberturas — lógica de la aplicación
// ============================================================

// ---------- Datos (EXPLO) ----------
// Antes: Firebase. Ahora `auth` y `db` los da firestore-explo.js, que imita la
// parte de Firebase que usa la app pero guarda en el Supabase de EXPLO.
let auth, db;
const CONFIG_LISTA = true;
auth = EXPLO_FIREBASE.auth();
db = EXPLO_FIREBASE.firestore();

// ---------- Estado global ----------
let currentUser = null; // { uid, email, nombre, rol, producciones }
let produccionActiva = null; // 'la_sexta' | 'antena3'
let vistaActual = 'viajes'; // 'viajes' | 'personal' | 'rotacion' | 'historial' | 'informes' | 'usuarios'

let personalCache = {}; // { [produccionId]: [ {id,nombre,tipo,activo,produccion} ] }
let viajesCache = [];
let viajeAbiertoId = null; // null = lista, 'nuevo' = alta, o el id de un viaje
let jornadasExpandidas = new Set();

let filtrosViajes = { texto: '', operador: '', desde: '', hasta: '' };
let agregandoPersonal = false;
let personalEditandoId = null;
let importandoPersonal = false;

// Rotación de operadores: cuando se acepta una oferta de viaje desde la cola
// de rotación, aquí se guarda a quién va destinado el próximo viaje que se
// cree, para precargarlo en el alta y, al guardarse, enlazar ambos registros.
let ofertaPendienteViaje = null; // { ofertaId, operador, produccion } | null

// ============================================================
// Helpers genéricos
// ============================================================

function $(sel, root = document) { return root.querySelector(sel); }
function $all(sel, root = document) { return Array.from(root.querySelectorAll(sel)); }

function escapeHtml(str) {
if (str === null || str === undefined) return '';
return String(str).replace(/[&<>"']/g, (c) => ({
'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));
}
const escapeAttr = escapeHtml;

function debounce(fn, ms) {
let t;
return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}

let toastTimer = null;
function mostrarToast(msg, esError = false) {
const t = $('#toast');
if (!t) return;
t.textContent = msg;
t.classList.toggle('toast-error', !!esError);
t.hidden = false;
clearTimeout(toastTimer);
toastTimer = setTimeout(() => { t.hidden = true; }, 3000);
}

// Mensaje de error más útil cuando falla un guardado/borrado:
// si es un problema de permisos, lo más probable es que el usuario solo
// tenga permiso de consulta en el área CC.
function mensajeErrorFirestore(e, defecto) {
if (e && e.code === 'permission-denied') {
return 'Permiso denegado: no tienes permiso de edición en CC (se asigna en EXPLO → Usuarios).';
}
return defecto;
}

function nombreProduccion(id) { return (PRODUCCIONES.find(p => p.id === id) || {}).nombre || id || ''; }
function colorProduccion(id) { return (PRODUCCIONES.find(p => p.id === id) || {}).color || '#2454ff'; }

function opcionesSelect(lista, seleccionado) {
return ['<option value="">—</option>']
.concat(lista.map(o => `<option value="${escapeAttr(o)}" ${o === seleccionado ? 'selected' : ''}>${escapeHtml(o)}</option>`))
.join('');
}

// Añade el valor actual a una lista de opciones si no está ya en ella, para
// no perder valores antiguos (texto libre) que ya no están en el banco.
function listaConValorActual(lista, valorActual) {
if (!valorActual) return lista;
return lista.includes(valorActual) ? lista : [valorActual, ...lista];
}

// Formatea una fecha (Date) como YYYY-MM-DD usando sus componentes locales,
// NUNCA con toISOString() (que convierte a UTC y en husos horarios por
// delante de UTC, como España, desplaza la fecha un día hacia atrás).
function fechaLocalISO(date) {
const y = date.getFullYear();
const m = String(date.getMonth() + 1).padStart(2, '0');
const d = String(date.getDate()).padStart(2, '0');
return `${y}-${m}-${d}`;
}

function hoy() { return fechaLocalISO(new Date()); }

// Genera la lista de fechas ISO (YYYY-MM-DD), ambos extremos incluidos,
// entre inicio y fin. Se usa para crear automáticamente una jornada por
// cada día del viaje.
function generarFechasRango(inicioIso, finIso) {
const fechas = [];
if (!inicioIso || !finIso) return fechas;
const cur = new Date(inicioIso + 'T00:00:00');
const fin = new Date(finIso + 'T00:00:00');
if (Number.isNaN(cur.getTime()) || Number.isNaN(fin.getTime()) || cur > fin) return fechas;
while (cur <= fin) {
fechas.push(fechaLocalISO(cur));
cur.setDate(cur.getDate() + 1);
}
return fechas;
}

function formatFechaCorta(iso) {
if (!iso) return '';
const partes = iso.split('-');
if (partes.length !== 3) return iso;
const [y, m, d] = partes;
return `${d}/${m}/${y.slice(2)}`;
}

function formatFechaRango(inicio, fin) {
if (!inicio) return 'Sin fechas';
if (!fin || fin === inicio) return formatFechaCorta(inicio);
// Se usa un guion normal en vez de la flecha "→": esa flecha no existe en la
// fuente estándar del PDF (jsPDF/Helvetica), así que salía como un carácter
// ilegible y además desajustaba el cálculo del ancho del texto, provocando
// que el resto de la línea (Operadores/Redactor) se recortara al llegar al
// borde de la página.
return `${formatFechaCorta(inicio)} - ${formatFechaCorta(fin)}`;
}

// ---------- Horas ----------

function horaAMinutos(hhmm) {
if (!hhmm) return null;
const partes = String(hhmm).split(':').map(Number);
const h = partes[0], m = partes[1];
if (Number.isNaN(h) || Number.isNaN(m)) return null;
return h * 60 + m;
}

function diffHorasDecimal(inicio, fin) {
const a = horaAMinutos(inicio), b = horaAMinutos(fin);
if (a === null || b === null) return null;
let diff = b - a;
if (diff < 0) diff += 24 * 60; // cruza medianoche
return diff / 60;
}

function round2(n) { return Math.round((n + Number.EPSILON) * 100) / 100; }

// Convierte un número de horas en decimal (p.ej. 5.75) al formato horas:minutos
// (p.ej. "5:45"). Devuelve '' si no hay valor válido.
function horasAMinutos(n) {
if (n === null || n === undefined || n === '' || Number.isNaN(Number(n))) return '';
const totalMin = Math.round(Number(n) * 60);
const signo = totalMin < 0 ? '-' : '';
const abs = Math.abs(totalMin);
const h = Math.floor(abs / 60);
const m = abs % 60;
return `${signo}${h}:${String(m).padStart(2, '0')}`;
}

function formatHoras(n) {
const hm = horasAMinutos(n);
return hm === '' ? '—' : `${hm} h`;
}

function formatDecimal(n) {
if (n === null || n === undefined || n === '' || Number.isNaN(Number(n))) return '—';
return Number(n).toFixed(2).replace('.', ',');
}

// Número de meses naturales comprendidos entre dos fechas ISO, ambos
// extremos incluidos (p.ej. de marzo a mayo = 3). Se usa para calcular
// la media de viajes al mes.
function numMesesEnRango(desdeIso, hastaIso) {
if (!desdeIso || !hastaIso) return 0;
const d = new Date(desdeIso + 'T00:00:00');
const h = new Date(hastaIso + 'T00:00:00');
if (Number.isNaN(d.getTime()) || Number.isNaN(h.getTime()) || h < d) return 0;
return (h.getFullYear() - d.getFullYear()) * 12 + (h.getMonth() - d.getMonth()) + 1;
}

// Clase de color para el icono "HD" (horas de descanso mínimas entre
// turnos) que se muestra en la tarjeta de cada viaje.
function claseHD(minDescanso) {
if (minDescanso === null || minDescanso === undefined || Number.isNaN(minDescanso)) return null;
if (minDescanso < 8) return 'badge-hd-rojo';
if (minDescanso < 10) return 'badge-hd-naranja';
return 'badge-hd-verde';
}

// Total horas trabajadas = desde el inicio de la jornada hasta el fin,
// sin restar descansos (eso es lo que alimenta "horas de grabación" abajo).
function calcularTotalNuestro(n) {
if (!n || !n.horaSalida || !n.horaFinJornada) return null;
const total = diffHorasDecimal(n.horaSalida, n.horaFinJornada);
return total === null ? null : round2(total);
}

// Suma de horas de descanso/comida (todas las que estén rellenas).
function sumaDescansos(n) {
if (!n || !Array.isArray(n.descansos)) return null;
let total = 0;
let hubo = false;
n.descansos.forEach(d => {
if (d && d.inicio && d.fin) {
const dd = diffHorasDecimal(d.inicio, d.fin);
if (dd !== null) { total += dd; hubo = true; }
}
});
return hubo ? round2(total) : null;
}

// Horas de grabación: a) suma de los tramos de cobertura si están rellenos,
// o si no b) horas trabajadas menos el descanso.
function calcularHorasGrabacion(n, totalTrabajadas) {
if (!n) return null;
if (Array.isArray(n.coberturas)) {
let total = 0;
let huboAlguna = false;
n.coberturas.forEach(c => {
if (c && c.inicio && c.fin) {
const d = diffHorasDecimal(c.inicio, c.fin);
if (d !== null) { total += d; huboAlguna = true; }
}
});
if (huboAlguna) return round2(total);
}
const descanso = sumaDescansos(n);
if (descanso !== null && totalTrabajadas !== null && totalTrabajadas !== undefined) {
return round2(Math.max(totalTrabajadas - descanso, 0));
}
return null;
}

// Convierte el estructura antigua de "nuestro" (un solo tramo de trabajo +
// un solo descanso) a la nueva de varios tramos, para poder seguir abriendo
// jornadas ya guardadas antes de este cambio.
function migrarNuestroLegacy(nOriginal) {
const n = nOriginal || {};
if (Array.isArray(n.coberturas) && Array.isArray(n.descansos)) return n;
const coberturas = [0, 1, 2].map(i => i === 0 ? { inicio: n.horaInicioTrabajo || '', fin: n.horaFinTrabajo || '' } : { inicio: '', fin: '' });
const descansos = [0, 1, 2].map(i => i === 0 ? { inicio: n.descansoInicio || '', fin: n.descansoFin || '' } : { inicio: '', fin: '' });
return {
horaSalida: n.horaSalida || '',
horaFinJornada: n.horaFinJornada || '',
coberturas,
descansos,
horaLlegadaHotel: n.horaLlegadaHotel || '',
notas: n.notas || '',
};
}

// Timestamp real (Date) del inicio y del fin de una jornada, teniendo en
// cuenta que si "fin" es menor que "inicio" la jornada ha cruzado la
// medianoche y por tanto termina calendáricamente al día siguiente, aunque
// se siga guardando bajo la fecha de la jornada.
function inicioJornadaTimestamp(jornada) {
const n = jornada && jornada.nuestro;
if (!jornada || !jornada.fecha || !n || !n.horaSalida) return null;
const min = horaAMinutos(n.horaSalida);
if (min === null) return null;
const fecha = new Date(jornada.fecha + 'T00:00:00');
fecha.setHours(Math.floor(min / 60), min % 60, 0, 0);
return fecha;
}

function finJornadaTimestamp(jornada) {
const n = jornada && jornada.nuestro;
if (!jornada || !jornada.fecha || !n || !n.horaSalida || !n.horaFinJornada) return null;
const minIni = horaAMinutos(n.horaSalida);
const minFin = horaAMinutos(n.horaFinJornada);
if (minIni === null || minFin === null) return null;
const fecha = new Date(jornada.fecha + 'T00:00:00');
if (minFin < minIni) fecha.setDate(fecha.getDate() + 1); // cruzó medianoche
fecha.setHours(Math.floor(minFin / 60), minFin % 60, 0, 0);
return fecha;
}

// Horas de descanso entre el fin de la jornada anterior y el inicio de la
// jornada actual (turnos consecutivos dentro del mismo viaje).
function horasDescansoEntreTurnos(jornadaPrevia, jornadaActual) {
if (!jornadaPrevia) return null;
const finPrevia = finJornadaTimestamp(jornadaPrevia);
const inicioActual = inicioJornadaTimestamp(jornadaActual);
if (!finPrevia || !inicioActual) return null;
const diffMs = inicioActual - finPrevia;
if (diffMs < 0) return null;
return round2(diffMs / 3600000);
}

function calcularSugerenciaPlataforma(p) {
if (!p || !p.horaComienzo || !p.horaFin) return null;
let total = diffHorasDecimal(p.horaComienzo, p.horaFin);
if (total === null) return null;
total -= (parseFloat(p.descansoHoras) || 0);
return round2(Math.max(total, 0));
}

// Devuelve las etiquetas de las dietas marcadas en una jornada (puede haber
// más de una). Las jornadas guardadas antes de este cambio tenían un único
// valor de texto en "dieta" en vez del grupo de casillas actual: se muestra
// ese texto tal cual si no se ha vuelto a guardar la jornada desde entonces.
function dietasSeleccionadas(p) {
if (!p) return [];
if (p.dietas && typeof p.dietas === 'object') {
return OPCIONES_DIETA.filter(o => p.dietas[o.key]).map(o => o.etiqueta);
}
if (p.dieta && p.dieta !== 'Ninguna') return [p.dieta];
return [];
}

// ============================================================
// Autenticación (EXPLO: la sesión es la de la app; aquí solo se
// carga el perfil de CC: rol y producciones a las que tiene acceso)
// ============================================================

function traducirErrorAuth(err) {
return 'Error: ' + (err && err.message ? err.message : err);
}

function mostrarLogin(mensaje) {
$('#app').hidden = true;
$('#pantalla-login').hidden = false;
if (mensaje) {
const info = $('#login-info');
info.textContent = mensaje;
info.hidden = false;
}
}

function mostrarApp() {
$('#pantalla-login').hidden = true;
$('#app').hidden = false;
viajeAbiertoId = null;
vistaActual = 'viajes';
renderTopbar();
renderVista();
}

async function cargarPerfil(user) {
const esAdmin = !!user.esAdminExplo;
const ref = db.collection('usuarios').doc(user.uid);
let snap = await ref.get();
if (!snap.exists) {
// ¿Venía de la app antigua? (mismo correo, otro identificador): se conserva su perfil
const previo = await db.collection('usuarios').where('email', '==', user.email).get();
const datosPrevios = previo.docs.length ? previo.docs[0].data() : null;
const datos = {
email: user.email,
nombre: (datosPrevios && datosPrevios.nombre) || user.displayName || user.email.split('@')[0],
rol: esAdmin ? 'admin' : ((datosPrevios && datosPrevios.rol) || 'usuario'),
producciones: esAdmin ? PRODUCCIONES.map(p => p.id) : ((datosPrevios && datosPrevios.producciones) || PRODUCCIONES.map(p => p.id)),
activo: true,
creadoEn: firebase.firestore.FieldValue.serverTimestamp(),
};
try {
await ref.set(datos);
snap = await ref.get();
} catch (e) {
// Usuario con permiso solo de consulta en CC: no puede crear su ficha; se usa en memoria.
console.warn('Perfil de CC no guardado (permiso de consulta):', e);
snap = { data: () => datos };
}
}
const datos = snap.data();
currentUser = {
uid: user.uid,
email: datos.email,
nombre: datos.nombre,
rol: esAdmin ? 'admin' : datos.rol,
producciones: esAdmin ? PRODUCCIONES.map(p => p.id) : (datos.producciones || []),
};
produccionActiva = currentUser.producciones[0] || null;
}

auth.onAuthStateChanged(async (user) => {
if (!user) { currentUser = null; window.top.location.href = '/login'; return; }
try {
await cargarPerfil(user);
mostrarApp();
} catch (e) {
console.error(e);
mostrarLogin('No se pudo cargar tu perfil de CC: ' + (e && e.message ? e.message : e));
}
});

$('#btn-logout').addEventListener('click', () => { window.top.location.href = '/'; });

// ============================================================
// Navegación / Topbar
// ============================================================

function renderTopbar() {
$('#usuario-actual').textContent = `${currentUser.nombre} · ${currentUser.rol === 'admin' ? 'Administrador' : 'Usuario'}`;
$('#nav-usuarios').hidden = currentUser.rol !== 'admin';
// De momento la rotación (y su historial) sólo está disponible para laSexta.
const navRotacion = $('#nav-rotacion');
if (navRotacion) navRotacion.hidden = produccionActiva !== 'la_sexta';
const navHistorial = $('#nav-historial');
if (navHistorial) navHistorial.hidden = produccionActiva !== 'la_sexta';

const tabsWrap = $('#tabs-produccion');
const producciones = currentUser.rol === 'admin'
? PRODUCCIONES
: PRODUCCIONES.filter(p => currentUser.producciones.includes(p.id));

if (producciones.length === 0) {
tabsWrap.innerHTML = '<span class="texto-muted" style="font-size:12.5px;">Sin producción asignada</span>';
} else {
tabsWrap.innerHTML = producciones.map(p => `
<button class="tab-produccion ${p.id === produccionActiva ? 'is-activo' : ''}" style="--prod-color:${p.color}" data-prod="${p.id}">${escapeHtml(p.nombre)}</button>
`).join('');
$all('.tab-produccion', tabsWrap).forEach(btn => btn.addEventListener('click', () => {
produccionActiva = btn.dataset.prod;
viajeAbiertoId = null;
renderTopbar();
renderVista();
}));
}

$all('.nav-btn').forEach(btn => {
btn.classList.toggle('is-activo', btn.dataset.vista === vistaActual);
btn.onclick = () => {
vistaActual = btn.dataset.vista;
viajeAbiertoId = null;
renderTopbar();
renderVista();
};
});
}
