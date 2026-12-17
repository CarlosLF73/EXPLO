async function renderVistaRotacion() {
const cont = $('#contenido');
cont.innerHTML = `<div class="vacio">Cargando…</div>`;
let orden, historial, operadoresPorNombre;
try {
const personal = await obtenerPersonal(produccionActiva, true);
const operadores = personal.filter(p => p.tipo === 'operador');

if (operadores.length === 0) {
cont.innerHTML = `
<div class="vista-header">
<div><h2>Rotación de operadores</h2><p>Cola de turno para ofrecer el próximo viaje.</p></div>
</div>
<div class="vacio">No hay operadores dados de alta todavía en "Personal".</div>
`;
return;
}

operadoresPorNombre = {};
operadores.forEach(o => { operadoresPorNombre[o.nombre] = o; });

let ordenYSaltados;
[ordenYSaltados, historial] = await Promise.all([
obtenerOrdenRotacion(produccionActiva, operadores),
obtenerHistorialOfertas(produccionActiva),
]);
orden = ordenYSaltados.orden;
saltadosRotacion = ordenYSaltados.saltados;
historialRotacionActual = historial;
} catch (e) {
console.error(e);
cont.innerHTML = `
<div class="vista-header">
<div><h2>Rotación de operadores</h2><p>Cola de turno para ofrecer el próximo viaje.</p></div>
</div>
<div class="vacio">No se pudo cargar la rotación${e && e.code === 'permission-denied' ? ' (sin permiso en el área CC)' : ''}. Vuelve a intentarlo.</div>
`;
return;
}

cont.innerHTML = `
<div class="vista-header">
<div>
<h2>Rotación de operadores — ${escapeHtml(nombreProduccion(produccionActiva))}</h2>
<p>Orden de turno para ofrecer viajes. Al primero de la lista le toca el próximo.</p>
</div>
<div style="display:flex; gap:8px; flex-wrap:wrap;">
${currentUser.rol === 'admin' ? '<button type="button" class="btn btn-secundario btn-pequeno" id="btn-coherencia">Revisar coherencia</button>' : ''}
<button type="button" class="btn btn-secundario btn-pequeno" id="btn-todos-ofrecimientos">Ver todos los ofrecimientos</button>
</div>
</div>
<div class="rotacion-leyenda">
${OPCIONES_RESULTADO_OFERTA.map(o => `
<span class="leyenda-item"><span class="dot-historial dot-${o.key}"></span>${escapeHtml(o.etiqueta)}</span>
`).join('')}
</div>
<div class="rotacion-lista" id="rotacion-lista"></div>
`;

$('#btn-todos-ofrecimientos').addEventListener('click', () => abrirPanelOfrecimientos(null));
const btnCoherencia = $('#btn-coherencia');
if (btnCoherencia) btnCoherencia.addEventListener('click', abrirPanelCoherencia);
pintarRotacionLista(orden, historial, operadoresPorNombre);
}

// Operadores a los que, para el viaje que se está ofreciendo ahora mismo, no
// les toca por INCOMP-PLAN (se carga en renderVistaRotacion), y el último
// historial de ofertas cargado (para el panel de ofrecimientos).
let saltadosRotacion = [];
let historialRotacionActual = {};

