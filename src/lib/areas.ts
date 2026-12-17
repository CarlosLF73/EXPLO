import {
  Camera, CalendarDays, Receipt, Route, Scale, HardHat, Contact,
  LayoutGrid, Boxes, Car, Users, type LucideIcon,
} from "lucide-react";

export type AreaId = "explo" | "coordinacion" | "macs" | "cc" | "hs" | "epis" | "personal";
export type Nivel = "ver" | "editar";

export type Seccion = { href: string; label: string; icon: LucideIcon };

export type Area = {
  id: AreaId;
  sigla: string;
  nombre: string;
  descripcion: string;
  icon: LucideIcon;
  color: string;
  ruta: string;
  /** "activa": funciona dentro de la app. "migracion": aún vive en su app antigua. */
  estado: "activa" | "migracion";
  /** Dirección de la app antigua mientras dure la mudanza */
  urlActual?: string;
  /** Dónde está la versión actual cuando no tiene dirección web */
  notaActual?: string;
  /** Qué incluye el área (se muestra mientras está en migración) */
  incluye?: string[];
  secciones?: Seccion[];
  /** Solo se muestra en el inicio a quien tenga permiso explícito o sea administrador */
  base?: boolean;
};

export const AREAS: Area[] = [
  {
    id: "explo", sigla: "EXPLO", nombre: "Explotación",
    descripcion: "Cámaras, inventario, flota y operadores",
    icon: Camera, color: "#2f6fed", ruta: "/explo", estado: "activa",
    secciones: [
      { href: "/explo", label: "Panel", icon: LayoutGrid },
      { href: "/explo/camaras", label: "Cámaras", icon: Camera },
      { href: "/explo/inventario", label: "Inventario", icon: Boxes },
      { href: "/explo/flota", label: "Flota", icon: Car },
      { href: "/explo/operadores", label: "Operadores", icon: Users },
    ],
  },
  {
    id: "coordinacion", sigla: "COORD", nombre: "Coordinación",
    descripcion: "Cuadrante de turnos de Atresmedia Madrid",
    icon: CalendarDays, color: "#12974a", ruta: "/coordinacion", estado: "migracion",
    notaActual: "La versión actual (cuadrante_turnos.html, proyecto sextacoor) funciona en local y guarda los datos en el navegador de cada equipo.",
    incluye: [
      "Cuadrante y planning por turnos (mañana, tarde, completo, fin de semana)",
      "Vistas diaria, semanal, mensual y anual",
      "Fichas de trabajadores, activos y bajas, festivos y convenio",
      "Exportación a Excel y PDF",
    ],
  },
  {
    id: "macs", sigla: "MACS", nombre: "Gastos",
    descripcion: "Mantenimiento, alquileres, compras y servicios",
    icon: Receipt, color: "#b26a00", ruta: "/macs", estado: "migracion",
    urlActual: "https://charlylopez-png.github.io/mfr-gastos/",
    incluye: [
      "Gastos de mantenimiento, alquileres, compras y servicios",
      "Reparto por producción y BI para refacturar",
      "Nº de pedido SAP y documentos adjuntos",
    ],
  },
  {
    id: "cc", sigla: "CC", nombre: "Control de coberturas",
    descripcion: "Viajes, jornadas y rotación del personal",
    icon: Route, color: "#e85d0c", ruta: "/cc", estado: "migracion",
    urlActual: "https://control-coberturas.vercel.app/",
    incluye: [
      "Viajes y jornadas por persona",
      "Ofertas de viaje y rotación",
      "Informes en Excel y PDF",
    ],
  },
  {
    id: "hs", sigla: "HS", nombre: "Horas sindicales",
    descripcion: "Cupo mensual y cesiones del comité",
    icon: Scale, color: "#7c3aed", ruta: "/hs", estado: "migracion",
    urlActual: "https://charlylopez-png.github.io/horas-sindicales/",
    incluye: [
      "Cupo de 20 h al mes por miembro del comité",
      "Anotaciones por día y franja, con cesiones entre compañeros",
      "Avisos de límite e histórico anual",
    ],
  },
  {
    id: "epis", sigla: "EPIS", nombre: "EPIs y PRL",
    descripcion: "Entrega y control de equipos de protección",
    icon: HardHat, color: "#c62d2d", ruta: "/epis", estado: "migracion",
    notaActual: "La versión actual (epis_prl.html, proyecto sextacoor) funciona en local y guarda los datos en el navegador de cada equipo.",
    incluye: [
      "Material de protección individual por trabajador",
      "Entregas, tallas y reposiciones",
      "Exportación a Excel y PDF",
    ],
  },
  {
    id: "personal", sigla: "PERSONAL", nombre: "Base de trabajadores",
    descripcion: "Ficha común de cada trabajador y sus áreas",
    icon: Contact, color: "#5d6878", ruta: "/personal", estado: "activa", base: true,
  },
];

export const area = (id: string) => AREAS.find((a) => a.id === id);

/** Área a la que pertenece una ruta (o undefined en el inicio y páginas generales). */
export function areaDeRuta(path: string) {
  return AREAS.find((a) => path === a.ruta || path.startsWith(a.ruta + "/"));
}

export type Permisos = Partial<Record<AreaId, Nivel>>;

export function puedeEntrar(permisos: Permisos, esAdmin: boolean, id: AreaId) {
  return esAdmin || !!permisos[id];
}

export function puedeEditar(permisos: Permisos, esAdmin: boolean, id: AreaId) {
  return esAdmin || permisos[id] === "editar";
}
