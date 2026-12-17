import { exigirArea } from "@/lib/supabase/server";
import { AreaEnMigracion } from "@/components/AreaEnMigracion";

export const dynamic = "force-dynamic";

export default async function Page() {
  const { esAdmin } = await exigirArea("macs");
  return <AreaEnMigracion id="macs" esAdmin={esAdmin} />;
}
