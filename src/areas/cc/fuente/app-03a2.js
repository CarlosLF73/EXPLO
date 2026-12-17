function filaResumenViajeInforme(v) {
  return {
    'Producción': nombreProduccion(v.produccion),
    'Programa': v.programa || '',
    'Sección': v.seccion || '',
    'Cobertura': v.cobertura || '',
    'Lugar': v.lugar || '',
    'Redactor/a': v.redactor || '',
    'Operadores': (v.operadores || []).join(', '),
    'Fecha inicio': v.fechaInicio || '',
    'Fecha fin': v.fechaFin || '',
    'Nº jornadas': v.numJornadas || 0,
    'Días de descanso': v.diasDescanso || 0,
    'Horas (nuestro)': horasAMinutos(v.totalHorasNuestro || 0),
    'Horas (plataforma)': horasAMinutos(v.totalHorasPlataforma || 0),
    'Dietas': v.totalDietas || 0,
    'Plus viaje': v.totalPlusViaje || 0,
    'Descanso mínimo entre turnos (h)': horasAMinutos(v.descansoMinEntreTurnos),
    'Transporte ida': v.transporteIda || '',
    'Transporte regreso': v.transporteRegreso || '',
    'Transporte in situ': v.transporteInSitu || '',
    'Notas': v.notas || '',
  };
}
