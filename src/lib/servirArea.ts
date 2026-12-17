import "server-only";
import { NextResponse } from "next/server";
import { getSesion } from "@/lib/supabase/server";
import { puedeEntrar, type AreaId } from "@/lib/areas";
import nube from "@/areas/_compartido/nube.generada";

const SUPABASE_JS = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2";

/**
 * Sirve la página original de un área migrada (dentro del marco de /<área>), solo a quien
 * tiene permiso. Con `conNube`, inyecta antes de su código la capa común (sesión compartida y
 * guardado en el servidor), para las apps que antes guardaban en un archivo o en el navegador.
 */
export async function servirArea(request: Request, area: AreaId, pagina: string, conNube = false) {
  const sesion = await getSesion();
  if (!sesion) return NextResponse.redirect(new URL("/login", request.url));
  if (!puedeEntrar(sesion.permisos, sesion.esAdmin, area)) {
    return new NextResponse("Sin permiso para esta área", { status: 403 });
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
  let html = pagina.replace("__SUPABASE_URL__", url).replace("__SUPABASE_ANON__", anon);
  if (conNube) {
    const capa = nube.replace("__SUPABASE_URL__", url).replace("__SUPABASE_ANON__", anon).replace("__AREA__", area);
    const i = html.indexOf("<script");
    html = html.slice(0, i) + `<script src="${SUPABASE_JS}"></script>\n<script>${capa}</script>\n` + html.slice(i);
  }
  return new NextResponse(html, {
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-frame-options": "SAMEORIGIN" },
  });
}
