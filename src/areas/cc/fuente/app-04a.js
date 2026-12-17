function pintarStatsViajes(lista) {
const wrap = $('#stats-viajes');
if (!wrap) return;
const totalViajes = lista.length;
const totalJornadas = lista.reduce((s, v) => s + (v.numJornadas || 0), 0);

// El rango de meses para la media usa el filtro de fechas si está puesto;
// si no, el rango real cubierto por los viajes que se están mostrando.
const fechasInicio = lista.map(v => v.fechaInicio).filter(Boolean);
const fechasFin = lista.map(v => v.fechaFin).filter(Boolean);
const rangoDesde = filtrosViajes.desde || (fechasInicio.length ? fechasInicio.reduce((a, b) => (a < b ? a : b)) : null);
const rangoHasta = filtrosViajes.hasta || (fechasFin.length ? fechasFin.reduce((a, b) => (a > b ? a : b)) : null);
const meses = numMesesEnRango(rangoDesde, rangoHasta);

const mediaViajesMes = meses > 0 ? round2(totalViajes / meses) : null;
const mediaJornadasViaje = totalViajes > 0 ? round2(totalJornadas / totalViajes) : null;

const stats = [
['Viajes', totalViajes],
['Jornadas', totalJornadas],
['Media viajes/mes', formatDecimal(mediaViajesMes)],
['Media jornadas/viaje', formatDecimal(mediaJornadasViaje)],
];
wrap.innerHTML = stats.map(([label, val]) => `
<div class="stat-tile"><div class="stat-valor">${val}</div><div class="stat-etiqueta">${label}</div></div>
`).join('');
}

function pintarListaViajes(lista) {
const filtrados = filtrarViajes(lista);
pintarStatsViajes(filtrados);
const wrap = $('#lista-viajes');
if (!wrap) return;
if (filtrados.length === 0) {
wrap.innerHTML = '<div class="vacio">No hay viajes que coincidan con los filtros.</div>';
return;
}
wrap.innerHTML = filtrados.map(v => {
const claseHd = claseHD(v.descansoMinEntreTurnos);
const tituloHd = claseHd ? `Descanso mínimo entre turnos: ${formatHoras(v.descansoMinEntreTurnos)}` : 'Descanso entre turnos: sin datos suficientes';
return `
<div class="tarjeta-viaje" style="--prod-color:${colorProduccion(v.produccion)}" data-id="${v.id}">
<div>
<div class="tarjeta-viaje-titulo">
<span>${escapeHtml(v.cobertura || '(sin nombre)')}</span>
${claseHd ? `<span class="badge-hd ${claseHd}" title="${escapeAttr(tituloHd)}">HD</span>` : ''}
</div>
<div class="tarjeta-viaje-sub">${escapeHtml(v.programa || '')}${v.seccion ? ' · ' + escapeHtml(v.seccion) : ''}${v.lugar ? ' · ' + escapeHtml(v.lugar) : ''}</div>
<div class="tarjeta-viaje-sub">${(v.operadores || []).map(escapeHtml).join(', ') || 'Sin operador asignado'}</div>
</div>
<div class="tarjeta-viaje-meta">
<div class="meta-item"><div class="meta-valor">${formatFechaRango(v.fechaInicio, v.fechaFin)}</div><div class="meta-etiqueta">Fechas</div></div>
<div class="meta-item"><div class="meta-valor">${v.numJornadas || 0}</div><div class="meta-etiqueta">Jornadas</div></div>
${v.diasDescanso ? `<div class="meta-item"><div class="meta-valor">${v.diasDescanso}</div><div class="meta-etiqueta">Descanso</div></div>` : ''}
<div class="meta-item"><div class="meta-valor">${formatHoras(v.totalHorasNuestro)}</div><div class="meta-etiqueta">Horas (nuestro)</div></div>
<div class="meta-item"><div class="meta-valor">${formatHoras(v.totalHorasPlataforma)}</div><div class="meta-etiqueta">Horas (plataf.)</div></div>
</div>
</div>
`;
}).join('');
$all('.tarjeta-viaje', wrap).forEach(el => el.addEventListener('click', () => {
viajeAbiertoId = el.dataset.id;
renderVista();
}));
}

