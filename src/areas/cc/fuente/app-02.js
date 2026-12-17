function renderVista() {
const cont = $('#contenido');
if (!produccionActiva) {
cont.innerHTML = `<div class="vacio">No tienes ninguna producción asignada todavía.<br>Pide al administrador que te dé acceso desde la sección "Usuarios".</div>`;
return;
}
// La rotación y su historial de momento sólo existen en laSexta: si se
// cambia de producción estando en esas pestañas, se vuelve a "Viajes".
if ((vistaActual === 'rotacion' || vistaActual === 'historial') && produccionActiva !== 'la_sexta') vistaActual = 'viajes';
if (vistaActual === 'viajes') renderVistaViajes();
else if (vistaActual === 'personal') renderVistaPersonal();
else if (vistaActual === 'rotacion') renderVistaRotacion();
else if (vistaActual === 'historial') renderVistaHistorialOperadores();
else if (vistaActual === 'informes') renderVistaInformes();
else if (vistaActual === 'usuarios') renderVistaUsuarios();
}

// ============================================================
// Personal (listado de operadores / redactores)
// ============================================================

async function obtenerPersonal(produccionId, forzar = false) {
if (!forzar && personalCache[produccionId]) return personalCache[produccionId];
const snap = await db.collection('personal').where('produccion', '==', produccionId).get();
const lista = snap.docs.map(d => ({ id: d.id, ...d.data() }))
.sort((a, b) => (a.nombre || '').localeCompare(b.nombre || '', 'es'));
personalCache[produccionId] = lista;
return lista;
}

async function renderVistaPersonal() {
agregandoPersonal = false;
personalEditandoId = null;
importandoPersonal = false;
bancosEstado.programas = { agregando: false, editandoId: null };
bancosEstado.secciones = { agregando: false, editandoId: null };
const cont = $('#contenido');
cont.innerHTML = `
<div class="vista-header">
<div>
<h2>Personal</h2>
<p>Operadores y redactores de ${escapeHtml(nombreProduccion(produccionActiva))} disponibles para asignar a un viaje.</p>
</div>
${currentUser.rol === 'admin' ? `
<div style="display:flex; gap:8px;">
<button class="btn btn-primario" id="btn-add-personal">+ Añadir persona</button>
<button class="btn btn-secundario" id="btn-importar-personal">Importar varios</button>
</div>
` : ''}
</div>
<div id="panel-importar-personal"></div>
<div id="tabla-personal"></div>

<div class="vista-header mt-16">
<div>
<h2 style="font-size:16px;">Programas</h2>
<p>Lista de programas de ${escapeHtml(nombreProduccion(produccionActiva))} para elegir al crear un viaje.</p>
</div>
${currentUser.rol === 'admin' ? '<button class="btn btn-secundario btn-pequeno" id="btn-add-programa">+ Añadir programa</button>' : ''}
</div>
<div id="tabla-programas"></div>

<div class="vista-header mt-16">
<div>
<h2 style="font-size:16px;">Secciones</h2>
<p>Lista de secciones de ${escapeHtml(nombreProduccion(produccionActiva))} para elegir al crear un viaje.</p>
</div>
${currentUser.rol === 'admin' ? '<button class="btn btn-secundario btn-pequeno" id="btn-add-seccion">+ Añadir sección</button>' : ''}
</div>
<div id="tabla-secciones"></div>
`;
const lista = await obtenerPersonal(produccionActiva, true);
pintarTablaPersonal(lista);
if (currentUser.rol === 'admin') {
$('#btn-add-personal').addEventListener('click', () => { agregandoPersonal = true; pintarTablaPersonal(lista); });
$('#btn-importar-personal').addEventListener('click', () => { importandoPersonal = true; pintarImportPersonal(lista); });
}

const listaProgramas = await obtenerBanco('programas', produccionActiva, true);
pintarTablaBanco('programas', listaProgramas);
const listaSecciones = await obtenerBanco('secciones', produccionActiva, true);
pintarTablaBanco('secciones', listaSecciones);
if (currentUser.rol === 'admin') {
$('#btn-add-programa').addEventListener('click', () => { bancosEstado.programas.agregando = true; pintarTablaBanco('programas', listaProgramas); });
$('#btn-add-seccion').addEventListener('click', () => { bancosEstado.secciones.agregando = true; pintarTablaBanco('secciones', listaSecciones); });
}
}

