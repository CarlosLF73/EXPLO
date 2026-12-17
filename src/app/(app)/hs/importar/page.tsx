import { redirect } from "next/navigation";
import { getSesion } from "@/lib/supabase/server";
import { ImportadorHs } from "./ImportadorHs";

export const dynamic = "force-dynamic";

export default async function ImportarHsPage() {
  const sesion = await getSesion();
  if (!sesion?.esAdmin) redirect("/hs");
  return <ImportadorHs />;
}