async function renderVistaViajes() {
if (viajeAbiertoId === 'nuevo') { renderFormNuevoViaje(); return; }
if (viajeAbiertoId) { renderDetalleViaje(viajeAbiertoId); return; }

const cont = $('#contenido');
cont.innerHTML = `
<div class="vista-header">
<div><h2>Viajes — ${escapeHtml(nombreProduccion(produccionActiva))}</h2><p>Coberturas y desplazamientos registrados.</p></div>
<button class="btn btn-primario" id="btn-nuevo-viaje">+ Nuevo viaje</button>
</div>
<div id="stats-viajes" class="stats-fila"></div>
<div class="filtros">
<div class="campo"><span>Buscar</span><input type="text" id="f-texto" placeholder="Cobertura, programa, lugar…" value="${escapeAttr(filtrosViajes.texto)}"></div>
<div class="campo"><span>Operador/a</span><select id="f-operador"><option value="">Todos</option></select></div>
<div class="campo"><span>Desde</span><input type="date" id="f-desde" value="${filtrosViajes.desde}"></div>
<div class="campo"><span>Hasta</span><input type="date" id="f-hasta" value="${filtrosViajes.hasta}"></div>
<button class="btn btn-secundario" id="btn-limpiar-filtros">Limpiar filtros</button>
</div>
<div id="lista-viajes" class="lista-viajes"><div class="vacio">Cargando…</div></div>
`;

$('#btn-nuevo-viaje').addEventListener('click', () => { viajeAbiertoId = 'nuevo'; renderVista(); });
$('#btn-limpiar-filtros').addEventListener('click', () => {
filtrosViajes = { texto: '', operador: '', desde: '', hasta: '' };
renderVistaViajes();
});

const personal = await obtenerPersonal(produccionActiva);
const operadores = personal.filter(p => p.tipo === 'operador');
const selOp = $('#f-operador');
selOp.innerHTML = '<option value="">Todos</option>' + operadores.map(o =>
`<option value="${escapeAttr(o.nombre)}" ${filtrosViajes.operador === o.nombre ? 'selected' : ''}>${escapeHtml(o.nombre)}</option>`
).join('');

$('#f-texto').addEventListener('input', debounce((e) => { filtrosViajes.texto = e.target.value; pintarListaViajes(viajesCache); }, 250));
selOp.addEventListener('change', (e) => { filtrosViajes.operador = e.target.value; pintarListaViajes(viajesCache); });
$('#f-desde').addEventListener('change', (e) => { filtrosViajes.desde = e.target.value; pintarListaViajes(viajesCache); });
$('#f-hasta').addEventListener('change', (e) => { filtrosViajes.hasta = e.target.value; pintarListaViajes(viajesCache); });

try {
const snap = await db.collection('viajes').where('produccion', '==', produccionActiva).get();
viajesCache = snap.docs.map(d => ({ id: d.id, ...d.data() }));
viajesCache.sort((a, b) => (b.fechaInicio || '').localeCompare(a.fechaInicio || ''));
pintarListaViajes(viajesCache);
} catch (e) {
console.error(e);
$('#lista-viajes').innerHTML = '<div class="vacio">No se pudieron cargar los viajes.</div>';
}
}

// ============================================================
// Viajes — alta y detalle
// ============================================================

