// Convierte las páginas de las áreas migradas (src/areas/<área>/index.html) en módulos
// que el servidor puede servir sin leer archivos en tiempo de ejecución.
// Se ejecuta solo antes de "dev" y "build".
import { readdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const base = "src/areas";
for (const area of readdirSync(base, { withFileTypes: true }).filter((d) => d.isDirectory())) {
  const html = join(base, area.name, "index.html");
  if (!existsSync(html)) continue;
  const salida = join(base, area.name, "pagina.generada.ts");
  writeFileSync(
    salida,
    `// Generado por scripts/empaquetar-areas.mjs a partir de index.html. No editar a mano.\nconst pagina: string = ${JSON.stringify(readFileSync(html, "utf8"))};\nexport default pagina;\n`,
  );
  console.log(`área ${area.name}: ${salida}`);
}