function normalizarNombreImportado(linea) {
const capitalizarPalabra = (w) => {
if (!w) return w;
if (w === w.toUpperCase()) return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
return w;
};
const normalizarTrozo = (trozo) => trozo.trim().split(/\s+/).filter(Boolean).map(capitalizarPalabra).join(' ');
const partes = linea.split(',');
if (partes.length >= 2) {
const apellidos = normalizarTrozo(partes[0]);
const nombre = normalizarTrozo(partes.slice(1).join(','));
return `${nombre} ${apellidos}`.replace(/\s+/g, ' ').trim();
}
return normalizarTrozo(linea);
}

function pintarImportPersonal(lista) {
const wrap = $('#panel-importar-personal');
if (!wrap) return;
if (!importandoPersonal) { wrap.innerHTML = ''; return; }
wrap.innerHTML = `
<div class="panel">
<div class="panel-titulo">Importar varias personas de golpe</div>
<p class="texto-muted" style="font-size:12.5px; margin:0 0 10px;">
Pega una lista con un nombre por línea (por ejemplo "Apellidos, Nombre", tal cual la tengas).
Se añadirán a <strong>${escapeHtml(nombreProduccion(produccionActiva))}</strong>. Los nombres que ya
estén en la lista de esta producción se saltan automáticamente.
</p>
<textarea id="import-personal-texto" rows="10"
style="width:100%; border:1px solid var(--border); background:var(--surface-2); border-radius:var(--radius-s); padding:10px; font-family:var(--font-mono); font-size:12.5px;"
placeholder="APELLIDOS APELLIDOS, Nombre&#10;APELLIDOS, Nombre"></textarea>
<div class="flex-entre mt-8">
<label class="campo-inline" style="flex-direction:row; align-items:center; gap:8px;">
<span>Tipo</span>
<select id="import-personal-tipo">
<option value="operador" selected>Operador</option>
<option value="redactor">Redactor/a</option>
</select>
</label>
<div>
<button class="btn btn-primario btn-pequeno" id="btn-importar-confirmar">Importar</button>
<button class="btn btn-secundario btn-pequeno" id="btn-importar-cancelar">Cancelar</button>
</div>
</div>
</div>
`;
$('#btn-importar-cancelar').addEventListener('click', () => { importandoPersonal = false; pintarImportPersonal(lista); });
$('#btn-importar-confirmar').addEventListener('click', async () => {
const texto = $('#import-personal-texto').value;
const tipo = $('#import-personal-tipo').value;
const lineas = texto.split('\n').map(l => l.trim()).filter(Boolean);
if (lineas.length === 0) { mostrarToast('Pega al menos un nombre.', true); return; }
const existentes = new Set(lista.map(p => (p.nombre || '').toLowerCase()));
const vistos = new Set();
const nuevos = [];
lineas.forEach(linea => {
const nombre = normalizarNombreImportado(linea);
const clave = nombre.toLowerCase();
if (!nombre || existentes.has(clave) || vistos.has(clave)) return;
vistos.add(clave);
nuevos.push(nombre);
});
if (nuevos.length === 0) { mostrarToast('Todos esos nombres ya estaban en la lista (o no había nada nuevo).', true); return; }
try {
const batch = db.batch();
nuevos.forEach(nombre => {
const ref = db.collection('personal').doc();
batch.set(ref, { produccion: produccionActiva, nombre, tipo, activo: true });
});
await batch.commit();
importandoPersonal = false;
mostrarToast(`${nuevos.length} persona(s) añadida(s).`);
renderVistaPersonal();
} catch (e) {
console.error(e);
mostrarToast('No se pudo importar la lista.', true);
}
});
}

