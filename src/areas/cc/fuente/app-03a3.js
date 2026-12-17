function filasJornadasViajeInforme(v) {
if (!v.jornadas.length) return [];
return v.jornadas.map((j, i) => {
const n = migrarNuestroLegacy(j.nuestro);
if (j.descanso) {
return {
'Viaje': v.cobertura || '',
'Nº jornada': i + 1,
'Fecha': j.fecha || '',
'Inicio jornada': 'DÍA DE DESCANSO',
'Fin jornada': '', 'Horas trabajadas': '', 'Horas grabación': '', 'Horas descanso/comida': '',
'Descanso desde jornada anterior (h)': '', 'Llegada hotel': '',
'Notas del día': n.notas || '',
'Plataforma inicio': '', 'Plataforma fin': '', 'Plataforma descanso (h)': '', 'Plataforma total (h)': '',
'Dieta': '', 'Plus viaje': '', 'LiveU': '', 'Plus FS': '', 'Noct': '', 'Plus Viaje SP': '',
'Jornada Xtra': '', 'Jornada Xtra fuera de turno': '', 'Festivo': '',
};
}
const p = j.plataforma || {};
const totalN = calcularTotalNuestro(n);
const totalGrab = calcularHorasGrabacion(n, totalN);
const totalDescanso = sumaDescansos(n);
const descansoEntreTurnos = i > 0 ? horasDescansoEntreTurnos(v.jornadas[i - 1], j) : null;
return {
'Viaje': v.cobertura || '',
'Nº jornada': i + 1,
'Fecha': j.fecha || '',
'Inicio jornada': n.horaSalida || '',
'Fin jornada': n.horaFinJornada || '',
'Horas trabajadas': horasAMinutos(totalN),
'Horas grabación': horasAMinutos(totalGrab),
'Horas descanso/comida': horasAMinutos(totalDescanso),
'Descanso desde jornada anterior (h)': horasAMinutos(descansoEntreTurnos),
'Llegada hotel': n.horaLlegadaHotel || '',
'Notas del día': n.notas || '',
'Plataforma inicio': p.horaComienzo || '',
'Plataforma fin': p.horaFin || '',
'Plataforma descanso (h)': horasAMinutos(p.descansoHoras),
'Plataforma total (h)': horasAMinutos(p.totalHoras),
'Dieta': dietasSeleccionadas(p).join(', '),
'Plus viaje': p.plusViaje ? 'Sí' : '',
'LiveU': p.liveU ? 'Sí' : '',
'Plus FS': p.plusFS ? 'Sí' : '',
'Noct': p.noct ? 'Sí' : '',
'Plus Viaje SP': p.plusViajeSP ? 'Sí' : '',
'Jornada Xtra': p.jornadaXtra ? 'Sí' : '',
'Jornada Xtra fuera de turno': p.jornadaXtraFueraTurno ? 'Sí' : '',
'Festivo': p.festivo ? 'Sí' : '',
};
});
}
