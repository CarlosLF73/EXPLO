// Monta src/areas/cc/index.html (una sola página) a partir de fuente/:
// plantilla + estilos + capa Firebase→EXPLO + configuración + código de la app, en orden.
// Uso: node src/areas/cc/montar.mjs   (se ejecuta solo desde scripts/empaquetar-areas.mjs)
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = dirname(fileURLToPath(import.meta.url));
const f = (n) => readFileSync(join(dir, "fuente", n), "utf8");
const ORDEN = [
  "firestore-explo.js", "config.js", "app-01.js", "app-02.js",
  "app-03a1.js", "app-03a2.js", "app-03a3.js", "app-03a4.js", "app-03b.js", "app-03c.js",
  "app-04a.js", "app-04b.js", "app-05a.js", "app-05b.js",
  "app-06a.js", "app-06b.js", "app-06c.js", "app-06d.js", "app-07.js", "app-08-coherencia.js",
];
const scripts = ORDEN.map((n) => `<script>\n/* ---- ${n} ---- */\n${f(n).replace(/<\/script/gi, "<\\/script")}\n</script>`).join("\n");
const html = readFileSync(join(dir, "plantilla.html"), "utf8")
  .replace("/*__ESTILOS__*/", () => f("style.css"))
  .replace("<!--__SCRIPTS__-->", () => scripts);
writeFileSync(join(dir, "index.html"), html);
