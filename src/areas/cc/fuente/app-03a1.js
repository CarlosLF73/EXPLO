function viajesParaInforme(viajesDisponibles) {
if (informesEstado.modo === 'viaje') {
if (!informesEstado.viajeId) return null;
const v = viajesDisponibles.find(x => x.id === informesEstado.viajeId);
return v ? [v] : [];
}
const desde = informesEstado.desde;
const hasta = informesEstado.hasta;
return viajesDisponibles.filter(v => {
if (desde && v.fechaFin && v.fechaFin < desde) return false;
if (hasta && v.fechaInicio && v.fechaInicio > hasta) return false;
return true;
});
}

function slugArchivo(texto) {
return (texto || '')
.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'informe';
}

async function generarInforme(formato, viajesDisponibles) {
const seleccion = viajesParaInforme(viajesDisponibles);
if (seleccion === null) { mostrarToast('Selecciona un viaje.', true); return; }
if (seleccion.length === 0) { mostrarToast('No hay viajes que coincidan con lo indicado.', true); return; }

const msg = $('#inf-mensaje');
if (msg) msg.textContent = 'Generando informe…';
try {
// Carga las jornadas de cada viaje seleccionado (no vienen en la caché
// de la lista de viajes, que solo tiene los agregados).
const viajesConJornadas = await Promise.all(seleccion.map(async (v) => {
const snap = await db.collection('viajes').doc(v.id).collection('jornadas').get();
const jornadas = snap.docs.map(d => ({ id: d.id, ...d.data() }))
.sort((a, b) => (a.fecha || '').localeCompare(b.fecha || '') || ((a.orden || 0) - (b.orden || 0)));
return { ...v, jornadas };
}));

const nombreArchivo = informesEstado.modo === 'viaje'
? `informe_${slugArchivo(seleccion[0].cobertura)}`
: `informe_viajes_${slugArchivo(nombreProduccion(produccionActiva))}` +
(informesEstado.desde || informesEstado.hasta ? `_${informesEstado.desde || 'inicio'}_${informesEstado.hasta || 'hoy'}` : '');

if (formato === 'excel') generarExcelInforme(viajesConJornadas, nombreArchivo);
else generarPdfInforme(viajesConJornadas, nombreArchivo);
} catch (e) {
console.error(e);
mostrarToast('No se pudo generar el informe.', true);
} finally {
if (msg) msg.textContent = '';
}
}
