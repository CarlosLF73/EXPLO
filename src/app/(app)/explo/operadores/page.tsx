import { createClient, getSesion } from "@/lib/supabase/server";
import { ListaOperadores, type Operador } from "./ListaOperadores";

export const dynamic = "force-dynamic";

export default async function OperadoresPage() {
  const sesion = await getSesion();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("operadores")
    .select("id, nombre, apellidos, alias, telefono, telefono_personal, contrato, email, sede_id, produccion_id, activo, notas")
    .order("apellidos")
    .returns<Operador[]>();

  // Base común: en EXPLO salen los trabajadores del área EXPLO (y los que aún no tienen área)
  const { data: areas, error: eAreas } = await supabase
    .from("trabajador_areas").select("trabajador_id, area_id").returns<{ trabajador_id: string; area_id: string }[]>();
  let lista = data ?? [];
  if (!eAreas && areas) {
    const conArea = new Set(areas.map((a) => a.trabajador_id));
    const enExplo = new Set(areas.filter((a) => a.area_id === "explo").map((a) => a.trabajador_id));
    lista = lista.filter((o) => enExplo.has(o.id) || !conArea.has(o.id));
  }

  if (error) return <p className="card p-4 text-danger text-sm">No se han podido cargar los operadores: {error.message}</p>;
  return <ListaOperadores operadores={lista} esAdmin={sesion?.perfil?.rol === "admin"} />;
}
