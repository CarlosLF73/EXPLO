function generarExcelInforme(viajesConJornadas, nombreArchivo) {
if (typeof XLSX === 'undefined') { mostrarToast('No se pudo cargar el generador de Excel. Revisa tu conexión.', true); return; }
const wb = XLSX.utils.book_new();

// Hoja principal: una línea por jornada, agrupadas y encabezadas por su
// viaje para que se distingan claramente unos de otros.
const jornadasFilas = viajesConJornadas.flatMap(filasViajeConCabecera);
const wsJornadas = XLSX.utils.json_to_sheet(jornadasFilas, { header: COLUMNAS_JORNADA_INFORME });
XLSX.utils.book_append_sheet(wb, wsJornadas, 'Jornadas');

// Hoja secundaria: un resumen agregado por viaje (totales y medias).
const resumen = viajesConJornadas.map(filaResumenViajeInforme);
const wsResumen = XLSX.utils.json_to_sheet(resumen);
XLSX.utils.book_append_sheet(wb, wsResumen, 'Resumen por viaje');

XLSX.writeFile(wb, `${nombreArchivo}.xlsx`);
mostrarToast('Excel descargado.');
}

function generarPdfInforme(viajesConJornadas, nombreArchivo) {
if (typeof window.jspdf === 'undefined') { mostrarToast('No se pudo cargar el generador de PDF. Revisa tu conexión.', true); return; }
const { jsPDF } = window.jspdf;
const doc = new jsPDF({ orientation: 'landscape' });
const fechaGen = new Date().toLocaleDateString('es-ES');
const margenIzq = 14;

doc.setFontSize(16);
doc.text('Informe de coberturas', margenIzq, 16);
doc.setFontSize(10);
doc.setTextColor(110);
doc.text(`Producción: ${nombreProduccion(produccionActiva)} · Generado el ${fechaGen}`, margenIzq, 23);
doc.setTextColor(0);

const anchoPagina = doc.internal.pageSize.getWidth();
const anchoUtil = anchoPagina - margenIzq * 2;

viajesConJornadas.forEach((v, idx) => {
let y = 34;
if (idx > 0) { doc.addPage(); y = 16; }

doc.setFontSize(13);
const tituloLineas = doc.splitTextToSize(v.cobertura || '(sin nombre)', anchoUtil);
doc.text(tituloLineas, margenIzq, y);
y += tituloLineas.length * 5.5 + 1;

doc.setFontSize(9);
doc.setTextColor(90);
const infoPartes = [
v.programa ? `Programa: ${v.programa}` : null,
v.seccion ? `Sección: ${v.seccion}` : null,
v.lugar ? `Lugar: ${v.lugar}` : null,
`Fechas: ${formatFechaRango(v.fechaInicio, v.fechaFin)}`,
(v.operadores || []).length ? `Operadores: ${v.operadores.join(', ')}` : null,
v.redactor ? `Redactor/a: ${v.redactor}` : null,
].filter(Boolean);
// Se reparte SIEMPRE con splitTextToSize (el mismo cálculo de ancho que
// usa jsPDF al dibujar el texto) en vez de decidir a mano si "cabe" en una
// línea: ese cálculo manual podía no coincidir con el ancho real —por
// ejemplo con nombres largos de operadores/redactor— y el texto que
// sobraba se recortaba al llegar al borde de la página en vez de bajar de
// línea.
const infoLineas = doc.splitTextToSize(infoPartes.join(' · '), anchoUtil);
doc.text(infoLineas, margenIzq, y);
doc.setTextColor(0);
y += infoLineas.length * 4.5 + 3;

doc.autoTable({
startY: y,
head: [['Nº', 'Fecha', 'Inicio', 'Fin', 'Trabajadas', 'Grabación', 'Descanso', 'Desc. turnos', 'Plataforma', 'Dieta']],
body: v.jornadas.length ? v.jornadas.map((j, i) => {
const n = migrarNuestroLegacy(j.nuestro);
if (j.descanso) {
return [i + 1, j.fecha ? formatFechaCorta(j.fecha) : '—', 'DÍA DE DESCANSO', '', '—', '—', '—', '—', '—', '—'];
}
const p = j.plataforma || {};
const totalN = calcularTotalNuestro(n);
const totalGrab = calcularHorasGrabacion(n, totalN);
const totalDescanso = sumaDescansos(n);
const descansoEntreTurnos = i > 0 ? horasDescansoEntreTurnos(v.jornadas[i - 1], j) : null;
const totalPNum = (p.totalHoras === undefined || p.totalHoras === null || p.totalHoras === '') ? null : parseFloat(p.totalHoras);
return [
i + 1,
j.fecha ? formatFechaCorta(j.fecha) : '—',
n.horaSalida || '—',
n.horaFinJornada || '—',
formatHoras(totalN),
formatHoras(totalGrab),
formatHoras(totalDescanso),
descansoEntreTurnos === null ? '—' : formatHoras(descansoEntreTurnos),
formatHoras(totalPNum),
dietasSeleccionadas(p).join(', ') || '—',
];
}) : [['—', 'Sin jornadas registradas', '', '', '', '', '', '', '', '']],
styles: { fontSize: 8 },
headStyles: { fillColor: [36, 84, 255] },
margin: { left: margenIzq, right: margenIzq },
});

const yFinal = doc.lastAutoTable.finalY + 8;
doc.setFontSize(9);
doc.setTextColor(90);
const resumenTexto = `Resumen: ${v.numJornadas || 0} jornada(s)${v.diasDescanso ? ` (${v.diasDescanso} de descanso)` : ''} · Horas nuestro: ${formatHoras(v.totalHorasNuestro)} · Horas plataforma: ${formatHoras(v.totalHorasPlataforma)} · Dietas: ${v.totalDietas || 0} · Plus viaje: ${v.totalPlusViaje || 0}`;
const resumenLineas = doc.splitTextToSize(resumenTexto, anchoUtil);
doc.text(resumenLineas, margenIzq, yFinal);
doc.setTextColor(0);
});

doc.save(`${nombreArchivo}.pdf`);
mostrarToast('PDF descargado.');
}

// ============================================================
// Usuarios (panel de administración)
// ============================================================

async function renderVistaUsuarios() {
const cont = $('#contenido');
cont.innerHTML = `
<div class="vista-header">
<div><h2>Usuarios</h2><p>Asigna producción y rol a cada persona que tenga acceso a la aplicación.</p></div>
</div>
<div class="panel">
<p class="texto-muted" style="font-size:12.5px; margin:0;">
Las altas, contraseñas y el acceso al área CC se gestionan en <strong>EXPLO → Usuarios</strong>.
En cuanto una persona con acceso a CC entre aquí por primera vez, aparecerá en esta tabla para que le
asignes producción y rol dentro de CC. Los administradores de EXPLO son siempre administradores aquí.
</p>
</div>
<div id="tabla-usuarios"><div class="vacio">Cargando…</div></div>
`;
const snap = await db.collection('usuarios').get();
const usuarios = snap.docs.map(d => ({ id: d.id, ...d.data() }))
.sort((a, b) => (a.nombre || '').localeCompare(b.nombre || '', 'es'));
pintarTablaUsuarios(usuarios);
}
