import Link from "next/link";
import { ShieldCheck, Lock } from "lucide-react";
import { AREAS, area, puedeEntrar } from "@/lib/areas";
import { getSesion } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

function saludo() {
  const h = Number(new Date().toLocaleString("es-ES", { hour: "numeric", hour12: false, timeZone: "Europe/Madrid" }));
  return h < 14 ? "Buenos días" : h < 21 ? "Buenas tardes" : "Buenas noches";
}

export default async function InicioPage({ searchParams }: { searchParams: Promise<{ sin_permiso?: string }> }) {
  const { sin_permiso } = await searchParams;
  const sesion = await getSesion();
  if (!sesion) return null;
  const { perfil, permisos, esAdmin } = sesion;

  const visibles = AREAS.filter((a) => puedeEntrar(permisos, esAdmin, a.id));
  const nombre = (perfil?.nombre ?? "").split(" ")[0];
  const denegada = sin_permiso ? area(sin_permiso) : undefined;

  return (
    <div className="space-y-7">
      <div>
        <h1 className="font-[family-name:var(--font-display)] text-3xl sm:text-4xl font-semibold leading-none">
          {saludo()}{nombre ? `, ${nombre}` : ""}
        </h1>
        <p className="mt-1.5 text-muted">Elige el área de trabajo</p>
      </div>

      {denegada && (
        <p className="card p-4 text-sm flex items-center gap-2">
          <Lock size={16} className="text-warn" />
          No tienes acceso a {denegada.sigla}. Pide permiso al administrador.
        </p>
      )}

      {visibles.length === 0 ? (
        <div className="card p-6 max-w-xl">
          <p className="font-semibold">Todavía no tienes áreas asignadas</p>
          <p className="text-sm text-muted mt-1">
            El administrador tiene que darte acceso a las áreas en las que trabajas.
          </p>
        </div>
      ) : (
        <nav aria-label="Áreas de trabajo" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
          {visibles.map((a) => {
            const Icon = a.icon;
            const soloVer = !esAdmin && permisos[a.id] === "ver";
            return (
              <Link
                key={a.id}
                href={a.ruta}
                className="card group p-4 sm:p-5 flex flex-col gap-4 min-h-44 transition hover:-translate-y-0.5 hover:shadow-lg focus-visible:outline-2"
                style={{ borderTop: `4px solid ${a.color}` }}
              >
                <span
                  className="grid place-items-center size-14 sm:size-16 rounded-2xl text-white shadow-sm transition group-hover:scale-105"
                  style={{ background: a.color }}
                >
                  <Icon size={30} />
                </span>
                <span className="mt-auto">
                  <span className="block font-[family-name:var(--font-display)] text-2xl font-bold tracking-wide leading-none">
                    {a.sigla}
                  </span>
                  <span className="block text-sm text-muted mt-1 leading-snug">{a.descripcion}</span>
                  <span className="flex flex-wrap gap-1.5 mt-2">
                    {a.estado === "migracion" && <Chip color="var(--warn)">En mudanza</Chip>}
                    {soloVer && <Chip color="var(--muted)">Solo consulta</Chip>}
                  </span>
                </span>
              </Link>
            );
          })}

          {esAdmin && (
            <Link
              href="/admin/usuarios"
              className="card group p-4 sm:p-5 flex flex-col gap-4 min-h-44 border-dashed transition hover:-translate-y-0.5 hover:shadow-lg"
            >
              <span className="grid place-items-center size-14 sm:size-16 rounded-2xl bg-ink text-ink-text shadow-sm">
                <ShieldCheck size={30} />
              </span>
              <span className="mt-auto">
                <span className="block font-[family-name:var(--font-display)] text-2xl font-bold tracking-wide leading-none">
                  USUARIOS
                </span>
                <span className="block text-sm text-muted mt-1 leading-snug">Accesos y permisos por área</span>
              </span>
            </Link>
          )}
        </nav>
      )}
    </div>
  );
}

function Chip({ color, children }: { color: string; children: React.ReactNode }) {
  return (
    <span
      className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold uppercase tracking-wide"
      style={{ color, background: `color-mix(in srgb, ${color} 13%, transparent)` }}
    >
      {children}
    </span>
  );
}