function filaPersonalEdicion(persona) {
const id = persona ? persona.id : 'nueva';
return `<tr data-id="${id}">
<td><input type="text" id="pe-${id}-nombre" value="${escapeAttr(persona ? persona.nombre : '')}" placeholder="Nombre y apellidos"></td>
<td><select id="pe-${id}-tipo">
<option value="operador" ${(!persona || persona.tipo === 'operador') ? 'selected' : ''}>Operador</option>
<option value="redactor" ${persona && persona.tipo === 'redactor' ? 'selected' : ''}>Redactor/a</option>
</select></td>
<td class="col-check"><input type="checkbox" id="pe-${id}-activo" ${!persona || persona.activo !== false ? 'checked' : ''}></td>
<td style="text-align:right;">
<button class="btn btn-primario btn-pequeno" id="pe-${id}-guardar">Guardar</button>
<button class="btn btn-secundario btn-pequeno" id="pe-${id}-cancelar">Cancelar</button>
</td>
</tr>`;
}

function pintarTablaPersonal(lista) {
const wrap = $('#tabla-personal');
const esAdmin = currentUser.rol === 'admin';

const filas = lista.map(p => {
if (esAdmin && personalEditandoId === p.id) return filaPersonalEdicion(p);
return `<tr data-id="${p.id}">
<td>${escapeHtml(p.nombre)}</td>
<td>${p.tipo === 'operador' ? 'Operador' : 'Redactor/a'}</td>
<td>${p.activo !== false ? '<span class="badge badge-ok">Activo</span>' : '<span class="badge badge-neutro">Inactivo</span>'}</td>
<td style="text-align:right;">${esAdmin ? `<button class="btn btn-secundario btn-pequeno btn-editar-personal">Editar</button> <button class="btn btn-peligro btn-pequeno btn-borrar-personal">Eliminar</button>` : ''}</td>
</tr>`;
}).join('');

const filaNueva = (esAdmin && agregandoPersonal) ? filaPersonalEdicion(null) : '';

if (lista.length === 0 && !filaNueva) {
wrap.innerHTML = '<div class="vacio">Todavía no hay nadie en el listado.</div>';
return;
}

wrap.innerHTML = `<div class="tabla-wrap"><table class="tabla-simple">
<thead><tr><th>Nombre</th><th>Tipo</th><th>Estado</th><th></th></tr></thead>
<tbody>${filaNueva}${filas}</tbody>
</table></div>`;

if (!esAdmin) return;

const btnGuardarNueva = document.getElementById('pe-nueva-guardar');
if (btnGuardarNueva) {
btnGuardarNueva.addEventListener('click', async () => {
const nombre = document.getElementById('pe-nueva-nombre').value.trim();
if (!nombre) { mostrarToast('Escribe un nombre.', true); return; }
const tipo = document.getElementById('pe-nueva-tipo').value;
const activo = document.getElementById('pe-nueva-activo').checked;
try {
await db.collection('personal').add({ produccion: produccionActiva, nombre, tipo, activo });
agregandoPersonal = false;
mostrarToast('Añadido.');
renderVistaPersonal();
} catch (e) { console.error(e); mostrarToast('No se pudo guardar.', true); }
});
document.getElementById('pe-nueva-cancelar').addEventListener('click', () => { agregandoPersonal = false; renderVistaPersonal(); });
}

$all('.btn-editar-personal', wrap).forEach(btn => btn.addEventListener('click', (e) => {
personalEditandoId = e.target.closest('tr').dataset.id;
pintarTablaPersonal(lista);
}));

$all('.btn-borrar-personal', wrap).forEach(btn => btn.addEventListener('click', async (e) => {
const id = e.target.closest('tr').dataset.id;
const persona = lista.find(p => p.id === id);
if (!confirm(`¿Eliminar a ${persona.nombre} del listado? Esto no afecta a los viajes ya registrados.`)) return;
try {
await db.collection('personal').doc(id).delete();
mostrarToast('Eliminado.');
renderVistaPersonal();
} catch (e2) { console.error(e2); mostrarToast('No se pudo eliminar.', true); }
}));

lista.filter(p => personalEditandoId === p.id).forEach(p => {
const btnG = document.getElementById(`pe-${p.id}-guardar`);
if (btnG) btnG.addEventListener('click', async () => {
const nombre = document.getElementById(`pe-${p.id}-nombre`).value.trim();
if (!nombre) { mostrarToast('Escribe un nombre.', true); return; }
const tipo = document.getElementById(`pe-${p.id}-tipo`).value;
const activo = document.getElementById(`pe-${p.id}-activo`).checked;
try {
await db.collection('personal').doc(p.id).update({ nombre, tipo, activo });
personalEditandoId = null;
mostrarToast('Guardado.');
renderVistaPersonal();
} catch (e) { console.error(e); mostrarToast('No se pudo guardar.', true); }
});
const btnC = document.getElementById(`pe-${p.id}-cancelar`);
if (btnC) btnC.addEventListener('click', () => { personalEditandoId = null; pintarTablaPersonal(lista); });
});
}

