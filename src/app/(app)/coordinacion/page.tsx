import { exigirArea } from "@/lib/supabase/server";
import { MarcoArea } from "@/components/MarcoArea";

export const dynamic = "force-dynamic";

export default async function CoordinacionPage() {
  await exigirArea("coordinacion");
  return <MarcoArea src="/coordinacion/app" titulo="Coordinación · Cuadrante de turnos" />;
}
