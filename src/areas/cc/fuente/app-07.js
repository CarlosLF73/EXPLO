function abrirPanelOferta(operador) {
const cont = $('#contenido');
let panel = $('#panel-oferta');
if (panel) panel.remove();
panel = document.createElement('div');
panel.id = 'panel-oferta';
panel.className = 'panel panel-oferta mt-16';
panel.innerHTML = `
<div class="panel-titulo">Oferta de viaje a ${escapeHtml(operador)}</div>
<p class="texto-muted" style="font-size:12.5px;">Indica el viaje que le ofreces y qué ha respondido. Lugar y fechas son opcionales, pero si los rellenas quedan guardados en su historial (y, si acepta, se usan para precargar el alta del viaje).</p>
<div class="rejilla-form">
<label>Lugar<input type="text" id="oferta-lugar" placeholder="Lugar del viaje"></label>
<label>Fecha inicio<input type="date" id="oferta-fecha-inicio"></label>
<label>Fecha fin<input type="date" id="oferta-fecha-fin"></label>
</div>
<label class="mt-8">Nota (opcional)<textarea id="oferta-nota-texto" rows="2" placeholder="Motivo, observaciones…"></textarea></label>
<div class="chips mt-16">
${OPCIONES_RESULTADO_OFERTA.map(o => `<button type="button" class="btn btn-secundario btn-pequeno btn-resultado-oferta" data-resultado="${o.key}">${escapeHtml(o.etiqueta)}</button>`).join('')}
<button type="button" class="btn btn-secundario btn-pequeno" id="btn-cancelar-oferta">Cancelar</button>
</div>
`;
cont.appendChild(panel);

$all('.btn-resultado-oferta', panel).forEach(btn => btn.addEventListener('click', () => {
const lugar = $('#oferta-lugar', panel).value.trim();
const fechaInicio = $('#oferta-fecha-inicio', panel).value;
const fechaFin = $('#oferta-fecha-fin', panel).value;
const nota = $('#oferta-nota-texto', panel).value.trim();
confirmarOferta(operador, btn.dataset.resultado, nota, lugar, fechaInicio, fechaFin);
}));
$('#btn-cancelar-oferta', panel).addEventListener('click', () => panel.remove());

panel.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

// Panel con todos los ofrecimientos registrados: los de un operador (si se
// pasa su nombre) o los de toda la producción (nombre null), del más
// reciente al más antiguo. El admin puede eliminar un ofrecimiento (p.ej.
// pruebas o errores); eso no recoloca la cola ni toca viajes ya creados.
function abrirPanelOfrecimientos(nombre) {
const cont = $('#contenido');
const previo = $('#panel-ofrecimientos');
if (previo) previo.remove();

const ofertas = (nombre ? (historialRotacionActual[nombre] || []) : Object.values(historialRotacionActual).flat())
.slice()
.sort((a, b) => (b.creadoEn?.seconds || 0) - (a.creadoEn?.seconds || 0) || (b.fecha || '').localeCompare(a.fecha || ''));
const esAdmin = currentUser.rol === 'admin';
const etiqueta = (key) => (OPCIONES_RESULTADO_OFERTA.find(o => o.key === key) || {}).etiqueta || key;

const panel = document.createElement('div');
panel.id = 'panel-ofrecimientos';
panel.className = 'panel mt-16';
panel.innerHTML = `
<div class="panel-titulo">Ofrecimientos${nombre ? ' de ' + escapeHtml(nombre) : ' de la producción'} (${ofertas.length})</div>
<div class="historial-lista">
${ofertas.length === 0 ? '<div class="vacio">Todavía no hay ofrecimientos registrados.</div>' : ofertas.map(e => `
<div class="historial-item es-${e.resultado}">
<div class="ofrecimiento-cabecera">
<div class="historial-item-titulo">
${nombre ? '' : escapeHtml(e.operador) + ' · '}<span class="resultado-etiqueta resultado-${e.resultado}">${escapeHtml(etiqueta(e.resultado))}</span>
</div>
${esAdmin ? `<button type="button" class="btn btn-secundario btn-pequeno btn-eliminar-ofrecimiento" data-id="${e.id}">Eliminar</button>` : ''}
</div>
<div class="historial-item-meta">${e.fechaInicio ? escapeHtml(formatFechaRango(e.fechaInicio, e.fechaFin)) : 'Fechas sin indicar'}${e.lugar ? ' · ' + escapeHtml(e.lugar) : ''} · ${e.retroactivo ? 'Viaje del' : e.fueraRotacion ? 'Asignado el' : 'Ofrecido el'} ${escapeHtml(formatFechaCorta(e.fecha))}</div>
${e.fueraRotacion ? `<div class="historial-item-meta"><span class="badge badge-warn">Fuera de rotación</span> ${escapeHtml(e.motivo || '')}</div>` : ''}
${e.retroactivo ? '<div class="historial-item-meta"><span class="badge badge-neutro">Registrado a posteriori</span></div>' : ''}
${e.nota ? `<div class="historial-item-nota">${escapeHtml(e.nota)}</div>` : ''}
</div>
`).join('')}
</div>
<div class="chips mt-16"><button type="button" class="btn btn-secundario btn-pequeno" id="btn-cerrar-ofrecimientos">Cerrar</button></div>
`;
cont.appendChild(panel);

$('#btn-cerrar-ofrecimientos', panel).addEventListener('click', () => panel.remove());
$all('.btn-eliminar-ofrecimiento', panel).forEach(btn => btn.addEventListener('click', async () => {
if (rotacionOcupada) return;
if (!confirm('¿Eliminar este ofrecimiento? Desaparece de los contadores e historial y, si era un rechazo o una aceptación, el operador vuelve al puesto que tenía en la cola. No borra ningún viaje ya creado.')) return;
const oferta = ofertas.find(o => o.id === btn.dataset.id);
bloquearRotacion('Eliminando el ofrecimiento…');
try {
await db.collection('ofertasViaje').doc(btn.dataset.id).delete();
await restaurarRotacionTrasEliminar(oferta, oferta ? (historialRotacionActual[oferta.operador] || []) : []);
mostrarToast('Ofrecimiento eliminado.');
await renderVistaRotacion();
abrirPanelOfrecimientos(nombre);
liberarRotacion();
} catch (err) {
console.error(err);
mostrarToast(mensajeErrorFirestore(err, 'No se pudo eliminar.'), true);
liberarRotacion();
}
}));

panel.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

async function confirmarOferta(operador, resultado, nota, lugar, fechaInicio, fechaFin) {
if (rotacionOcupada) return;
bloquearRotacion('Registrando el ofrecimiento…');
try {
const ofertaId = await registrarResultadoOferta(produccionActiva, operador, resultado, nota, lugar, fechaInicio, fechaFin);
const panel = $('#panel-oferta');
if (panel) panel.remove();
if (resultado === 'aceptado') {
// Se lleva lugar/fechas (si se rellenaron) para precargar el alta del
// viaje y no tener que volver a escribirlos.
ofertaPendienteViaje = { ofertaId, operador, produccion: produccionActiva, lugar, fechaInicio, fechaFin };
mostrarToast(`${operador} ha aceptado. Completa los datos del viaje.`);
vistaActual = 'viajes';
viajeAbiertoId = 'nuevo';
renderTopbar();
renderVista();
} else {
mostrarToast('Registrado.');
await renderVistaRotacion();
}
} catch (e) {
console.error(e);
mostrarToast('No se pudo registrar la oferta.', true);
} finally {
liberarRotacion();
}
}

// ============================================================
// Historial por operador — qué viajes ha hecho y a cuáles ha dicho que no
// (de momento sólo laSexta, igual que la Rotación)
// ============================================================

let operadorHistorialSeleccionado = null;

async function renderVistaHistorialOperadores() {
const cont = $('#contenido');
cont.innerHTML = `<div class="vacio">Cargando…</div>`;
let operadores, viajes, ofertas;
try {
const personal = await obtenerPersonal(produccionActiva);
operadores = personal.filter(p => p.tipo === 'operador');

if (operadores.length === 0) {
cont.innerHTML = `
<div class="vista-header">
<div><h2>Historial por operador</h2><p>Viajes realizados y viajes rechazados, por operador.</p></div>
</div>
<div class="vacio">No hay operadores dados de alta todavía en "Personal".</div>
`;
return;
}

const [snapViajes, historialOfertas] = await Promise.all([
db.collection('viajes').where('produccion', '==', produccionActiva).get(),
obtenerHistorialOfertas(produccionActiva),
]);
viajes = snapViajes.docs.map(d => ({ id: d.id, ...d.data() }));
ofertas = historialOfertas;
} catch (e) {
console.error(e);
cont.innerHTML = `
<div class="vista-header">
<div><h2>Historial por operador</h2><p>Viajes realizados y viajes rechazados, por operador.</p></div>
</div>
<div class="vacio">No se pudo cargar el historial${e && e.code === 'permission-denied' ? ' (sin permiso en el área CC)' : ''}. Vuelve a intentarlo.</div>
`;
return;
}

if (!operadorHistorialSeleccionado || !operadores.some(o => o.nombre === operadorHistorialSeleccionado)) {
operadorHistorialSeleccionado = operadores[0].nombre;
}

cont.innerHTML = `
<div class="vista-header">
<div><h2>Historial por operador — ${escapeHtml(nombreProduccion(produccionActiva))}</h2><p>Viajes realizados y viajes a los que ha dicho que no.</p></div>
</div>
<div class="campo historial-selector">
<span>Operador/a</span>
<select id="historial-operador">
${operadores.map(o => `<option value="${escapeAttr(o.nombre)}" ${o.nombre === operadorHistorialSeleccionado ? 'selected' : ''}>${escapeHtml(o.nombre)}</option>`).join('')}
</select>
</div>
<div id="historial-contenido"></div>
`;

$('#historial-operador').addEventListener('change', (e) => {
operadorHistorialSeleccionado = e.target.value;
pintarHistorialOperador(operadorHistorialSeleccionado, viajes, ofertas);
});

pintarHistorialOperador(operadorHistorialSeleccionado, viajes, ofertas);
}

function pintarHistorialOperador(nombre, viajes, ofertas) {
const wrap = $('#historial-contenido');
if (!wrap) return;

const viajesOperador = viajes.filter(v => (v.operadores || []).includes(nombre))
.sort((a, b) => (b.fechaInicio || '').localeCompare(a.fechaInicio || ''));

const eventos = ofertas[nombre] || [];
const rechazados = eventos.filter(e => e.resultado === 'rechazo').slice().reverse(); // más reciente primero
const porPlanning = eventos.filter(e => e.resultado === 'incompatibilidad').slice().reverse();

wrap.innerHTML = `
<div class="historial-columnas">
<div>
<div class="panel-titulo">Viajes realizados (${viajesOperador.length})</div>
<div class="historial-lista">
${viajesOperador.length === 0 ? '<div class="vacio">Sin viajes registrados todavía.</div>' : viajesOperador.map(v => `
<div class="historial-item es-realizado">
<div class="historial-item-titulo">${escapeHtml(v.cobertura || '(sin nombre)')}</div>
<div class="historial-item-meta">${formatFechaRango(v.fechaInicio, v.fechaFin)}${v.lugar ? ' · ' + escapeHtml(v.lugar) : ''}</div>
</div>
`).join('')}
</div>
</div>
<div>
<div class="panel-titulo">Viajes rechazados (${rechazados.length})</div>
<div class="historial-lista">
${rechazados.length === 0 ? '<div class="vacio">No ha rechazado ningún viaje.</div>' : rechazados.map(e => `
<div class="historial-item es-rechazo">
<div class="historial-item-titulo">${e.fechaInicio ? escapeHtml(formatFechaRango(e.fechaInicio, e.fechaFin)) : 'Fechas sin indicar'}${e.lugar ? ' · ' + escapeHtml(e.lugar) : ''}</div>
<div class="historial-item-meta">Ofrecido el ${escapeHtml(formatFechaCorta(e.fecha))}</div>
${e.nota ? `<div class="historial-item-nota">${escapeHtml(e.nota)}</div>` : ''}
</div>
`).join('')}
</div>
</div>
<div>
<div class="panel-titulo">Perdidos por planning (${porPlanning.length})</div>
<div class="historial-lista">
${porPlanning.length === 0 ? '<div class="vacio">Ningún viaje perdido por planning.</div>' : porPlanning.map(e => `
<div class="historial-item es-incompatibilidad">
<div class="historial-item-titulo">${e.fechaInicio ? escapeHtml(formatFechaRango(e.fechaInicio, e.fechaFin)) : 'Fechas sin indicar'}${e.lugar ? ' · ' + escapeHtml(e.lugar) : ''}</div>
<div class="historial-item-meta">Le tocaba el ${escapeHtml(formatFechaCorta(e.fecha))}</div>
${e.nota ? `<div class="historial-item-nota">${escapeHtml(e.nota)}</div>` : ''}
</div>
`).join('')}
</div>
</div>
</div>
`;
}
