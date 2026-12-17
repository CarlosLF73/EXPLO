const COLUMNAS_JORNADA_INFORME = [
'Viaje', 'Nº jornada', 'Fecha', 'Inicio jornada', 'Fin jornada', 'Horas trabajadas',
'Horas grabación', 'Horas descanso/comida', 'Descanso desde jornada anterior (h)',
'Llegada hotel', 'Notas del día', 'Plataforma inicio', 'Plataforma fin',
'Plataforma descanso (h)', 'Plataforma total (h)', 'Dieta', 'Plus viaje', 'LiveU',
'Plus FS', 'Noct', 'Plus Viaje SP', 'Jornada Xtra', 'Jornada Xtra fuera de turno', 'Festivo',
];

function filaVacia(overrides) {
const fila = {};
COLUMNAS_JORNADA_INFORME.forEach(col => { fila[col] = ''; });
return { ...fila, ...overrides };
}

// Construye, para un viaje, una fila de cabecera bien visible (para
// distinguir claramente dónde empieza cada viaje dentro del listado de
// jornadas) seguida de una fila por cada una de sus jornadas.
function filasViajeConCabecera(v) {
const etiquetaViaje = [
`▶ ${v.cobertura || '(sin nombre)'}`,
formatFechaRango(v.fechaInicio, v.fechaFin),
(v.operadores || []).length ? v.operadores.join(', ') : null,
].filter(Boolean).join(' · ');
const cabecera = filaVacia({ 'Viaje': etiquetaViaje });
const filas = filasJornadasViajeInforme(v);
if (filas.length === 0) return [cabecera, filaVacia({ 'Nº jornada': '(sin jornadas registradas)' })];
return [cabecera, ...filas];
}
