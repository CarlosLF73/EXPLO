import Link from "next/link";
import { DatabaseZap } from "lucide-react";
import { exigirArea } from "@/lib/supabase/server";
import { MarcoArea } from "@/components/MarcoArea";

export const dynamic = "force-dynamic";

export default async function HsPage() {
  const { esAdmin } = await exigirArea("hs");
  return (
    <MarcoArea
      src="/hs/app"
      titulo="HS · Horas sindicales"
      barra={esAdmin && (
        <Link href="/hs/importar" className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-text">
          <DatabaseZap size={14} /> Importar datos de la app antigua (Firebase)
        </Link>
      )}
    />
  );
}
