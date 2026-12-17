// ============================================================
// Rotación de operadores (Fase 1 — de momento sólo laSexta)
//
// Modelo de datos:
// - rotacion/{produccionId} → { orden: string[] (nombres, en orden de turno),
//     saltados: string[] (operadores a los que, para el viaje que se está
//     ofreciendo ahora, no les toca por INCOMP-PLAN; se vacía al
//     aceptar/rechazar alguien), actualizadoEn }
// - ofertasViaje/{id} → { produccion, operador, fecha (fecha en la que se
//     registró la oferta), lugar, fechaInicio, fechaFin (del viaje propuesto;
//     pueden quedar vacíos si no se rellenaron), resultado:
//     'aceptado'|'incompatibilidad'|'rechazo', nota (opcional en los tres
//     casos), viajeId (o null), posicion, creadoPor, creadoEn }
// ============================================================

// Lee (e inicializa/reconcilia) la cola de rotación de una producción: si
// hay operadores en Personal que no están todavía en la cola los añade al
// final, y si hay nombres en la cola que ya no están en Personal los quita.
async function obtenerOrdenRotacion(produccionId, operadoresDisponibles) {
const ref = db.collection('rotacion').doc(produccionId);
const snap = await ref.get();
const nombresDisponibles = operadoresDisponibles.map(o => o.nombre);
const ordenGuardado = snap.exists ? (snap.data().orden || []) : [];

let orden = ordenGuardado.filter(n => nombresDisponibles.includes(n));
nombresDisponibles.forEach(n => { if (!orden.includes(n)) orden.push(n); });

if (!snap.exists || JSON.stringify(orden) !== JSON.stringify(ordenGuardado)) {
await ref.set({ orden, actualizadoEn: firebase.firestore.FieldValue.serverTimestamp() }, { merge: true });
}
const saltados = (snap.exists ? (snap.data().saltados || []) : []).filter(n => orden.includes(n));
return { orden, saltados };
}

// Devuelve el historial de ofertas de una producción agrupado por operador,
// ordenado cronológicamente (más antigua primero, para pintar el historial
// de puntos en ese orden).
async function obtenerHistorialOfertas(produccionId) {
const snap = await db.collection('ofertasViaje').where('produccion', '==', produccionId).get();
const todas = snap.docs.map(d => ({ id: d.id, ...d.data() }))
.filter(o => !o.anulado)
.sort((a, b) => (a.creadoEn?.seconds || 0) - (b.creadoEn?.seconds || 0) || (a.fecha || '').localeCompare(b.fecha || ''));
const porOperador = {};
todas.forEach(o => {
if (!porOperador[o.operador]) porOperador[o.operador] = [];
porOperador[o.operador].push(o);
});
return porOperador;
}

// Texto del tooltip de un punto del historial visual: fecha del viaje
// propuesto (o, si no se rellenó, la fecha en que se registró la oferta),
// lugar y nota, los que haya.
function tituloEventoOferta(e) {
const partes = [];
partes.push(e.fechaInicio ? formatFechaRango(e.fechaInicio, e.fechaFin) : formatFechaCorta(e.fecha));
if (e.lugar) partes.push(e.lugar);
let texto = partes.join(' · ');
if (e.nota) texto += ' — ' + e.nota;
return texto;
}

