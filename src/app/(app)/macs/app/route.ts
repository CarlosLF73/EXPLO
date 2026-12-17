import { NextResponse } from "next/server";
import { getSesion } from "@/lib/supabase/server";
import { puedeEntrar } from "@/lib/areas";
import pagina from "@/areas/macs/pagina.generada";

export const dynamic = "force-dynamic";

/** Sirve la página de MACS (dentro del marco de /macs) solo a quien tiene permiso en el área. */
export async function GET(request: Request) {
  const sesion = await getSesion();
  if (!sesion) return NextResponse.redirect(new URL("/login", request.url));
  if (!puedeEntrar(sesion.permisos, sesion.esAdmin, "macs")) {
    return new NextResponse("Sin permiso para MACS", { status: 403 });
  }
  const html = pagina
    .replace("__SUPABASE_URL__", process.env.NEXT_PUBLIC_SUPABASE_URL!)
    .replace("__SUPABASE_ANON__", process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
  return new NextResponse(html, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "x-frame-options": "SAMEORIGIN",
    },
  });
}
