import Link from "next/link";
import { DatabaseZap } from "lucide-react";
import { exigirArea } from "@/lib/supabase/server";
import { MarcoArea } from "@/components/MarcoArea";

export const dynamic = "force-dynamic";

export default async function MacsPage() {
  const { esAdmin } = await exigirArea("macs");
  return (
    <MarcoArea
      src="/macs/app"
      titulo="MACS · Mantenimiento, alquileres, compras y servicios"
      barra={esAdmin && (
        <Link href="/macs/importar" className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-text">
          <DatabaseZap size={14} /> Importar datos del MACS antiguo
        </Link>
      )}
    />
  );
}