// ============================================================
// Bancos simples (Programas, Secciones) — listas que el administrador
// mantiene para poder elegirlas por desplegable al crear un viaje, igual
// que el banco de Personal pero solo con nombre y estado activo/inactivo.
// ============================================================

const BANCOS_CONFIG = {
programas: { etiqueta: 'Programa', coleccion: 'programas' },
secciones: { etiqueta: 'Sección', coleccion: 'secciones' },
};

let bancosCache = { programas: {}, secciones: {} };
let bancosEstado = {
programas: { agregando: false, editandoId: null },
secciones: { agregando: false, editandoId: null },
};

async function obtenerBanco(tipo, produccionId, forzar = false) {
if (!forzar && bancosCache[tipo][produccionId]) return bancosCache[tipo][produccionId];
const snap = await db.collection(BANCOS_CONFIG[tipo].coleccion).where('produccion', '==', produccionId).get();
const lista = snap.docs.map(d => ({ id: d.id, ...d.data() }))
.sort((a, b) => (a.nombre || '').localeCompare(b.nombre || '', 'es'));
bancosCache[tipo][produccionId] = lista;
return lista;
}

function filaBancoEdicion(tipo, item) {
const id = item ? item.id : 'nuevo';
return `<tr data-id="${id}">
<td><input type="text" id="bk-${tipo}-${id}-nombre" value="${escapeAttr(item ? item.nombre : '')}" placeholder="${escapeAttr(BANCOS_CONFIG[tipo].etiqueta)}"></td>
<td class="col-check"><input type="checkbox" id="bk-${tipo}-${id}-activo" ${!item || item.activo !== false ? 'checked' : ''}></td>
<td style="text-align:right;">
<button class="btn btn-primario btn-pequeno" id="bk-${tipo}-${id}-guardar">Guardar</button>
<button class="btn btn-secundario btn-pequeno" id="bk-${tipo}-${id}-cancelar">Cancelar</button>
</td>
</tr>`;
}

