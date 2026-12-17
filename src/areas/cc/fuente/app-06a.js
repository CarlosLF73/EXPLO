function engancharEventosJornada(viajeId, j, jornadas, index) {
// Tras guardar, se pliega esta jornada y se abre automáticamente la
// siguiente de la lista (si existe), para poder ir rellenando los días
// uno tras otro sin tener que abrirlos a mano.
const plegarYAbrirSiguiente = () => {
jornadasExpandidas.delete(j.id);
const siguiente = Array.isArray(jornadas) ? jornadas[index + 1] : null;
if (siguiente) jornadasExpandidas.add(siguiente.id);
};

const cab = document.querySelector(`.jornada-cabecera[data-toggle="${j.id}"]`);
if (cab) {
cab.addEventListener('click', () => {
if (jornadasExpandidas.has(j.id)) jornadasExpandidas.delete(j.id);
else jornadasExpandidas.add(j.id);
cargarYPintarJornadas(viajeId);
});
}

if (!jornadasExpandidas.has(j.id)) return;

const chkDescanso = document.getElementById(`j-${j.id}-descanso`);
if (chkDescanso) chkDescanso.addEventListener('change', () => {
const marcado = chkDescanso.checked;
const bloqueNuestro = document.getElementById(`j-${j.id}-bloque-nuestro`);
const bloquePlataforma = document.getElementById(`j-${j.id}-bloque-plataforma`);
const notaDescanso = document.getElementById(`j-${j.id}-nota-descanso`);
if (bloqueNuestro) bloqueNuestro.hidden = marcado;
if (bloquePlataforma) bloquePlataforma.hidden = marcado;
if (notaDescanso) notaDescanso.hidden = !marcado;
});

// El total de horas de plataforma se calcula automáticamente a partir de
// su hora de comienzo, su hora final y su descanso (igual que hacía el
// botón "Sugerir", pero sin tener que pulsarlo) cada vez que se cambia
// cualquiera de esos tres campos. El campo de total sigue siendo editable
// a mano por si hay que ajustarlo después.
const inputPComienzo = document.getElementById(`j-${j.id}-p-comienzo`);
const inputPFin = document.getElementById(`j-${j.id}-p-fin`);
const inputPDescanso = document.getElementById(`j-${j.id}-p-descanso`);
const inputPTotal = document.getElementById(`j-${j.id}-p-total`);
const recalcularTotalPlataforma = () => {
if (!inputPComienzo || !inputPFin || !inputPDescanso || !inputPTotal) return;
const sugerido = calcularSugerenciaPlataforma({
horaComienzo: inputPComienzo.value,
horaFin: inputPFin.value,
descansoHoras: inputPDescanso.value,
});
if (sugerido !== null) inputPTotal.value = sugerido;
};
[inputPComienzo, inputPFin, inputPDescanso].forEach(inp => {
if (inp) inp.addEventListener('change', recalcularTotalPlataforma);
});

// Si la jornada ya tiene guardadas hora de comienzo y hora final (por
// ejemplo, al abrir un día ya rellenado) pero el total todavía está
// vacío, lo calculamos también al abrir la jornada, sin esperar a que
// se toquen los campos. Además, como en ese caso el comienzo y el fin ya
// estaban guardados (no son un cambio a medio hacer), el
// total calculado se guarda también ahí mismo y se recalculan los
// totales del viaje: así el resumen de la lista de viajes (y de la
// tarjeta del viaje) refleja las horas de plataforma sin tener que abrir
// y volver a pulsar "Guardar jornada" en cada día uno por uno.
if (inputPTotal && !inputPTotal.value && inputPComienzo.value && inputPFin.value) {
recalcularTotalPlataforma();
if (inputPTotal.value !== '') {
db.collection('viajes').doc(viajeId).collection('jornadas').doc(j.id)
.update({ 'plataforma.totalHoras': parseFloat(inputPTotal.value) })
.then(() => recalcularAgregadosViaje(viajeId))
.catch(e => console.error(e));
}
}

const btnCalc = document.getElementById(`j-${j.id}-btn-calcular`);
if (btnCalc) btnCalc.addEventListener('click', recalcularTotalPlataforma);

const btnGuardar = document.getElementById(`j-${j.id}-btn-guardar`);
if (btnGuardar) btnGuardar.addEventListener('click', async () => {
const v = (elId) => { const el = document.getElementById(elId); return el ? el.value : ''; };
const nuevaFecha = v(`j-${j.id}-fecha`);
const esDescanso = !!document.getElementById(`j-${j.id}-descanso`)?.checked;
const notas = v(`j-${j.id}-n-notas`) || '';

if (esDescanso) {
// Día de descanso: no se guardan horas de trabajo ni de plataforma,
// solo la fecha y, si se quiere, una nota.
try {
await db.collection('viajes').doc(viajeId).collection('jornadas').doc(j.id).update({
fecha: nuevaFecha,
descanso: true,
nuestro: { notas },
plataforma: {},
});
await recalcularAgregadosViaje(viajeId);
mostrarToast('Jornada guardada como día de descanso.');
plegarYAbrirSiguiente();
renderDetalleViaje(viajeId);
} catch (e) { console.error(e); mostrarToast('No se pudo guardar la jornada.', true); }
return;
}

const nuestro = {
horaSalida: v(`j-${j.id}-n-salida`) || null,
horaFinJornada: v(`j-${j.id}-n-finjornada`) || null,
coberturas: [0, 1, 2].map(i => ({
inicio: v(`j-${j.id}-n-cob${i}-inicio`) || null,
fin: v(`j-${j.id}-n-cob${i}-fin`) || null,
})),
descansos: [0, 1, 2].map(i => ({
inicio: v(`j-${j.id}-n-desc${i}-inicio`) || null,
fin: v(`j-${j.id}-n-desc${i}-fin`) || null,
})),
horaLlegadaHotel: v(`j-${j.id}-n-hotel`) || null,
notas,
};
nuestro.totalHoras = calcularTotalNuestro(nuestro);
nuestro.totalHorasGrabacion = calcularHorasGrabacion(nuestro, nuestro.totalHoras);
const totalStr = v(`j-${j.id}-p-total`);
const dietas = {};
OPCIONES_DIETA.forEach(o => { dietas[o.key] = !!document.getElementById(`j-${j.id}-p-dieta-${o.key}`)?.checked; });
const plataforma = {
horaComienzo: v(`j-${j.id}-p-comienzo`) || null,
horaFin: v(`j-${j.id}-p-fin`) || null,
descansoHoras: parseFloat(v(`j-${j.id}-p-descanso`)) || 0,
totalHoras: totalStr === '' ? null : parseFloat(totalStr),
plusViaje: document.getElementById(`j-${j.id}-p-plusviaje`).checked,
liveU: document.getElementById(`j-${j.id}-p-liveu`).checked,
plusFS: document.getElementById(`j-${j.id}-p-plusfs`).checked,
noct: document.getElementById(`j-${j.id}-p-noct`).checked,
plusViajeSP: document.getElementById(`j-${j.id}-p-plusviajesp`).checked,
jornadaXtra: document.getElementById(`j-${j.id}-p-jornadaxtra`).checked,
jornadaXtraFueraTurno: document.getElementById(`j-${j.id}-p-jornadaxtrafuera`).checked,
festivo: document.getElementById(`j-${j.id}-p-festivo`).checked,
dietas,
};
try {
await db.collection('viajes').doc(viajeId).collection('jornadas').doc(j.id).update({ fecha: nuevaFecha, descanso: false, nuestro, plataforma });
await recalcularAgregadosViaje(viajeId);
mostrarToast('Jornada guardada.');
plegarYAbrirSiguiente();
renderDetalleViaje(viajeId);
} catch (e) { console.error(e); mostrarToast('No se pudo guardar la jornada.', true); }
});

const btnBorrar = document.getElementById(`j-${j.id}-btn-borrar`);
if (btnBorrar) btnBorrar.addEventListener('click', async () => {
if (!confirm('¿Eliminar esta jornada?')) return;
try {
await db.collection('viajes').doc(viajeId).collection('jornadas').doc(j.id).delete();
jornadasExpandidas.delete(j.id);
await recalcularAgregadosViaje(viajeId);
renderDetalleViaje(viajeId);
} catch (e) { console.error(e); mostrarToast('No se pudo eliminar.', true); }
});
}