// Registra el resultado de ofrecerle un viaje a un operador y, según el
// resultado, reordena la cola:
// - "aceptado": el operador baja al final (ya le ha tocado) y se cierra la
//   ronda (se vacía `saltados`): el viaje ya tiene operador.
// - "rechazo": el operador baja al final (ha dicho que no a su turno), pero la
//   ronda SIGUE ABIERTA: el viaje aún no tiene operador, así que los que ya
//   estaban saltados por INCOMP-PLAN siguen saltados (antes se vaciaba la lista
//   y se les volvía a ofrecer el mismo viaje, duplicando su INCOMP-PLAN).
// - "incompatibilidad" (INCOMP-PLAN): mantiene su sitio, porque no ha sido
//   decisión suya, y queda en `saltados` para este viaje. Si ya estaba
//   saltado en esta ronda, no se vuelve a anotar.
// `extra` permite registrar ofrecimientos especiales (fuera de rotación o
// completados a posteriori): { viajeId, fueraRotacion, motivo, retroactivo,
// fecha, creadoEn, moverCola }. Devuelve el id del ofrecimiento (o null).
async function registrarResultadoOferta(produccionId, operador, resultado, nota, lugar, fechaInicio, fechaFin, extra = {}) {
const ref = db.collection('rotacion').doc(produccionId);
const snap = await ref.get();
let orden = snap.exists ? (snap.data().orden || []) : [];
const saltadosActuales = (snap.exists && snap.data().saltados) || [];
const posicion = orden.indexOf(operador);

if (resultado === 'incompatibilidad' && saltadosActuales.includes(operador)) return null;

const datos = {
produccion: produccionId,
operador,
fecha: extra.fecha || fechaLocalISO(new Date()),
lugar: (lugar || '').trim(),
fechaInicio: fechaInicio || '',
fechaFin: fechaFin || '',
resultado,
nota: nota || '',
viajeId: extra.viajeId || null,
posicion: posicion >= 0 ? posicion : null,
creadoPor: currentUser.uid,
creadoEn: extra.creadoEn || firebase.firestore.FieldValue.serverTimestamp(),
};
if (extra.fueraRotacion) { datos.fueraRotacion = true; datos.motivo = extra.motivo || ''; }
if (extra.retroactivo) datos.retroactivo = true;
const ofertaRef = await db.collection('ofertasViaje').add(datos);

if (extra.moverCola === false) return ofertaRef.id;
const ahora = firebase.firestore.FieldValue.serverTimestamp();
if (resultado === 'aceptado' && posicion >= 0) {
orden = orden.filter(n => n !== operador);
orden.push(operador);
await ref.set({ orden, saltados: extra.fueraRotacion ? saltadosActuales.filter(n => n !== operador) : [], actualizadoEn: ahora }, { merge: true });
} else if (resultado === 'rechazo' && posicion >= 0) {
orden = orden.filter(n => n !== operador);
orden.push(operador);
await ref.set({ orden, saltados: saltadosActuales.filter(n => n !== operador), actualizadoEn: ahora }, { merge: true });
} else if (resultado === 'incompatibilidad' && posicion >= 0) {
await ref.set({ saltados: [...saltadosActuales.filter(n => n !== operador), operador], actualizadoEn: ahora }, { merge: true });
}

return ofertaRef.id;
}

// Anula (sin borrar) un ofrecimiento: deja de contar en contadores e
// historial pero queda guardado con el motivo.
async function anularOferta(ofertaId, motivo) {
await db.collection('ofertasViaje').doc(ofertaId).update({
anulado: true, motivoAnulacion: motivo || '', anuladoEn: firebase.firestore.FieldValue.serverTimestamp(),
});
}

// Garantiza que cada operador de un viaje de laSexta tiene su ofrecimiento
// "aceptado" enlazado al viaje. A quien no lo tenga (operador añadido a
// mano, viaje creado fuera de rotación…) se le registra como "fuera de
// rotación" con el motivo indicado y baja al final de la cola.
async function asegurarOfertasViaje(viajeId, viaje, motivo) {
if (!viaje || viaje.produccion !== 'la_sexta') return 0;
const snap = await db.collection('ofertasViaje').where('produccion', '==', viaje.produccion).get();
const ligadas = snap.docs.map(d => ({ id: d.id, ...d.data() }))
.filter(o => !o.anulado && o.resultado === 'aceptado' && (o.viajeId === viajeId || o.id === viaje.ofertaOrigenId));
let creadas = 0;
for (const op of (viaje.operadores || [])) {
if (ligadas.some(o => o.operador === op)) continue;
await registrarResultadoOferta(viaje.produccion, op, 'aceptado', '', viaje.lugar, viaje.fechaInicio, viaje.fechaFin,
{ viajeId, fueraRotacion: true, motivo: motivo || 'Asignado directamente al viaje' });
creadas++;
}
return creadas;
}

// Al quitar un operador de un viaje (o borrar el viaje) se anulan sus
// ofrecimientos automáticos (fuera de rotación / a posteriori). Los
// ofrecimientos reales de la rotación se conservan, solo se desenlazan.
async function desligarOfertasViaje(viajeId, viaje, operador) {
const snap = await db.collection('ofertasViaje').where('produccion', '==', viaje.produccion).get();
const ligadas = snap.docs.map(d => ({ id: d.id, ...d.data() }))
.filter(o => !o.anulado && (o.viajeId === viajeId || o.id === viaje.ofertaOrigenId) && (!operador || o.operador === operador));
for (const o of ligadas) {
if (o.fueraRotacion || o.retroactivo) await anularOferta(o.id, operador ? 'Operador quitado del viaje' : 'Viaje eliminado');
else await db.collection('ofertasViaje').doc(o.id).update({ viajeId: null });
}
}

// Bloqueo anti doble pulsación: mientras se guarda un ofrecimiento / INCOMP-PLAN
// la vista queda atenuada, sin clics, con un aviso visible, y se ignora
// cualquier nueva pulsación hasta que termine (evita ofrecimientos duplicados).
let rotacionOcupada = false;

