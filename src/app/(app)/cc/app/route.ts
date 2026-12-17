import { servirArea } from "@/lib/servirArea";
import pagina from "@/areas/cc/pagina.generada";

export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return servirArea(request, "cc", pagina, true);
}
