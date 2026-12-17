import { servirArea } from "@/lib/servirArea";
import pagina from "@/areas/coordinacion/pagina.generada";

export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return servirArea(request, "coordinacion", pagina, true);
}
