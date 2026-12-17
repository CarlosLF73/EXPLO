async function renderDetalleViaje(id) {
const cont = $('#contenido');
cont.innerHTML = `<div class="vacio">Cargando…</div>`;

let snap;
try {
snap = await db.collection('viajes').doc(id).get();
} catch (e) {
console.error(e);
cont.innerHTML = '<div class="vacio">No se pudo abrir este viaje.</div>';
return;
}
if (!snap.exists) {
viajeAbiertoId = null;
mostrarToast('Ese viaje ya no existe.', true);
renderVista();
return;
}
const viaje = { id: snap.id, ...snap.data() };
const personal = await obtenerPersonal(viaje.produccion);
const operadoresDisponibles = personal.filter(p => p.tipo === 'operador');
const programas = await obtenerBanco('programas', viaje.produccion);
const secciones = await obtenerBanco('secciones', viaje.produccion);
const nombresProgramas = listaConValorActual(programas.map(p => p.nombre), viaje.programa);
const nombresSecciones = listaConValorActual(secciones.map(s => s.nombre), viaje.seccion);

cont.innerHTML = `
<div class="flex-entre">
<button class="btn btn-secundario btn-pequeno" id="btn-volver">← Volver a viajes</button>
${currentUser.rol === 'admin' ? '<button class="btn btn-peligro btn-pequeno" id="btn-borrar-viaje">Eliminar viaje</button>' : ''}
</div>

<div class="vista-header mt-16">
<div>
<span class="badge badge-prod" style="--prod-color:${colorProduccion(viaje.produccion)}">${escapeHtml(nombreProduccion(viaje.produccion))}</span>
<h2 class="mt-8">${escapeHtml(viaje.cobertura || '(sin nombre)')}</h2>
<p>${formatFechaRango(viaje.fechaInicio, viaje.fechaFin)} · ${viaje.numJornadas || 0} jornada(s)${viaje.diasDescanso ? ` (${viaje.diasDescanso} de descanso)` : ''}</p>
</div>
</div>

<div class="panel">
<div class="panel-titulo">Datos del viaje</div>
<div class="rejilla-form">
<label>Programa<select id="dv-programa">${opcionesSelect(nombresProgramas, viaje.programa)}</select></label>
<label>Sección<select id="dv-seccion">${opcionesSelect(nombresSecciones, viaje.seccion)}</select></label>
<label>Cobertura<input id="dv-cobertura" type="text" value="${escapeAttr(viaje.cobertura)}"></label>
<label>Lugar del viaje<input id="dv-lugar" type="text" value="${escapeAttr(viaje.lugar)}"></label>
<label>Redactor/a asignado<input id="dv-redactor" type="text" value="${escapeAttr(viaje.redactor)}" placeholder="Nombre del redactor/a"></label>
<label>Transporte ida<select id="dv-transporte-ida">${opcionesSelect(OPCIONES_TRANSPORTE, viaje.transporteIda)}</select></label>
<label>Transporte regreso<select id="dv-transporte-regreso">${opcionesSelect(OPCIONES_TRANSPORTE, viaje.transporteRegreso)}</select></label>
<label>Transporte in situ<select id="dv-transporte-insitu">${opcionesSelect(OPCIONES_TRANSPORTE, viaje.transporteInSitu)}</select></label>
<label style="grid-column:1/-1;">Notas<textarea id="dv-notas" placeholder="Notas...">${escapeHtml(viaje.notas || '')}</textarea></label>
</div>
<div class="mt-16"><button class="btn btn-primario btn-pequeno" id="btn-guardar-viaje">Guardar cambios</button></div>
</div>

<div class="panel">
<div class="panel-titulo">Operadores asignados</div>
<div class="chips" id="chips-operadores">
${(viaje.operadores || []).map(nombre => `<span class="chip">${escapeHtml(nombre)}<button data-nombre="${escapeAttr(nombre)}" class="btn-quitar-operador" title="Quitar">×</button></span>`).join('') || '<span class="texto-muted">Ninguno todavía.</span>'}
</div>
<div class="selector-anadir">
<select id="sel-add-operador">
<option value="">Añadir operador/a…</option>
${operadoresDisponibles.filter(o => !(viaje.operadores || []).includes(o.nombre)).map(o => `<option value="${escapeAttr(o.nombre)}">${escapeHtml(o.nombre)}</option>`).join('')}
</select>
${viaje.produccion === 'la_sexta' ? `<select id="sel-add-motivo"><option value="">Motivo (fuera de rotación)…</option>${MOTIVOS_FUERA_ROTACION.map(m => `<option>${escapeHtml(m)}</option>`).join('')}</select>` : ''}
<button class="btn btn-secundario btn-pequeno" id="btn-add-operador">Añadir</button>
</div>
</div>

<div class="panel">
<div class="flex-entre">
<div class="panel-titulo" style="margin-bottom:0;">Jornadas</div>
<button class="btn btn-secundario btn-pequeno" id="btn-add-jornada">+ Añadir jornada</button>
</div>
<div id="lista-jornadas" class="mt-16"><div class="vacio">Cargando…</div></div>
</div>
`;

$('#btn-volver').addEventListener('click', () => { viajeAbiertoId = null; renderVista(); });

if (currentUser.rol === 'admin') {
$('#btn-borrar-viaje').addEventListener('click', async () => {
if (!confirm(`¿Eliminar definitivamente el viaje "${viaje.cobertura}"? Se borrarán también todas sus jornadas.`)) return;
try {
const jSnap = await db.collection('viajes').doc(id).collection('jornadas').get();
const batch = db.batch();
jSnap.docs.forEach(d => batch.delete(d.ref));
batch.delete(db.collection('viajes').doc(id));
await batch.commit();
await desligarOfertasViaje(id, viaje);
mostrarToast('Viaje eliminado.');
viajeAbiertoId = null;
renderVista();
} catch (e) { console.error(e); mostrarToast('No se pudo eliminar.', true); }
});
}

$('#btn-guardar-viaje').addEventListener('click', async () => {
const datos = {
programa: $('#dv-programa').value.trim(),
seccion: $('#dv-seccion').value.trim(),
cobertura: $('#dv-cobertura').value.trim() || '(sin nombre)',
lugar: $('#dv-lugar').value.trim(),
redactor: $('#dv-redactor').value.trim(),
transporteIda: $('#dv-transporte-ida').value,
transporteRegreso: $('#dv-transporte-regreso').value,
transporteInSitu: $('#dv-transporte-insitu').value,
notas: $('#dv-notas').value,
actualizadoEn: firebase.firestore.FieldValue.serverTimestamp(),
};
try {
await db.collection('viajes').doc(id).update(datos);
mostrarToast('Cambios guardados.');
renderDetalleViaje(id);
} catch (e) { console.error(e); mostrarToast('No se pudo guardar.', true); }
});

$('#btn-add-operador').addEventListener('click', async () => {
const nombre = $('#sel-add-operador').value;
if (!nombre) return;
const selMotivo = $('#sel-add-motivo');
if (selMotivo && !selMotivo.value) { mostrarToast('Indica el motivo: el operador se anota como asignado fuera de rotación.', true); return; }
try {
await db.collection('viajes').doc(id).update({ operadores: firebase.firestore.FieldValue.arrayUnion(nombre) });
if (selMotivo) await asegurarOfertasViaje(id, { ...viaje, operadores: [...(viaje.operadores || []), nombre] }, selMotivo.value);
renderDetalleViaje(id);
} catch (e) { console.error(e); mostrarToast('No se pudo añadir.', true); }
});

$all('.btn-quitar-operador').forEach(btn => btn.addEventListener('click', async (e) => {
const nombre = e.target.dataset.nombre;
try {
await db.collection('viajes').doc(id).update({ operadores: firebase.firestore.FieldValue.arrayRemove(nombre) });
await desligarOfertasViaje(id, viaje, nombre);
renderDetalleViaje(id);
} catch (err) { console.error(err); mostrarToast('No se pudo quitar.', true); }
}));

$('#btn-add-jornada').addEventListener('click', async () => {
try {
const jSnap = await db.collection('viajes').doc(id).collection('jornadas').get();
const existentes = jSnap.docs.map(d => d.data());
const fechas = existentes.map(d => d.fecha).filter(Boolean).sort();
let siguienteFecha = viaje.fechaInicio || hoy();
if (fechas.length) {
const ultima = new Date(fechas[fechas.length - 1] + 'T00:00:00');
ultima.setDate(ultima.getDate() + 1);
siguienteFecha = fechaLocalISO(ultima);
}
const maxOrden = existentes.reduce((m, d) => Math.max(m, d.orden || 0), 0);
await db.collection('viajes').doc(id).collection('jornadas').add({
fecha: siguienteFecha, nuestro: {}, plataforma: {}, orden: maxOrden + 1,
});
await recalcularAgregadosViaje(id);
renderDetalleViaje(id);
} catch (e) { console.error(e); mostrarToast('No se pudo añadir la jornada.', true); }
});

await cargarYPintarJornadas(id);
}