async function renderFormNuevoViaje() {
const cont = $('#contenido');
cont.innerHTML = `<div class="vacio">Cargando…</div>`;
const personal = await obtenerPersonal(produccionActiva);
const operadoresDisponibles = personal.filter(p => p.tipo === 'operador');
const redactoresDisponibles = personal.filter(p => p.tipo === 'redactor');
const programas = await obtenerBanco('programas', produccionActiva);
const secciones = await obtenerBanco('secciones', produccionActiva);
const nombresProgramas = programas.map(p => p.nombre);
const nombresSecciones = secciones.map(s => s.nombre);

// Si venimos de aceptar una oferta en la cola de rotación, el viaje se
// precarga con ese operador y, al crearse, quedará enlazado a esa oferta.
const oferta = (ofertaPendienteViaje && ofertaPendienteViaje.produccion === produccionActiva)
? ofertaPendienteViaje : null;
let operadoresSeleccionados = oferta && operadoresDisponibles.some(o => o.nombre === oferta.operador)
? [oferta.operador] : [];

cont.innerHTML = `
<button class="btn btn-secundario btn-pequeno" id="btn-volver">← Volver a viajes</button>
<div class="panel mt-16">
<div class="panel-titulo">Nuevo viaje — ${escapeHtml(nombreProduccion(produccionActiva))}</div>
${oferta ? `<div class="badge badge-ok mb-8">Vinculado a la oferta de rotación aceptada por ${escapeHtml(oferta.operador)}</div>` : ''}
<div class="rejilla-form">
<label>Programa<select id="nv-programa">${opcionesSelect(nombresProgramas, '')}</select></label>
<label>Sección<select id="nv-seccion">${opcionesSelect(nombresSecciones, '')}</select></label>
<label>Cobertura (nombre identificativo)<input id="nv-cobertura" type="text"></label>
<label>Lugar del viaje<input id="nv-lugar" type="text" value="${escapeAttr(oferta && oferta.lugar ? oferta.lugar : '')}"></label>
<label>Fecha inicio<input id="nv-fecha-inicio" type="date" value="${oferta && oferta.fechaInicio ? oferta.fechaInicio : ''}"></label>
<label>Fecha fin<input id="nv-fecha-fin" type="date" value="${oferta && oferta.fechaFin ? oferta.fechaFin : ''}"></label>
<label>Redactor/a asignado<input id="nv-redactor" type="text" list="nv-redactores-datalist" placeholder="Nombre del redactor/a"></label>
</div>
<datalist id="nv-redactores-datalist">
${redactoresDisponibles.map(r => `<option value="${escapeAttr(r.nombre)}">`).join('')}
</datalist>
${nombresProgramas.length === 0 || nombresSecciones.length === 0
? `<p class="texto-muted mt-8" style="font-size:12px;">Puedes dar de alta programas y secciones desde la pestaña "Personal".</p>`
: ''}

<div class="mt-16">
<div style="font-weight:600; font-size:13px; margin-bottom:6px;">Operador/es asignado/s</div>
<div id="nv-operadores-wrap"></div>
</div>

${produccionActiva === 'la_sexta' && !oferta ? `
<div class="rotacion-aviso mt-16" style="flex-direction:column; align-items:stretch;">
<span><strong>Este viaje no viene de la rotación.</strong> Lo normal es ofrecerlo primero desde la pestaña "Rotación".
Si se asigna directamente, indica el motivo: quedará en el historial de cada operador como viaje hecho fuera de rotación y bajarán al final de la cola.</span>
<div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
<button type="button" class="btn btn-primario btn-pequeno" id="btn-ir-rotacion">Ir a Rotación para ofrecerlo</button>
<select id="nv-motivo"><option value="">Motivo para asignarlo fuera de rotación…</option>${MOTIVOS_FUERA_ROTACION.map(m => `<option>${escapeHtml(m)}</option>`).join('')}</select>
<input type="text" id="nv-motivo-texto" placeholder="Detalle (opcional)" style="flex:1; min-width:180px;">
</div>
</div>` : ''}
${produccionActiva === 'la_sexta' && oferta ? `<p class="texto-muted mt-8" style="font-size:12px;">Si añades más operadores además de ${escapeHtml(oferta.operador)}, se anotarán como asignados al viaje fuera de rotación.</p>` : ''}

<p class="texto-muted mt-8" style="font-size:12px;">
Al crear el viaje se generará automáticamente una jornada (plegada) para cada día del rango de fechas indicado.
Podrás añadir el transporte y más jornadas después.
</p>
<div class="mt-16"><button class="btn btn-primario" id="btn-crear-viaje">Crear viaje</button></div>
</div>
`;

function pintarOperadoresSelector() {
const wrap = $('#nv-operadores-wrap');
const disponibles = operadoresDisponibles.filter(o => !operadoresSeleccionados.includes(o.nombre));
wrap.innerHTML = `
<div class="chips mb-8">
${operadoresSeleccionados.map(nombre => `<span class="chip">${escapeHtml(nombre)}<button type="button" data-nombre="${escapeAttr(nombre)}" class="btn-quitar-nv-operador" title="Quitar">×</button></span>`).join('') || '<span class="texto-muted" style="font-size:12.5px;">Ninguno todavía.</span>'}
</div>
<div class="selector-anadir">
<input type="text" id="nv-op-buscar" list="nv-operadores-datalist" placeholder="Buscar operador/a…" autocomplete="off">
<datalist id="nv-operadores-datalist">
${disponibles.map(o => `<option value="${escapeAttr(o.nombre)}">`).join('')}
</datalist>
<button type="button" class="btn btn-secundario btn-pequeno" id="btn-nv-add-operador">Añadir</button>
</div>
${operadoresDisponibles.length === 0 ? '<p class="texto-muted mt-8" style="font-size:12px;">No hay operadores dados de alta todavía en "Personal".</p>' : ''}
`;
const input = $('#nv-op-buscar');
const anadir = () => {
const valor = input.value.trim();
if (!valor) return;
const match = disponibles.find(o => o.nombre.toLowerCase() === valor.toLowerCase());
if (!match) { mostrarToast('Selecciona un operador de la lista.', true); return; }
operadoresSeleccionados.push(match.nombre);
pintarOperadoresSelector();
};
$('#btn-nv-add-operador').addEventListener('click', anadir);
input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); anadir(); } });
$all('.btn-quitar-nv-operador', wrap).forEach(btn => btn.addEventListener('click', () => {
operadoresSeleccionados = operadoresSeleccionados.filter(n => n !== btn.dataset.nombre);
pintarOperadoresSelector();
}));
}
pintarOperadoresSelector();

