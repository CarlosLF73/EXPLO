// ============================================================
// Revisar coherencia de la rotación (solo administradores, laSexta)
//
// Busca y corrige:
// 1. Viajes posteriores al primer ofrecimiento de la rotación en los que
//    algún operador no tiene su ofrecimiento "aceptado": se crea uno,
//    marcado como "registrado a posteriori", con la fecha del viaje.
//    No mueve la cola (refleja el pasado, no un ofrecimiento de hoy).
// 2. INCOMP-PLAN repetidos para el mismo operador en la misma ronda
//    (mismo viaje ofrecido): se anulan los repetidos, sin borrarlos.
// 3. Ofrecimientos aceptados sin viaje enlazado: se enlazan si hay un
//    único viaje de ese operador que encaje; si no, se listan.
// ============================================================

const segundosOferta = (o) => (o.creadoEn && o.creadoEn.seconds) || (o.fecha ? Date.parse(o.fecha + 'T12:00:00') / 1000 : 0);

async function analizarCoherencia(produccionId) {
const [snapV, snapO] = await Promise.all([
db.collection('viajes').where('produccion', '==', produccionId).get(),
db.collection('ofertasViaje').where('produccion', '==', produccionId).get(),
]);
const viajes = snapV.docs.map(d => ({ id: d.id, ...d.data() }));
const ofertas = snapO.docs.map(d => ({ id: d.id, ...d.data() })).filter(o => !o.anulado)
.sort((a, b) => segundosOferta(a) - segundosOferta(b));

// Fecha de inicio de la rotación: el primer ofrecimiento real
const reales = ofertas.filter(o => !o.retroactivo && !o.fueraRotacion);
const fechaCorte = reales.length ? reales.map(o => o.fecha).filter(Boolean).sort()[0] : null;

// 3. Aceptados sin viaje → intentar enlazar
const enlazadas = new Set(viajes.map(v => v.ofertaOrigenId).filter(Boolean));
const sinViaje = ofertas.filter(o => o.resultado === 'aceptado' && !o.viajeId && !enlazadas.has(o.id));
const enlaces = [];
const sinEnlace = [];
sinViaje.forEach(o => {
const candidatos = viajes.filter(v => (v.operadores || []).includes(o.operador)
&& v.fechaInicio && v.fechaInicio >= (o.fecha || '')
&& (Date.parse(v.fechaInicio) - Date.parse(o.fecha || v.fechaInicio)) <= 45 * 86400000
&& !ofertas.some(x => x.id !== o.id && x.resultado === 'aceptado' && x.operador === o.operador && (x.viajeId === v.id || x.id === v.ofertaOrigenId)));
if (candidatos.length === 1) enlaces.push({ oferta: o, viaje: candidatos[0] });
else sinEnlace.push(o);
});

// 1. Operadores sin ofrecimiento en viajes posteriores al corte
const faltan = [];
if (fechaCorte) {
viajes.filter(v => (v.fechaInicio || '') >= fechaCorte).forEach(v => {
const ligadas = ofertas.filter(o => o.resultado === 'aceptado'
&& (o.viajeId === v.id || o.id === v.ofertaOrigenId || enlaces.some(e => e.oferta.id === o.id && e.viaje.id === v.id)));
(v.operadores || []).forEach(op => {
if (!ligadas.some(o => o.operador === op)) faltan.push({ viaje: v, operador: op });
});
});
}

// 2. INCOMP-PLAN repetidos en la misma ronda (una ronda termina al aceptar alguien)
const duplicados = [];
let enRonda = new Set();
ofertas.filter(o => !o.retroactivo && !o.fueraRotacion).forEach(o => {
if (o.resultado === 'aceptado') { enRonda = new Set(); return; }
if (o.resultado !== 'incompatibilidad') return;
if (enRonda.has(o.operador)) duplicados.push(o);
else enRonda.add(o.operador);
});

return { fechaCorte, faltan, duplicados, enlaces, sinEnlace };
}

async function corregirCoherencia(produccionId, analisis) {
let hechos = 0;
for (const { oferta, viaje } of analisis.enlaces) {
await db.collection('ofertasViaje').doc(oferta.id).update({ viajeId: viaje.id });
hechos++;
}
for (const { viaje, operador } of analisis.faltan) {
const fecha = viaje.fechaInicio || fechaLocalISO(new Date());
await registrarResultadoOferta(produccionId, operador, 'aceptado',
'Registrado a posteriori: viaje hecho sin ofrecimiento previo en la rotación.',
viaje.lugar, viaje.fechaInicio, viaje.fechaFin, {
viajeId: viaje.id, retroactivo: true, fecha, moverCola: false,
creadoEn: firebase.firestore.Timestamp.fromDate(new Date(fecha + 'T12:00:00')),
});
hechos++;
}
for (const o of analisis.duplicados) {
await anularOferta(o.id, 'INCOMP-PLAN repetido en la misma ronda');
hechos++;
}
return hechos;
}

