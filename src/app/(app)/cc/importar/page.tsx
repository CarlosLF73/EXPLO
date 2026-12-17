import { redirect } from "next/navigation";
import { getSesion } from "@/lib/supabase/server";
import { ImportadorCc } from "./ImportadorCc";

export const dynamic = "force-dynamic";

export default async function ImportarCcPage() {
  const sesion = await getSesion();
  if (!sesion?.esAdmin) redirect("/cc");
  return <ImportadorCc />;
}
