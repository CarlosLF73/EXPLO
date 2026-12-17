import Link from "next/link";
import { ArrowLeft, ExternalLink, Truck } from "lucide-react";
import { area, type AreaId } from "@/lib/areas";

/** Página de un área que todavía funciona en su app antigua mientras se muda aquí. */
export function AreaEnMigracion({ id, esAdmin }: { id: AreaId; esAdmin: boolean }) {
  const a = area(id)!;
  const Icon = a.icon;
  return (
    <div className="max-w-3xl space-y-5">
      <Link href="/" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-text">
        <ArrowLeft size={16} /> Inicio
      </Link>

      <div className="flex items-center gap-4">
        <span className="grid place-items-center size-16 rounded-2xl text-white shadow-sm shrink-0"
          style={{ background: a.color }}>
          <Icon size={32} />
        </span>
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em]" style={{ color: a.color }}>{a.sigla}</p>
          <h1 className="font-[family-name:var(--font-display)] text-3xl sm:text-4xl font-semibold leading-tight">
            {a.nombre}
          </h1>
          <p className="text-muted">{a.descripcion}</p>
        </div>
      </div>

      <div className="card p-5 sm:p-6 space-y-4">
        <div className="flex items-start gap-3">
          <span className="grid place-items-center size-10 rounded-xl bg-surface-2 text-accent shrink-0">
            <Truck size={20} />
          </span>
          <div>
            <p className="font-semibold">Área en mudanza</p>
            <p className="text-sm text-muted">
              Esta área se está trasladando a la app. Mientras tanto sigue funcionando en su versión actual,
              con sus mismos datos.
            </p>
          </div>
        </div>

        {a.urlActual && (
          <a href={a.urlActual} target="_blank" rel="noopener noreferrer" className="btn btn-primary">
            <ExternalLink size={18} /> Abrir la versión actual
          </a>
        )}

        {!a.urlActual && a.notaActual && (
          <p className="text-sm rounded-lg bg-surface-2 px-3 py-2.5">{a.notaActual}</p>
        )}

        {a.incluye && (
          <div>
            <p className="label">Qué tendrá aquí</p>
            <ul className="space-y-1.5 text-[15px]">
              {a.incluye.map((p) => (
                <li key={p} className="flex gap-2"><span style={{ color: a.color }}>•</span>{p}</li>
              ))}
            </ul>
          </div>
        )}

        <p className="text-sm text-muted border-t border-border pt-4">
          Al mudarse usará la base común de trabajadores y los permisos de esta app: un solo usuario y
          contraseña para todo.
          {esAdmin && " Los permisos de quién entra se asignan en Usuarios."}
        </p>
      </div>
    </div>
  );
}