async function abrirPanelCoherencia() {
const cont = $('#contenido');
const previo = $('#panel-coherencia');
if (previo) previo.remove();
const panel = document.createElement('div');
panel.id = 'panel-coherencia';
panel.className = 'panel mt-16';
panel.innerHTML = '<div class="panel-titulo">Revisar coherencia</div><div class="vacio">Analizando viajes y ofrecimientos…</div>';
cont.prepend(panel);
let a;
try { a = await analizarCoherencia(produccionActiva); }
catch (e) { console.error(e); panel.innerHTML = '<div class="vacio">No se pudo analizar.</div>'; return; }

const total = a.faltan.length + a.duplicados.length + a.enlaces.length;
const lista = (items) => `<ul style="margin:6px 0 0; padding-left:18px; font-size:12.5px;">${items.join('')}</ul>`;
panel.innerHTML = `
<div class="panel-titulo">Revisar coherencia — ${escapeHtml(nombreProduccion(produccionActiva))}</div>
<p class="texto-muted" style="font-size:12.5px; margin-top:0;">La rotación empezó el ${a.fechaCorte ? escapeHtml(formatFechaCorta(a.fechaCorte)) : '—'} (primer ofrecimiento). Los viajes anteriores no se revisan.</p>
${total === 0 && a.sinEnlace.length === 0 ? '<div class="badge badge-ok">Todo coherente: no hay nada que corregir.</div>' : ''}
${a.faltan.length ? `<div class="mt-8"><strong>${a.faltan.length} operador(es) en viajes sin ofrecimiento</strong> — se creará su ofrecimiento "Aceptó" registrado a posteriori, con la fecha del viaje (no mueve la cola):
${lista(a.faltan.map(f => `<li>${escapeHtml(formatFechaRango(f.viaje.fechaInicio, f.viaje.fechaFin))} · ${escapeHtml(f.viaje.cobertura || '(sin nombre)')} · <strong>${escapeHtml(f.operador)}</strong></li>`))}</div>` : ''}
${a.duplicados.length ? `<div class="mt-8"><strong>${a.duplicados.length} INCOMP-PLAN repetido(s)</strong> en la misma ronda — se anularán (dejan de contar, no se borran):
${lista(a.duplicados.map(o => `<li>${escapeHtml(formatFechaCorta(o.fecha))} · <strong>${escapeHtml(o.operador)}</strong></li>`))}</div>` : ''}
${a.enlaces.length ? `<div class="mt-8"><strong>${a.enlaces.length} aceptado(s) sin viaje enlazado</strong> — se enlazarán con su viaje:
${lista(a.enlaces.map(e => `<li>${escapeHtml(e.oferta.operador)} · aceptó el ${escapeHtml(formatFechaCorta(e.oferta.fecha))} → ${escapeHtml(e.viaje.cobertura || '(sin nombre)')}</li>`))}</div>` : ''}
${a.sinEnlace.length ? `<div class="mt-8"><strong>${a.sinEnlace.length} aceptado(s) sin viaje</strong> que no se pueden enlazar solos (revísalos a mano):
${lista(a.sinEnlace.map(o => `<li>${escapeHtml(o.operador)} · aceptó el ${escapeHtml(formatFechaCorta(o.fecha))}${o.lugar ? ' · ' + escapeHtml(o.lugar) : ''}</li>`))}</div>` : ''}
<div class="chips mt-16">
${total ? `<button type="button" class="btn btn-primario btn-pequeno" id="btn-corregir-coherencia">Corregir (${total})</button>` : ''}
<button type="button" class="btn btn-secundario btn-pequeno" id="btn-cerrar-coherencia">Cerrar</button>
</div>
`;
$('#btn-cerrar-coherencia', panel).addEventListener('click', () => panel.remove());
const btn = $('#btn-corregir-coherencia', panel);
if (btn) btn.addEventListener('click', async () => {
if (!confirm(`Se van a aplicar ${total} corrección(es) en los ofrecimientos de ${nombreProduccion(produccionActiva)}. ¿Continuar?`)) return;
btn.disabled = true; btn.textContent = 'Corrigiendo…';
try {
const n = await corregirCoherencia(produccionActiva, a);
mostrarToast(`${n} corrección(es) aplicadas.`);
await renderVistaRotacion();
abrirPanelCoherencia();
} catch (e) {
console.error(e);
mostrarToast(mensajeErrorFirestore(e, 'No se pudieron aplicar todas las correcciones.'), true);
btn.disabled = false; btn.textContent = `Corregir (${total})`;
}
});
panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
