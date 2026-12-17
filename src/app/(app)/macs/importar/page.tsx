import { redirect } from "next/navigation";
import { getSesion } from "@/lib/supabase/server";
import { Importador } from "./Importador";

export const dynamic = "force-dynamic";

export default async function ImportarMacsPage() {
  const sesion = await getSesion();
  if (!sesion?.esAdmin) redirect("/macs");
  return <Importador />;
}
