import { exigirArea } from "@/lib/supabase/server";
import { MarcoArea } from "@/components/MarcoArea";

export const dynamic = "force-dynamic";

export default async function EpisPage() {
  await exigirArea("epis");
  return <MarcoArea src="/epis/app" titulo="EPIS · EPIs y PRL" />;
}
