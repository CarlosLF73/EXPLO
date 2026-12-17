// ============================================================
// Jornadas
// ============================================================

// Para jornadas que ya tienen guardadas hora de comienzo y hora final de
// plataforma pero nunca llegaron a tener un total guardado (por ejemplo,
// días rellenados antes de que el total se calculara solo, o simplemente
// porque nunca se pulsó "Guardar jornada" tras rellenar esas horas), calcula
// y guarda ese total automáticamente. Así el resumen de horas de plataforma
// del viaje (en la tarjeta de la lista de viajes) queda correcto en cuanto
// se abre el viaje, sin tener que entrar día por día a guardar cada uno.
async function backfillTotalesPlataforma(viajeId, jornadas) {
const pendientes = jornadas.filter(j => {
if (j.descanso) return false;
const p = j.plataforma || {};
const totalVacio = p.totalHoras === undefined || p.totalHoras === null || p.totalHoras === '';
return totalVacio && p.horaComienzo && p.horaFin;
});
if (pendientes.length === 0) return false;
try {
const batch = db.batch();
let huboAlguna = false;
pendientes.forEach(j => {
const sugerido = calcularSugerenciaPlataforma(j.plataforma);
if (sugerido !== null) {
batch.update(db.collection('viajes').doc(viajeId).collection('jornadas').doc(j.id), { 'plataforma.totalHoras': sugerido });
huboAlguna = true;
}
});
if (!huboAlguna) return false;
await batch.commit();
await recalcularAgregadosViaje(viajeId);
return true;
} catch (e) {
console.error(e);
return false;
}
}

async function cargarYPintarJornadas(viajeId) {
const wrap = $('#lista-jornadas');
if (!wrap) return;
const snap = await db.collection('viajes').doc(viajeId).collection('jornadas').get();
let jornadas = snap.docs.map(d => ({ id: d.id, ...d.data() }))
.sort((a, b) => (a.fecha || '').localeCompare(b.fecha || '') || ((a.orden || 0) - (b.orden || 0)));
if (jornadas.length === 0) {
wrap.innerHTML = '<div class="vacio">Todavía no hay jornadas. Añade la primera con el botón de arriba.</div>';
return;
}
const seActualizaron = await backfillTotalesPlataforma(viajeId, jornadas);
if (seActualizaron) {
const snap2 = await db.collection('viajes').doc(viajeId).collection('jornadas').get();
jornadas = snap2.docs.map(d => ({ id: d.id, ...d.data() }))
.sort((a, b) => (a.fecha || '').localeCompare(b.fecha || '') || ((a.orden || 0) - (b.orden || 0)));
}
wrap.innerHTML = jornadas.map((j, i) => pintarJornadaHtml(j, i, jornadas[i - 1] || null)).join('');
jornadas.forEach((j, i) => engancharEventosJornada(viajeId, j, jornadas, i));
}

