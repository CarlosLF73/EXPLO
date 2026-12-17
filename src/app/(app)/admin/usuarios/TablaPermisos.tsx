"use client";

import { useMemo, useState, useTransition } from "react";
import { Aviso } from "@/components/PantallaAcceso";
import { AREAS, type AreaId, type Nivel } from "@/lib/areas";
import { fijarPermiso, type Resultado } from "./actions";
import type { Fila } from "./TablaUsuarios";

export type PermisoFila = { usuario_id: string; area_id: AreaId; nivel: Nivel };

const OPCIONES: { id: "" | Nivel; label: string }[] = [
  { id: "", label: "—" },
  { id: "ver", label: "Ver" },
  { id: "editar", label: "Editar" },
];

/** Cuadro usuario × área: el administrador decide quién entra en cada área y si puede editar. */
export function TablaPermisos({
  filas, permisos, sinMigracion,
}: { filas: Fila[]; permisos: PermisoFila[]; sinMigracion: boolean }) {
  const [pendiente, start] = useTransition();
  const [aviso, setAviso] = useState<Resultado | null>(null);
  const [local, setLocal] = useState<Record<string, Nivel | "">>({});

  const mapa = useMemo(() => {
    const m: Record<string, Nivel | ""> = {};
    for (const p of permisos) m[`${p.usuario_id}|${p.area_id}`] = p.nivel;
    return { ...m, ...local };
  }, [permisos, local]);

  function cambiar(usuarioId: string, areaId: AreaId, nivel: Nivel | "") {
    const k = `${usuarioId}|${areaId}`;
    setLocal((l) => ({ ...l, [k]: nivel }));
    start(async () => {
      const r = await fijarPermiso(usuarioId, areaId, nivel || null);
      if (!r.ok) {
        setLocal((l) => { const c = { ...l }; delete c[k]; return c; });
        setAviso(r);
      } else setAviso(null);
    });
  }

  const usuarios = filas.filter((f) => f.activo);

  return (
    <section className="space-y-3" aria-labelledby="tit-permisos">
      <div>
        <h2 id="tit-permisos" className="font-[family-name:var(--font-display)] text-2xl font-semibold">
          Permisos por área
        </h2>
        <p className="text-sm text-muted">
          Cada usuario solo ve en el inicio las áreas que tenga aquí. <b>Ver</b> permite consultar;
          <b> Editar</b> permite además dar de alta y modificar. Los administradores entran en todo.
        </p>
      </div>

      {sinMigracion && (
        <Aviso tipo="error">
          Falta aplicar la migración 0006 en Supabase: hasta entonces los permisos no se pueden guardar.
        </Aviso>
      )}
      {aviso && <Aviso tipo={aviso.ok ? "ok" : "error"}>{aviso.mensaje}</Aviso>}

      <div className="card overflow-x-auto">
        <table className="w-full text-sm min-w-[860px]">
          <thead>
            <tr className="border-b border-border">
              <th className="px-4 py-3 text-left font-semibold text-muted">Usuario</th>
              {AREAS.map((a) => {
                const Icon = a.icon;
                return (
                  <th key={a.id} className="px-2 py-3 font-semibold text-center">
                    <span className="inline-flex flex-col items-center gap-1">
                      <span className="grid place-items-center size-8 rounded-lg text-white" style={{ background: a.color }}>
                        <Icon size={16} />
                      </span>
                      <span className="text-xs tracking-wide">{a.sigla}</span>
                    </span>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {usuarios.map((f) => (
              <tr key={f.id} className="border-b border-border last:border-0">
                <td className="px-4 py-2.5">
                  <p className="font-semibold leading-tight">{f.nombre || f.email}</p>
                  {f.nombre && <p className="text-xs text-muted">{f.email}</p>}
                </td>
                {AREAS.map((a) => {
                  if (f.rol === "admin") {
                    return <td key={a.id} className="px-2 py-2.5 text-center text-xs font-semibold text-accent">Todo</td>;
                  }
                  const v = mapa[`${f.id}|${a.id}`] ?? "";
                  return (
                    <td key={a.id} className="px-2 py-2.5 text-center">
                      <select
                        className="input !min-h-9 !w-[92px] !text-sm !px-2"
                        value={v}
                        disabled={pendiente || sinMigracion}
                        onChange={(e) => cambiar(f.id, a.id, e.target.value as Nivel | "")}
                        aria-label={`${a.sigla} para ${f.nombre || f.email}`}
                        style={v ? { borderColor: a.color, fontWeight: 600 } : undefined}
                      >
                        {OPCIONES.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                      </select>
                    </td>
                  );
                })}
              </tr>
            ))}
            {usuarios.length === 0 && (
              <tr><td colSpan={AREAS.length + 1} className="px-4 py-6 text-center text-muted">No hay usuarios activos.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