function bloquearRotacion(mensaje) {
rotacionOcupada = true;
const wrap = $('#rotacion-lista');
if (wrap) {
wrap.style.opacity = '0.5';
wrap.style.pointerEvents = 'none';
if (!$('#rotacion-ocupada')) {
const aviso = document.createElement('div');
aviso.className = 'rotacion-aviso';
aviso.id = 'rotacion-ocupada';
aviso.innerHTML = `<span><strong>${escapeHtml(mensaje)}</strong> Puede tardar unos segundos: no vuelvas a pulsar.</span>`;
wrap.parentNode.insertBefore(aviso, wrap);
}
}
$all('#panel-oferta button, #panel-ofrecimientos button').forEach(b => { b.disabled = true; });
}

function liberarRotacion() {
rotacionOcupada = false;
const aviso = $('#rotacion-ocupada');
if (aviso) aviso.remove();
const wrap = $('#rotacion-lista');
if (wrap) { wrap.style.opacity = ''; wrap.style.pointerEvents = ''; }
$all('#panel-oferta button, #panel-ofrecimientos button').forEach(b => { b.disabled = false; });
}

// INCOMP-PLAN en un clic: el operador al que le toca no puede por planning
// (vacaciones, libranza…). Queda registrado en su contador de "perdidos por
// planning", mantiene su sitio en la cola y el viaje pasa al siguiente.
async function marcarIncompPlan(operador) {
if (rotacionOcupada) return;
if (!confirm(`¿Marcar INCOMP-PLAN para ${operador}?\n\nSe anota como viaje perdido por planning, mantiene su turno en la cola y el viaje se ofrece al siguiente.`)) return;
bloquearRotacion('Registrando INCOMP-PLAN…');
try {
const id = await registrarResultadoOferta(produccionActiva, operador, 'incompatibilidad', '', '', '', '');
mostrarToast(id ? `INCOMP-PLAN anotado para ${operador}.` : `${operador} ya tenía INCOMP-PLAN en este viaje.`);
await renderVistaRotacion();
} catch (e) {
console.error(e);
mostrarToast(mensajeErrorFirestore(e, 'No se pudo registrar la incompatibilidad.'), true);
} finally {
liberarRotacion();
}
}

// Al eliminar un ofrecimiento (p.ej. por error) se deshace su efecto en la
// cola: si fue un rechazo/aceptación, el operador vuelve al puesto que
// ocupaba (guardado en la oferta como `posicion`), salvo que después haya
// tenido otro ofrecimiento aceptado/rechazado; si fue INCOMP-PLAN, deja de
// figurar como saltado en la ronda en curso.
async function restaurarRotacionTrasEliminar(oferta, ofertasOperador) {
if (!oferta) return;
const ref = db.collection('rotacion').doc(oferta.produccion);
const snap = await ref.get();
if (!snap.exists) return;
const datos = snap.data();
const ahora = firebase.firestore.FieldValue.serverTimestamp();

if (oferta.resultado === 'incompatibilidad') {
const saltados = datos.saltados || [];
if (saltados.includes(oferta.operador)) {
await ref.set({ saltados: saltados.filter(n => n !== oferta.operador), actualizadoEn: ahora }, { merge: true });
}
return;
}

if ((oferta.resultado === 'aceptado' || oferta.resultado === 'rechazo') && Number.isInteger(oferta.posicion) && oferta.posicion >= 0) {
const segundos = (o) => (o.creadoEn && o.creadoEn.seconds) || 0;
const hayPosterior = (ofertasOperador || []).some(o => o.id !== oferta.id
&& (o.resultado === 'aceptado' || o.resultado === 'rechazo')
&& segundos(o) > segundos(oferta));
if (hayPosterior) return;
const ordenActual = datos.orden || [];
if (!ordenActual.includes(oferta.operador)) return;
const orden = ordenActual.filter(n => n !== oferta.operador);
orden.splice(Math.min(oferta.posicion, orden.length), 0, oferta.operador);
await ref.set({ orden, actualizadoEn: ahora }, { merge: true });
}
}

// Cierra la ronda actual sin aceptar/rechazar nadie (p.ej. el viaje se
// cancela): vacía la lista de saltados para que el próximo viaje vuelva a
// ofrecerse desde el primero de la cola.
async function reiniciarRondaRotacion() {
try {
await db.collection('rotacion').doc(produccionActiva).set(
{ saltados: [], actualizadoEn: firebase.firestore.FieldValue.serverTimestamp() },
{ merge: true }
);
renderVistaRotacion();
} catch (e) {
console.error(e);
mostrarToast(mensajeErrorFirestore(e, 'No se pudo reiniciar la ronda.'), true);
}
}