function pintarJornadaHtml(j, index, jornadaAnterior) {
const n = migrarNuestroLegacy(j.nuestro);
const p = j.plataforma || {};
const totalN = calcularTotalNuestro(n);
const totalGrab = calcularHorasGrabacion(n, totalN);
const totalDescanso = sumaDescansos(n);
const descansoEntreTurnos = horasDescansoEntreTurnos(jornadaAnterior, j);
const abierto = jornadasExpandidas.has(j.id);
const totalPNum = (p.totalHoras === undefined || p.totalHoras === null || p.totalHoras === '') ? null : parseFloat(p.totalHoras);
const discrepancia = (totalN !== null && totalPNum !== null && !Number.isNaN(totalPNum) && Math.abs(totalN - totalPNum) >= 0.25);

const tramosHtml = [0, 1, 2].map(i => `
<div class="tramo-par">
<div class="campo-tramo campo-cobertura">
<span class="tramo-titulo">Cobertura ${i + 1}</span>
<div class="tramo-horas">
<label>Inicio<input type="time" id="j-${j.id}-n-cob${i}-inicio" value="${(n.coberturas[i] && n.coberturas[i].inicio) || ''}"></label>
<label>Fin<input type="time" id="j-${j.id}-n-cob${i}-fin" value="${(n.coberturas[i] && n.coberturas[i].fin) || ''}"></label>
</div>
</div>
<div class="campo-tramo campo-descanso">
<span class="tramo-titulo">Descanso / comida</span>
<div class="tramo-horas">
<label>Inicio<input type="time" id="j-${j.id}-n-desc${i}-inicio" value="${(n.descansos[i] && n.descansos[i].inicio) || ''}"></label>
<label>Fin<input type="time" id="j-${j.id}-n-desc${i}-fin" value="${(n.descansos[i] && n.descansos[i].fin) || ''}"></label>
</div>
</div>
</div>
`).join('');

return `
<div class="jornada" data-id="${j.id}">
<div class="jornada-cabecera" data-toggle="${j.id}">
<div class="jornada-cabecera-izq">
<span class="jornada-numero">${index + 1}</span>
<span>${j.fecha ? formatFechaCorta(j.fecha) : 'Sin fecha'}</span>
${j.descanso ? '<span class="badge-descanso-dia">Día de descanso</span>' : ''}
${!j.descanso && descansoEntreTurnos !== null ? `<span class="badge-descanso-turnos">Descanso entre turnos: ${formatHoras(descansoEntreTurnos)}</span>` : ''}
</div>
<div class="jornada-resumen">
${j.descanso ? '<span class="texto-muted">Sin cobertura, no se registran horas.</span>' : `
<span><span class="r-etiqueta">Trabajadas</span><span class="r-valor">${formatHoras(totalN)}</span></span>
<span><span class="r-etiqueta">Grabación</span><span class="r-valor">${formatHoras(totalGrab)}</span></span>
<span><span class="r-etiqueta">Descanso</span><span class="r-valor">${formatHoras(totalDescanso)}</span></span>
<span><span class="r-etiqueta">Plataforma</span><span class="r-valor">${formatHoras(totalPNum)}</span></span>
${discrepancia ? '<span class="badge badge-warn">⚠ Discrepancia</span>' : ''}
`}
</div>
</div>
${abierto ? `
<div class="jornada-cuerpo">
<label class="chk-linea" style="grid-column:1/-1; margin-top:0;">
<input type="checkbox" id="j-${j.id}-descanso" ${j.descanso ? 'checked' : ''}> Día de descanso (sin cobertura; no se registran horas de trabajo)
</label>
<label class="campo-inline" style="grid-column:1/-1; max-width:220px;">Fecha<input type="date" id="j-${j.id}-fecha" value="${j.fecha || ''}"></label>

<div id="j-${j.id}-bloque-nuestro" class="registro-bloque bloque-nuestro" ${j.descanso ? 'hidden' : ''}>
<h4>Nuestro registro</h4>

<div class="campos-clave mt-8">
<label class="campo-clave">Inicio jornada<input type="time" id="j-${j.id}-n-salida" value="${n.horaSalida || ''}"></label>
<label class="campo-clave">Fin de jornada<input type="time" id="j-${j.id}-n-finjornada" value="${n.horaFinJornada || ''}"></label>
</div>

${descansoEntreTurnos !== null ? `<div class="aviso-descanso-turnos mt-8">Descanso entre turnos desde la jornada anterior: <strong>${formatHoras(descansoEntreTurnos)}</strong></div>` : ''}

<div class="tramos-jornada mt-16">${tramosHtml}</div>

<div class="campos-hora mt-16">
<label class="campo-inline">Llegada al hotel<input type="time" id="j-${j.id}-n-hotel" value="${n.horaLlegadaHotel || ''}"></label>
</div>

<div class="total-horas-linea"><span>Total horas trabajadas</span><span class="valor">${formatHoras(totalN)}</span></div>
<div class="total-horas-linea"><span>Total horas grabación</span><span class="valor">${formatHoras(totalGrab)}</span></div>
</div>

<div id="j-${j.id}-bloque-plataforma" class="registro-bloque bloque-plataforma" ${j.descanso ? 'hidden' : ''}>
<h4>Plataforma (oficial)</h4>
<div class="campos-hora">
<label class="campo-inline">Hora comienzo<input type="time" id="j-${j.id}-p-comienzo" value="${p.horaComienzo || ''}"></label>
<label class="campo-inline">Hora final<input type="time" id="j-${j.id}-p-fin" value="${p.horaFin || ''}"></label>
<label class="campo-inline">Descanso (horas)<input type="number" step="0.25" min="0" id="j-${j.id}-p-descanso" value="${p.descansoHoras !== undefined ? p.descansoHoras : ''}"></label>
<label class="campo-inline">Total horas (plataforma)<input type="number" step="0.25" min="0" id="j-${j.id}-p-total" value="${p.totalHoras !== undefined && p.totalHoras !== null ? p.totalHoras : ''}"></label>
</div>
<button type="button" class="btn btn-secundario btn-pequeno mt-8" id="j-${j.id}-btn-calcular">Sugerir total a partir de las horas</button>
<label class="chk-linea"><input type="checkbox" id="j-${j.id}-p-plusviaje" ${p.plusViaje ? 'checked' : ''}> Plus viaje</label>
<label class="chk-linea"><input type="checkbox" id="j-${j.id}-p-liveu" ${p.liveU ? 'checked' : ''}> LiveU</label>
<label class="chk-linea"><input type="checkbox" id="j-${j.id}-p-plusfs" ${p.plusFS ? 'checked' : ''}> Plus FS</label>
<label class="chk-linea"><input type="checkbox" id="j-${j.id}-p-noct" ${p.noct ? 'checked' : ''}> Noct</label>
<label class="chk-linea"><input type="checkbox" id="j-${j.id}-p-plusviajesp" ${p.plusViajeSP ? 'checked' : ''}> Plus Viaje SP</label>
<label class="chk-linea"><input type="checkbox" id="j-${j.id}-p-jornadaxtra" ${p.jornadaXtra ? 'checked' : ''}> Jornada Xtra</label>
<label class="chk-linea"><input type="checkbox" id="j-${j.id}-p-jornadaxtrafuera" ${p.jornadaXtraFueraTurno ? 'checked' : ''}> Jornada Xtra fuera de turno</label>
<label class="chk-linea"><input type="checkbox" id="j-${j.id}-p-festivo" ${p.festivo ? 'checked' : ''}> Festivo</label>
<div class="grupo-dietas mt-8">
<div class="grupo-dietas-titulo">Dieta</div>
<div class="grupo-dietas-opciones">
${OPCIONES_DIETA.map(o => `<label class="chk-linea"><input type="checkbox" id="j-${j.id}-p-dieta-${o.key}" ${(p.dietas && p.dietas[o.key]) ? 'checked' : ''}> ${escapeHtml(o.etiqueta)}</label>`).join('')}
</div>
</div>
${discrepancia ? `<div class="aviso-discrepancia">⚠ El total de la plataforma difiere de nuestro registro en ${formatHoras(Math.abs(totalN - totalPNum))}.</div>` : ''}
</div>

<div id="j-${j.id}-nota-descanso" class="aviso-descanso-turnos" style="grid-column:1/-1;" ${j.descanso ? '' : 'hidden'}>
Este día está marcado como descanso: no se registran horas de trabajo ni de plataforma.
</div>

<label class="campo-inline full" style="grid-column:1/-1;">Notas del día<textarea id="j-${j.id}-n-notas" rows="2" placeholder="Notas (opcional)...">${escapeHtml(n.notas || '')}</textarea></label>

<div class="jornada-acciones" style="grid-column:1/-1;">
<button class="btn btn-primario btn-pequeno" id="j-${j.id}-btn-guardar">Guardar jornada</button>
<button class="btn btn-peligro btn-pequeno" id="j-${j.id}-btn-borrar">Eliminar jornada</button>
</div>
</div>
` : ''}
</div>`;
}
