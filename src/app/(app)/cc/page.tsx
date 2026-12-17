import Link from "next/link";
import { DatabaseZap } from "lucide-react";
import { exigirArea } from "@/lib/supabase/server";
import { MarcoArea } from "@/components/MarcoArea";

export const dynamic = "force-dynamic";

export default async function CcPage() {
  const { esAdmin } = await exigirArea("cc");
  return (
    <MarcoArea
      src="/cc/app"
      titulo="CC · Control de coberturas"
      barra={esAdmin && (
        <Link href="/cc/importar" className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-text">
          <DatabaseZap size={14} /> Importar datos de la app antigua (Firebase)
        </Link>
      )}
    />
  );
}
