import { createClient, exigirArea } from "@/lib/supabase/server";
import { ListaPersonal, type Trabajador, type TrabajadorArea } from "./ListaPersonal";

export const dynamic = "force-dynamic";

export default async function PersonalPage() {
  const { puedeEditar } = await exigirArea("personal");
  const supabase = await createClient();
  const [t, ta] = await Promise.all([
    supabase.from("operadores")
      .select("id, nombre, apellidos, alias, num_empleado, puesto, categoria, departamento, telefono, telefono_personal, contrato, email, sede_id, produccion_id, activo, notas")
      .order("apellidos").returns<Trabajador[]>(),
    supabase.from("trabajador_areas").select("trabajador_id, area_id, papel, hasta").returns<TrabajadorArea[]>(),
  ]);

  if (t.error || ta.error) {
    return (
      <div className="card p-5 max-w-2xl space-y-2">
        <p className="font-semibold">La base común de trabajadores aún no está preparada</p>
        <p className="text-sm text-muted">
          Hay que aplicar la migración <code>0006_areas_permisos_trabajadores.sql</code> en Supabase.
        </p>
        <p className="text-xs text-danger">{(t.error ?? ta.error)?.message}</p>
      </div>
    );
  }
  return <ListaPersonal trabajadores={t.data ?? []} areas={ta.data ?? []} puedeEditar={puedeEditar} />;
}
