import { exigirArea } from "@/lib/supabase/server";
import { AreaEnMigracion } from "@/components/AreaEnMigracion";

export const dynamic = "force-dynamic";

export default async function Page() {
  const { esAdmin } = await exigirArea("hs");
  return <AreaEnMigracion id="hs" esAdmin={esAdmin} />;
}