function pintarTablaBanco(tipo, lista) {
const wrap = $(`#tabla-${tipo}`);
if (!wrap) return;
const esAdmin = currentUser.rol === 'admin';
const estado = bancosEstado[tipo];
const etiqueta = BANCOS_CONFIG[tipo].etiqueta;

const filas = lista.map(item => {
if (esAdmin && estado.editandoId === item.id) return filaBancoEdicion(tipo, item);
return `<tr data-id="${item.id}">
<td>${escapeHtml(item.nombre)}</td>
<td>${item.activo !== false ? '<span class="badge badge-ok">Activo</span>' : '<span class="badge badge-neutro">Inactivo</span>'}</td>
<td style="text-align:right;">${esAdmin ? `<button class="btn btn-secundario btn-pequeno btn-editar-banco">Editar</button> <button class="btn btn-peligro btn-pequeno btn-borrar-banco">Eliminar</button>` : ''}</td>
</tr>`;
}).join('');

const filaNueva = (esAdmin && estado.agregando) ? filaBancoEdicion(tipo, null) : '';

if (lista.length === 0 && !filaNueva) {
wrap.innerHTML = `<div class="vacio">Todavía no hay ${etiqueta.toLowerCase()}s en la lista.</div>`;
return;
}

wrap.innerHTML = `<div class="tabla-wrap"><table class="tabla-simple">
<thead><tr><th>${escapeHtml(etiqueta)}</th><th>Estado</th><th></th></tr></thead>
<tbody>${filaNueva}${filas}</tbody>
</table></div>`;

if (!esAdmin) return;

const btnGuardarNueva = document.getElementById(`bk-${tipo}-nuevo-guardar`);
if (btnGuardarNueva) {
btnGuardarNueva.addEventListener('click', async () => {
const nombre = document.getElementById(`bk-${tipo}-nuevo-nombre`).value.trim();
if (!nombre) { mostrarToast('Escribe un nombre.', true); return; }
const activo = document.getElementById(`bk-${tipo}-nuevo-activo`).checked;
try {
await db.collection(BANCOS_CONFIG[tipo].coleccion).add({ produccion: produccionActiva, nombre, activo });
estado.agregando = false;
mostrarToast('Añadido.');
const nuevaLista = await obtenerBanco(tipo, produccionActiva, true);
pintarTablaBanco(tipo, nuevaLista);
} catch (e) { console.error(e); mostrarToast(mensajeErrorFirestore(e, 'No se pudo guardar.'), true); }
});
document.getElementById(`bk-${tipo}-nuevo-cancelar`).addEventListener('click', () => { estado.agregando = false; pintarTablaBanco(tipo, lista); });
}

$all('.btn-editar-banco', wrap).forEach(btn => btn.addEventListener('click', (e) => {
estado.editandoId = e.target.closest('tr').dataset.id;
pintarTablaBanco(tipo, lista);
}));

$all('.btn-borrar-banco', wrap).forEach(btn => btn.addEventListener('click', async (e) => {
const id = e.target.closest('tr').dataset.id;
const item = lista.find(x => x.id === id);
if (!confirm(`¿Eliminar "${item.nombre}" de la lista? Esto no afecta a los viajes ya registrados.`)) return;
try {
await db.collection(BANCOS_CONFIG[tipo].coleccion).doc(id).delete();
mostrarToast('Eliminado.');
const nuevaLista = await obtenerBanco(tipo, produccionActiva, true);
pintarTablaBanco(tipo, nuevaLista);
} catch (e2) { console.error(e2); mostrarToast(mensajeErrorFirestore(e2, 'No se pudo eliminar.'), true); }
}));

lista.filter(item => estado.editandoId === item.id).forEach(item => {
const btnG = document.getElementById(`bk-${tipo}-${item.id}-guardar`);
if (btnG) btnG.addEventListener('click', async () => {
const nombre = document.getElementById(`bk-${tipo}-${item.id}-nombre`).value.trim();
if (!nombre) { mostrarToast('Escribe un nombre.', true); return; }
const activo = document.getElementById(`bk-${tipo}-${item.id}-activo`).checked;
try {
await db.collection(BANCOS_CONFIG[tipo].coleccion).doc(item.id).update({ nombre, activo });
estado.editandoId = null;
mostrarToast('Guardado.');
const nuevaLista = await obtenerBanco(tipo, produccionActiva, true);
pintarTablaBanco(tipo, nuevaLista);
} catch (e) { console.error(e); mostrarToast(mensajeErrorFirestore(e, 'No se pudo guardar.'), true); }
});
const btnC = document.getElementById(`bk-${tipo}-${item.id}-cancelar`);
if (btnC) btnC.addEventListener('click', () => { estado.editandoId = null; pintarTablaBanco(tipo, lista); });
});
}

// ============================================================
// Informes — exportación a Excel y PDF
// ============================================================

let informesEstado = { modo: 'rango', desde: '', hasta: '', viajeId: '' };

