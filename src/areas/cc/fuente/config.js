// ============================================================
// CONFIGURACIÓN — Control de Coberturas (integrado en EXPLO)
// Ya no usa Firebase: los datos se guardan en el Supabase de EXPLO.
// ============================================================

// 1) Producciones. id = clave interna (no cambiar sin más), nombre = lo
// que se ve en pantalla, color = acento visual de esa producción.
const PRODUCCIONES = [
{ id: "la_sexta", nombre: "laSexta", color: "#2f9e44" },
{ id: "antena3", nombre: "Antena 3", color: "#e8590c" },
];

// 2) Opciones de transporte (puedes añadir/quitar libremente).
const OPCIONES_TRANSPORTE = ["Coche", "Furgoneta", "Avión", "Tren", "Otro"];

// 3) Tipos de dieta para el registro "Plataforma". Se muestran como un
// grupo de casillas (se puede marcar más de una si hiciera falta).
const OPCIONES_DIETA = [
{ key: "medioNac", etiqueta: "1/2 NAC" },
{ key: "nac", etiqueta: "NAC" },
{ key: "medioInt", etiqueta: "1/2 INT" },
{ key: "int", etiqueta: "INT" },
];

// 4) Resultados posibles al ofrecerle un viaje a un operador dentro de la
// rotación (ver pestaña "Rotación"). color = color del punto en el
// historial visual. En los tres se puede añadir una nota opcional.
const OPCIONES_RESULTADO_OFERTA = [
{ key: "aceptado", etiqueta: "Aceptó", color: "#2f9e44" },
{ key: "incompatibilidad", etiqueta: "Incompatibilidad de planning", color: "#f08c00" },
{ key: "rechazo", etiqueta: "Rechazó", color: "#e03131" },
];
