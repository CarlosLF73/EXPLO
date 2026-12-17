// Motivos para asignar un viaje de laSexta sin pasar por la rotación
const MOTIVOS_FUERA_ROTACION = ['Urgencia / última hora', 'Equipo fijo del programa', 'Continuación de otro viaje', 'Otro'];

async function recalcularAgregadosViaje(viajeId) {
const snap = await db.collection('viajes').doc(viajeId).collection('jornadas').get();
const jornadas = snap.docs.map(d => ({ id: d.id, ...d.data() }))
.sort((a, b) => (a.fecha || '').localeCompare(b.fecha || '') || ((a.orden || 0) - (b.orden || 0)));
const fechas = jornadas.map(j => j.fecha).filter(Boolean).sort();

// Descanso mínimo entre turnos consecutivos del viaje, para el icono
// "HD" de la tarjeta en la portada.
let descansoMinEntreTurnos = null;
for (let i = 1; i < jornadas.length; i++) {
const d = horasDescansoEntreTurnos(jornadas[i - 1], jornadas[i]);
if (d !== null && (descansoMinEntreTurnos === null || d < descansoMinEntreTurnos)) descansoMinEntreTurnos = d;
}

const agregados = {
numJornadas: jornadas.length,
diasDescanso: jornadas.filter(j => j.descanso).length,
fechaInicio: fechas.length ? fechas[0] : null,
fechaFin: fechas.length ? fechas[fechas.length - 1] : null,
totalHorasNuestro: round2(jornadas.reduce((s, j) => s + ((j.nuestro && j.nuestro.totalHoras) || 0), 0)),
totalHorasPlataforma: round2(jornadas.reduce((s, j) => s + ((j.plataforma && Number(j.plataforma.totalHoras)) || 0), 0)),
totalDietas: jornadas.filter(j => dietasSeleccionadas(j.plataforma).length > 0).length,
totalPlusViaje: jornadas.filter(j => j.plataforma && j.plataforma.plusViaje).length,
descansoMinEntreTurnos,
actualizadoEn: firebase.firestore.FieldValue.serverTimestamp(),
};
await db.collection('viajes').doc(viajeId).update(agregados);
return agregados;
}