$('#btn-volver').addEventListener('click', () => {
if (oferta && !confirm(`${oferta.operador} aceptó este viaje en la rotación. Si vuelves sin crearlo, el ofrecimiento queda aceptado pero sin viaje (podrás enlazarlo después desde "Revisar coherencia"). ¿Volver igualmente?`)) return;
ofertaPendienteViaje = null; viajeAbiertoId = null; renderVista();
});
const btnIrRotacion = $('#btn-ir-rotacion');
if (btnIrRotacion) btnIrRotacion.addEventListener('click', () => { viajeAbiertoId = null; vistaActual = 'rotacion'; renderTopbar(); renderVista(); });
const btnCrearViaje = $('#btn-crear-viaje');
btnCrearViaje.addEventListener('click', async () => {
// Guarda contra doble creación del viaje: si el botón ya está deshabilitado
// es que hay una creación en marcha (p.ej. un doble clic, o un clic
// mientras la conexión va lenta) y no hay que volver a lanzarla, porque
// eso es lo que estaba generando viajes duplicados.
if (btnCrearViaje.disabled) return;
const cobertura = $('#nv-cobertura').value.trim();
if (!cobertura) { mostrarToast('Ponle un nombre a la cobertura.', true); return; }
const fechaInicio = $('#nv-fecha-inicio').value;
const fechaFin = $('#nv-fecha-fin').value;
if (!fechaInicio || !fechaFin) { mostrarToast('Indica la fecha de inicio y la de fin del viaje.', true); return; }
if (fechaFin < fechaInicio) { mostrarToast('La fecha de fin no puede ser anterior a la de inicio.', true); return; }
const fechas = generarFechasRango(fechaInicio, fechaFin);
if (fechas.length === 0) { mostrarToast('El rango de fechas no es válido.', true); return; }
let motivoFuera = '';
if (produccionActiva === 'la_sexta' && !oferta) {
motivoFuera = $('#nv-motivo').value;
if (!motivoFuera) { mostrarToast('Indica el motivo para asignar el viaje fuera de rotación (o ve a Rotación para ofrecerlo).', true); return; }
const detalle = $('#nv-motivo-texto').value.trim();
if (detalle) motivoFuera += ' · ' + detalle;
}
btnCrearViaje.disabled = true;
btnCrearViaje.textContent = 'Creando…';
const datos = {
produccion: produccionActiva,
programa: $('#nv-programa').value,
seccion: $('#nv-seccion').value,
cobertura,
lugar: $('#nv-lugar').value.trim(),
operadores: [...operadoresSeleccionados],
redactor: $('#nv-redactor').value.trim(),
transporteIda: '', transporteRegreso: '', transporteInSitu: '',
notas: '',
numJornadas: 0, fechaInicio, fechaFin,
totalHorasNuestro: 0, totalHorasPlataforma: 0, totalDietas: 0, totalPlusViaje: 0,
ofertaOrigenId: oferta ? oferta.ofertaId : null,
creadoPor: currentUser.uid,
creadoEn: firebase.firestore.FieldValue.serverTimestamp(),
actualizadoEn: firebase.firestore.FieldValue.serverTimestamp(),
};
try {
const ref = await db.collection('viajes').add(datos);
const batch = db.batch();
fechas.forEach((fecha, i) => {
const jRef = ref.collection('jornadas').doc();
batch.set(jRef, { fecha, nuestro: {}, plataforma: {}, orden: i });
});
await batch.commit();
await recalcularAgregadosViaje(ref.id);
if (oferta) await db.collection('ofertasViaje').doc(oferta.ofertaId).update({ viajeId: ref.id });
// Cada operador del viaje queda con su ofrecimiento (el aceptado de la rotación
// o uno "fuera de rotación" con el motivo indicado).
await asegurarOfertasViaje(ref.id, { ...datos, ofertaOrigenId: oferta ? oferta.ofertaId : null },
oferta ? `Añadido al viaje aceptado por ${oferta.operador}` : motivoFuera);
if (oferta) {
// Enlaza también desde el lado de la oferta de rotación, para poder
// llegar al viaje desde su historial.
db.collection('ofertasViaje').doc(oferta.ofertaId).update({ viajeId: ref.id }).catch(e => console.error(e));
ofertaPendienteViaje = null;
}
mostrarToast(`Viaje creado con ${fechas.length} jornada${fechas.length === 1 ? '' : 's'}.`);
viajeAbiertoId = ref.id;
renderVista();
} catch (e) {
console.error(e);
mostrarToast('No se pudo crear el viaje.', true);
btnCrearViaje.disabled = false;
btnCrearViaje.textContent = 'Crear viaje';
}
});
}