// Pinta la cola, con los operadores marcados como "inactivos en rotación"
// (trabajadores temporales u otra situación laboral que de momento no les
// permite viajar) siempre al final de la lista y sombreados, fuera del
// cálculo de "a quién le toca" — pero sin perder su sitio guardado en
// `orden` por si se reactivan más adelante.
function pintarRotacionLista(orden, historial, operadoresPorNombre) {
const wrap = $('#rotacion-lista');
const esInactivo = (nombre) => !!(operadoresPorNombre[nombre] && operadoresPorNombre[nombre].inactivoRotacion);
const activos = orden.filter(n => !esInactivo(n));
const inactivos = orden.filter(esInactivo);
const listaMostrada = [...activos, ...inactivos];
// A quién le toca ahora: el primero de los activos que no haya sido
// saltado por INCOMP-PLAN en el viaje que se está ofreciendo.
const saltados = saltadosRotacion.filter(n => activos.includes(n));
const candidato = activos.find(n => !saltados.includes(n));
let puesto = 0;

const avisoRonda = saltados.length === 0 ? '' : `
<div class="rotacion-aviso">
<span>
<strong>Viaje en curso:</strong> ${saltados.map(escapeHtml).join(', ')} ${saltados.length === 1 ? 'no puede' : 'no pueden'} por planning (mantienen su turno).
${candidato ? `Ahora toca ofrecérselo a <strong>${escapeHtml(candidato)}</strong>.` : 'No queda nadie a quien ofrecérselo.'}
</span>
<button type="button" class="btn btn-secundario btn-pequeno" id="btn-reiniciar-ronda" title="Úsalo si el viaje se cancela: el próximo se ofrecerá desde el primero de la lista">Reiniciar ronda</button>
</div>`;

wrap.innerHTML = avisoRonda + (activos.length === 0
? '<div class="vacio mb-8">No hay ningún operador activo en la rotación ahora mismo.</div>'
: '') + listaMostrada.map((nombre) => {
const inactivo = esInactivo(nombre);
const esPrimero = !inactivo && nombre === candidato;
const saltado = !inactivo && saltados.includes(nombre);
if (!inactivo) puesto++;
const operador = operadoresPorNombre[nombre];
const eventos = historial[nombre] || [];
const hechos = eventos.filter(e => e.resultado === 'aceptado').length;
const rechazados = eventos.filter(e => e.resultado === 'rechazo').length;
const planning = eventos.filter(e => e.resultado === 'incompatibilidad').length;
return `
<div class="rotacion-fila ${esPrimero ? 'es-primero' : ''} ${inactivo ? 'es-inactivo' : ''}" data-nombre="${escapeAttr(nombre)}">
${inactivo ? '<span class="rotacion-agarre-hueco"></span>' : '<span class="rotacion-agarre" title="Arrastrar para reordenar">⠿</span>'}
${inactivo ? '<div class="rotacion-puesto rotacion-puesto-inactivo" title="Inactivo en la rotación">—</div>' : `<div class="rotacion-puesto">${puesto}</div>`}
<div class="rotacion-info">
<div class="rotacion-nombre">${escapeHtml(nombre)}${inactivo ? ' <span class="badge badge-neutro">Inactivo</span>' : ''}${saltado ? ' <span class="badge badge-warn" title="Para el viaje en curso no puede por planning; mantiene su turno">INCOMP-PLAN en este viaje</span>' : ''}</div>
<div class="rotacion-contadores">
<span class="contador contador-aceptado ${hechos === 0 ? 'contador-cero' : ''}" title="Viajes ofrecidos que ha aceptado y hecho"><strong>${hechos}</strong> hechos</span>
<span class="contador contador-rechazo ${rechazados === 0 ? 'contador-cero' : ''}" title="Viajes ofrecidos que ha rechazado"><strong>${rechazados}</strong> rechazados</span>
<span class="contador contador-planning ${planning === 0 ? 'contador-cero' : ''}" title="Viajes que le tocaban pero no pudo por planning (INCOMP-PLAN)"><strong>${planning}</strong> por planning</span>
<button type="button" class="btn-enlace btn-ver-ofrecimientos" data-nombre="${escapeAttr(nombre)}">${eventos.length === 0 ? 'Sin ofrecimientos' : `Ver ofrecimientos (${eventos.length})`}</button>
</div>
<div class="rotacion-historial">
${eventos.map(e => `<span class="dot-historial dot-${e.resultado}" title="${escapeAttr(tituloEventoOferta(e))}"></span>`).join('')}
</div>
</div>
${esPrimero ? '<button type="button" class="btn btn-primario btn-pequeno" id="btn-ofrecer-viaje">Ofrecer viaje</button><button type="button" class="btn btn-secundario btn-pequeno btn-incomp-plan" id="btn-incomp-plan" title="No puede por planning (vacaciones, libranza…): mantiene su turno y el viaje pasa al siguiente">INCOMP-PLAN</button>' : ''}
${(operador && currentUser.rol === 'admin') ? `<button type="button" class="btn btn-secundario btn-pequeno btn-toggle-inactivo-rotacion" data-id="${operador.id}" data-inactivo="${inactivo ? '1' : '0'}">${inactivo ? 'Reactivar' : 'Mantener inactivo'}</button>` : ''}
</div>
`;
}).join('');

const btnOfrecer = $('#btn-ofrecer-viaje', wrap);
if (btnOfrecer) btnOfrecer.addEventListener('click', () => abrirPanelOferta(candidato));

const btnIncomp = $('#btn-incomp-plan', wrap);
if (btnIncomp) btnIncomp.addEventListener('click', () => marcarIncompPlan(candidato));

const btnReiniciar = $('#btn-reiniciar-ronda', wrap);
if (btnReiniciar) btnReiniciar.addEventListener('click', reiniciarRondaRotacion);

$all('.btn-ver-ofrecimientos', wrap).forEach(btn => btn.addEventListener('click', () => abrirPanelOfrecimientos(btn.dataset.nombre)));

$all('.btn-toggle-inactivo-rotacion', wrap).forEach(btn => btn.addEventListener('click', async () => {
const id = btn.dataset.id;
const nuevoValor = btn.dataset.inactivo !== '1';
btn.disabled = true;
try {
await db.collection('personal').doc(id).update({ inactivoRotacion: nuevoValor });
await renderVistaRotacion();
} catch (e) {
console.error(e);
mostrarToast(mensajeErrorFirestore(e, 'No se pudo actualizar.'), true);
btn.disabled = false;
}
}));

activarArrastreRotacion(wrap, orden, historial, operadoresPorNombre);
}
