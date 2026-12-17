// Convierte las páginas de las áreas migradas (src/areas/<área>/index.html) y la capa común
// (src/areas/_compartido/nube.js) en módulos que el servidor sirve sin leer archivos en tiempo
// de ejecución. Se ejecuta solo antes de "dev" y "build".
import { readdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";

import { execFileSync } from "node:child_process";

const base = "src/areas";
// CC se monta a partir de sus archivos originales (src/areas/cc/fuente)
execFileSync(process.execPath, ["src/areas/cc/montar.mjs"], { stdio: "inherit" });
const modulo = (origen) =>
  `// Generado por scripts/empaquetar-areas.mjs a partir de ${origen}. No editar a mano.\n` +
  `const contenido: string = ${JSON.stringify(readFileSync(origen, "utf8"))};\nexport default contenido;\n`;

for (const area of readdirSync(base, { withFileTypes: true }).filter((d) => d.isDirectory())) {
  const html = join(base, area.name, "index.html");
  if (existsSync(html)) writeFileSync(join(base, area.name, "pagina.generada.ts"), modulo(html));
}
writeFileSync(join(base, "_compartido", "nube.generada.ts"), modulo(join(base, "_compartido", "nube.js")));
console.log("Áreas empaquetadas");
