import Link from "next/link";
import { DatabaseZap } from "lucide-react";
import { exigirArea } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function MacsPage() {
  const { esAdmin } = await exigirArea("macs");
  return (
    <div className="-my-5 sm:-my-7" style={{ width: "100vw", marginLeft: "calc(50% - 50vw)" }}>
      {esAdmin && (
        <div className="flex justify-end px-3 sm:px-5 py-1.5 bg-surface-2 border-b border-border">
          <Link href="/macs/importar" className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-text">
            <DatabaseZap size={14} /> Importar datos del MACS antiguo
          </Link>
        </div>
      )}
      <iframe
        src="/macs/app"
        title="MACS · Mantenimiento, alquileres, compras y servicios"
        className="block w-full border-0 bg-white"
        style={{ height: esAdmin ? "calc(100dvh - 3.75rem - 2rem)" : "calc(100dvh - 3.75rem)" }}
      />
    </div>
  );
}