async function renderVistaInformes() {
const cont = $('#contenido');
cont.innerHTML = `<div class="vacio">Cargando…</div>`;

// Reutiliza el listado de viajes de la producción activa si ya está en
// caché (viene de la vista "Viajes"); si no, lo carga.
let viajes = viajesCache.filter(v => v.produccion === produccionActiva);
if (viajes.length === 0) {
try {
const snap = await db.collection('viajes').where('produccion', '==', produccionActiva).get();
viajes = snap.docs.map(d => ({ id: d.id, ...d.data() }));
} catch (e) { console.error(e); }
}
viajes.sort((a, b) => (b.fechaInicio || '').localeCompare(a.fechaInicio || ''));

if (informesEstado.viajeId && !viajes.some(v => v.id === informesEstado.viajeId)) informesEstado.viajeId = '';

cont.innerHTML = `
<div class="vista-header">
<div><h2>Informes — ${escapeHtml(nombreProduccion(produccionActiva))}</h2><p>Descarga un desglose de viajes en Excel o PDF.</p></div>
</div>
<div class="panel">
<div style="display:flex; gap:20px; margin-bottom:14px;">
<label class="chk-linea" style="margin-top:0;"><input type="radio" name="inf-modo" value="rango" ${informesEstado.modo === 'rango' ? 'checked' : ''}> Todos los viajes entre fechas</label>
<label class="chk-linea" style="margin-top:0;"><input type="radio" name="inf-modo" value="viaje" ${informesEstado.modo === 'viaje' ? 'checked' : ''}> Un viaje concreto</label>
</div>

<div id="inf-panel-rango" class="filtros" ${informesEstado.modo !== 'rango' ? 'hidden' : ''}>
<div class="campo"><span>Desde</span><input type="date" id="inf-desde" value="${informesEstado.desde}"></div>
<div class="campo"><span>Hasta</span><input type="date" id="inf-hasta" value="${informesEstado.hasta}"></div>
<p class="texto-muted" style="font-size:12px; align-self:center; margin:0;">Deja las fechas vacías para incluir todos los viajes de ${escapeHtml(nombreProduccion(produccionActiva))}.</p>
</div>

<div id="inf-panel-viaje" class="campo" style="max-width:420px;" ${informesEstado.modo !== 'viaje' ? 'hidden' : ''}>
<span>Viaje</span>
<select id="inf-viaje">
<option value="">Selecciona un viaje…</option>
${viajes.map(v => `<option value="${v.id}" ${informesEstado.viajeId === v.id ? 'selected' : ''}>${escapeHtml(v.cobertura || '(sin nombre)')} · ${formatFechaRango(v.fechaInicio, v.fechaFin)}</option>`).join('')}
</select>
${viajes.length === 0 ? '<p class="texto-muted mt-8" style="font-size:12px;">No hay viajes registrados todavía.</p>' : ''}
</div>

<div class="mt-16" style="display:flex; gap:10px; align-items:center;">
<button class="btn btn-primario" id="btn-inf-excel">Descargar Excel</button>
<button class="btn btn-secundario" id="btn-inf-pdf">Descargar PDF</button>
<span id="inf-mensaje" class="texto-muted" style="font-size:12.5px;"></span>
</div>
</div>
`;

$all('input[name="inf-modo"]').forEach(r => r.addEventListener('change', (e) => {
informesEstado.modo = e.target.value;
renderVistaInformes();
}));

const inputDesde = $('#inf-desde');
const inputHasta = $('#inf-hasta');
if (inputDesde) inputDesde.addEventListener('change', (e) => { informesEstado.desde = e.target.value; });
if (inputHasta) inputHasta.addEventListener('change', (e) => { informesEstado.hasta = e.target.value; });
const selViaje = $('#inf-viaje');
if (selViaje) selViaje.addEventListener('change', (e) => { informesEstado.viajeId = e.target.value; });

$('#btn-inf-excel').addEventListener('click', () => generarInforme('excel', viajes));
$('#btn-inf-pdf').addEventListener('click', () => generarInforme('pdf', viajes));
}
