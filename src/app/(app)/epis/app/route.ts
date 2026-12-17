import { servirArea } from "@/lib/servirArea";
import pagina from "@/areas/epis/pagina.generada";

export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return servirArea(request, "epis", pagina, true);
}
