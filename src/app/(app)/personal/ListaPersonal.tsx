"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Pencil, Phone, UserX, UserCheck, Download } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Aviso } from "@/components/PantallaAcceso";
import { AREAS, type AreaId } from "@/lib/areas";
import {
  Buscador, Cabecera, Campo, Insignia, Modal, PRODUCCIONES, SEDES, Vacio, nombreSede, prodInfo,
} from "@/components/ui";

export type Trabajador = {
  id: string;
  nombre: string;
  apellidos: string | null;
  alias: string | null;
  num_empleado: string | null;
  puesto: string | null;
  categoria: string | null;
  departamento: string | null;
  telefono: string | null;
  telefono_personal: string | null;
  contrato: string | null;
  email: string | null;
  sede_id: string | null;
  produccion_id: string | null;
  activo: boolean;
  notas: string | null;
};
export type TrabajadorArea = { trabajador_id: string; area_id: AreaId; papel: string | null; hasta: string | null };

// Áreas a las que se puede adscribir un trabajador (la base común no es un área de trabajo)
const AREAS_TRABAJO = AREAS.filter((a) => !a.base);

const PAPELES: Partial<Record<AreaId, string[]>> = {
  explo: ["Operador", "Técnico", "Coordinador"],
  coordinacion: ["Operador", "Coordinador"],
  hs: ["Miembro del comité"],
  cc: ["Personal de viajes"],
  epis: ["Con EPIs"],
};

type Edicion = Omit<Trabajador, "id"> & { id?: string; areas: Partial<Record<AreaId, string>> };
const NUEVO: Edicion = {
  nombre: "", apellidos: "", alias: "", num_empleado: "", puesto: "", categoria: "", departamento: "",
  telefono: "", telefono_personal: "", contrato: null, email: "", sede_id: "MAD", produccion_id: "L6",
  activo: true, notas: "", areas: {},
};

const sinAcentos = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
const iniciales = (o: Trabajador) => ((o.nombre?.[0] ?? "") + (o.apellidos?.[0] ?? "")).toUpperCase();
const limpio = (s: string | null | undefined) => s?.trim() || null;

export function ListaPersonal({
  trabajadores, areas, puedeEditar,
}: { trabajadores: Trabajador[]; areas: TrabajadorArea[]; puedeEditar: boolean }) {
  const router = useRouter();
  const [filtro, setFiltro] = useState<AreaId | "todas" | "sin">("todas");
  const [verBajas, setVerBajas] = useState(false);
  const [q, setQ] = useState("");
  const [edit, setEdit] = useState<Edicion | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const areasDe = useMemo(() => {
    const m = new Map<string, Partial<Record<AreaId, string>>>();
    for (const a of areas) {
      if (a.hasta && a.hasta < new Date().toISOString().slice(0, 10)) continue;
      const r = m.get(a.trabajador_id) ?? {};
      r[a.area_id] = a.papel ?? "";
      m.set(a.trabajador_id, r);
    }
    return m;
  }, [areas]);

  const activos = trabajadores.filter((t) => t.activo);
  const nArea = (id: AreaId) => activos.filter((t) => areasDe.get(t.id)?.[id] !== undefined).length;
  const nSin = activos.filter((t) => Object.keys(areasDe.get(t.id) ?? {}).length === 0).length;

  const visibles = useMemo(() => {
    const txt = sinAcentos(q.trim());
    return trabajadores.filter((t) => {
      const ar = areasDe.get(t.id) ?? {};
      return (verBajas ? !t.activo : t.activo) &&
        (filtro === "todas" || (filtro === "sin" ? Object.keys(ar).length === 0 : ar[filtro] !== undefined)) &&
        (!txt || sinAcentos(`${t.nombre} ${t.apellidos ?? ""} ${t.alias ?? ""} ${t.puesto ?? ""} ${t.num_empleado ?? ""} ${t.telefono ?? ""} ${t.email ?? ""}`).includes(txt));
    });
  }, [trabajadores, areasDe, filtro, q, verBajas]);

  async function guardar() {
    if (!edit) return;
    if (!edit.nombre.trim()) return setError("El nombre es obligatorio.");
    setGuardando(true);
    setError(null);
    const supabase = createClient();
    const datos = {
      nombre: edit.nombre.trim(),
      apellidos: limpio(edit.apellidos), alias: limpio(edit.alias), num_empleado: limpio(edit.num_empleado),
      puesto: limpio(edit.puesto), categoria: limpio(edit.categoria), departamento: limpio(edit.departamento),
      telefono: limpio(edit.telefono), telefono_personal: limpio(edit.telefono_personal),
      contrato: edit.contrato || null, email: limpio(edit.email)?.toLowerCase() ?? null,
      sede_id: edit.sede_id, produccion_id: edit.produccion_id, activo: edit.activo, notas: limpio(edit.notas),
      fecha_baja: edit.activo ? null : new Date().toISOString().slice(0, 10),
    };
    const res = edit.id
      ? await supabase.from("operadores").update(datos).eq("id", edit.id).select("id").single()
      : await supabase.from("operadores").insert(datos).select("id").single();
    if (res.error) {
      setGuardando(false);
      return setError(`No se ha podido guardar: ${res.error.message}`);
    }
    const id = res.data.id as string;

    // Áreas: añadir/actualizar las marcadas y quitar las desmarcadas
    const antes = edit.id ? areasDe.get(edit.id) ?? {} : {};
    const marcadas = Object.entries(edit.areas) as [AreaId, string][];
    const quitar = (Object.keys(antes) as AreaId[]).filter((a) => edit.areas[a] === undefined);
    const ops = [];
    if (marcadas.length) {
      ops.push(supabase.from("trabajador_areas").upsert(
        marcadas.map(([area_id, papel]) => ({ trabajador_id: id, area_id, papel: papel || null, hasta: null })),
      ));
    }
    if (quitar.length) {
      ops.push(supabase.from("trabajador_areas").delete().eq("trabajador_id", id).in("area_id", quitar));
    }
    const errs = (await Promise.all(ops)).map((r) => r.error).filter(Boolean);
    setGuardando(false);
    if (errs.length) return setError(`Ficha guardada, pero no todas las áreas: ${errs[0]!.message}`);
    setEdit(null);
    router.refresh();
  }

  function exportarCSV() {
    const cab = ["Nombre", "Apellidos", "Nº empleado", "Puesto", "Categoría", "Departamento", "Producción", "Sede",
      "Teléfono empresa", "Teléfono personal", "Correo", "Contrato", "Áreas", "Estado"];
    const filas = visibles.map((t) => [
      t.nombre, t.apellidos, t.num_empleado, t.puesto, t.categoria, t.departamento, prodInfo(t.produccion_id)?.nombre,
      nombreSede(t.sede_id), t.telefono, t.telefono_personal, t.email, t.contrato,
      Object.keys(areasDe.get(t.id) ?? {}).map((a) => AREAS.find((x) => x.id === a)?.sigla).join(" · "),
      t.activo ? "Activo" : "Baja",
    ]);
    const csv = [cab, ...filas].map((f) => f.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(";")).join("\r\n");
    const url = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `trabajadores_${new Date().toISOString().slice(0, 10)}.csv` });
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-5">
      <Cabecera titulo="Base de trabajadores" sub={`${activos.length} trabajadores en activo · ficha común a todas las áreas`}>
        <button className="btn btn-ghost" onClick={exportarCSV}><Download size={18} /> Exportar</button>
        {puedeEditar && (
          <button className="btn btn-primary" onClick={() => { setError(null); setEdit({ ...NUEVO, areas: {} }); }}>
            <Plus size={18} /> Nuevo trabajador
          </button>
        )}
      </Cabecera>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar por área">
        <Filtro activo={filtro === "todas"} onClick={() => setFiltro("todas")} color="var(--accent)">
          Todas <span className="opacity-60">{activos.length}</span>
        </Filtro>
        {AREAS_TRABAJO.map((a) => (
          <Filtro key={a.id} activo={filtro === a.id} onClick={() => setFiltro(a.id)} color={a.color}>
            {a.sigla} <span className="opacity-60">{nArea(a.id)}</span>
          </Filtro>
        ))}
        <Filtro activo={filtro === "sin"} onClick={() => setFiltro("sin")} color="var(--muted)">
          Sin área <span className="opacity-60">{nSin}</span>
        </Filtro>
      </div>

      <div className="flex flex-wrap gap-3 items-center">
        <Buscador valor={q} onChange={setQ} placeholder="Buscar por nombre, puesto, nº, teléfono o correo" />
        <label className="flex items-center gap-2 text-sm text-muted cursor-pointer select-none">
          <input type="checkbox" className="size-4" checked={verBajas} onChange={(e) => setVerBajas(e.target.checked)} />
          Ver bajas
        </label>
      </div>

      {visibles.length === 0 ? (
        <Vacio>No hay trabajadores que coincidan.</Vacio>
      ) : (
        <ul className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {visibles.map((t) => {
            const p = prodInfo(t.produccion_id);
            const ar = areasDe.get(t.id) ?? {};
            const tel = t.telefono ?? t.telefono_personal;
            return (
              <li key={t.id} className="card p-3.5 flex items-start gap-3">
                <span className="grid place-items-center size-11 rounded-full shrink-0 text-white font-bold"
                  style={{ background: p?.color ?? "var(--muted)" }} aria-hidden>
                  {iniciales(t)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold leading-tight truncate">{t.nombre} {t.apellidos}</p>
                  <p className="text-sm text-muted truncate">
                    {[t.puesto, nombreSede(t.sede_id)].filter((x) => x && x !== "—").join(" · ") || "—"}
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-sm">
                    {p && <Insignia color={p.color}>{p.id}</Insignia>}
                    {(Object.keys(ar) as AreaId[]).map((id) => {
                      const a = AREAS.find((x) => x.id === id);
                      return a ? <Insignia key={id} color={a.color}>{a.sigla}</Insignia> : null;
                    })}
                    {tel && (
                      <a href={`tel:${tel.split("/")[0].replace(/\s/g, "")}`}
                        className="inline-flex items-center gap-1 text-accent font-medium hover:underline">
                        <Phone size={13} /> {tel}
                      </a>
                    )}
                  </div>
                </div>
                {puedeEditar && (
                  <button className="btn btn-ghost !min-h-9 !px-2.5 shrink-0" aria-label={`Editar ${t.nombre}`}
                    onClick={() => { setError(null); setEdit({ ...t, areas: { ...ar } }); }}>
                    <Pencil size={16} />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {edit && (
        <Modal
          titulo={edit.id ? "Editar trabajador" : "Nuevo trabajador"}
          onClose={() => setEdit(null)}
          pie={
            <>
              <button className="btn btn-ghost" onClick={() => setEdit(null)}>Cancelar</button>
              <button className="btn btn-primary" onClick={guardar} disabled={guardando}>
                {guardando ? "Guardando…" : "Guardar"}
              </button>
            </>
          }
        >
          <div className="grid grid-cols-2 gap-3">
            <Campo label="Nombre">
              <input className="input" value={edit.nombre} onChange={(e) => setEdit({ ...edit, nombre: e.target.value })} />
            </Campo>
            <Campo label="Apellidos">
              <input className="input" value={edit.apellidos ?? ""} onChange={(e) => setEdit({ ...edit, apellidos: e.target.value })} />
            </Campo>
            <Campo label="Alias">
              <input className="input" value={edit.alias ?? ""} onChange={(e) => setEdit({ ...edit, alias: e.target.value })} />
            </Campo>
            <Campo label="Nº de empleado">
              <input className="input" value={edit.num_empleado ?? ""} onChange={(e) => setEdit({ ...edit, num_empleado: e.target.value })} />
            </Campo>
            <Campo label="Puesto">
              <input className="input" list="puestos" value={edit.puesto ?? ""} onChange={(e) => setEdit({ ...edit, puesto: e.target.value })} />
            </Campo>
            <Campo label="Categoría">
              <input className="input" value={edit.categoria ?? ""} onChange={(e) => setEdit({ ...edit, categoria: e.target.value })} />
            </Campo>
            <Campo label="Departamento">
              <input className="input" list="departamentos" value={edit.departamento ?? ""} onChange={(e) => setEdit({ ...edit, departamento: e.target.value })} />
            </Campo>
            <Campo label="Contrato">
              <select className="input" value={edit.contrato ?? ""} onChange={(e) => setEdit({ ...edit, contrato: e.target.value || null })}>
                <option value="">Plantilla / otro</option>
                <option value="FDI">FDI</option>
              </select>
            </Campo>
            <Campo label="Producción">
              <select className="input" value={edit.produccion_id ?? ""} onChange={(e) => setEdit({ ...edit, produccion_id: e.target.value || null })}>
                <option value="">—</option>
                {PRODUCCIONES.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
              </select>
            </Campo>
            <Campo label="Sede">
              <select className="input" value={edit.sede_id ?? ""} onChange={(e) => setEdit({ ...edit, sede_id: e.target.value || null })}>
                <option value="">—</option>
                {SEDES.map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}
              </select>
            </Campo>
            <Campo label="Teléfono de empresa">
              <input className="input" inputMode="tel" value={edit.telefono ?? ""} onChange={(e) => setEdit({ ...edit, telefono: e.target.value })} />
            </Campo>
            <Campo label="Teléfono personal">
              <input className="input" inputMode="tel" value={edit.telefono_personal ?? ""} onChange={(e) => setEdit({ ...edit, telefono_personal: e.target.value })} />
            </Campo>
          </div>
          <Campo label="Correo">
            <input className="input" type="email" value={edit.email ?? ""} onChange={(e) => setEdit({ ...edit, email: e.target.value })} />
          </Campo>

          <fieldset className="card p-4 space-y-2.5">
            <legend className="px-1 text-sm font-semibold">Áreas en las que trabaja</legend>
            {AREAS_TRABAJO.map((a) => {
              const marcado = edit.areas[a.id] !== undefined;
              return (
                <div key={a.id} className="flex flex-wrap items-center gap-2">
                  <label className="flex items-center gap-2 min-w-40 cursor-pointer">
                    <input type="checkbox" className="size-4" checked={marcado}
                      onChange={(e) => {
                        const n = { ...edit.areas };
                        if (e.target.checked) n[a.id] = PAPELES[a.id]?.[0] ?? ""; else delete n[a.id];
                        setEdit({ ...edit, areas: n });
                      }} />
                    <Insignia color={a.color}>{a.sigla}</Insignia>
                    <span className="text-sm text-muted">{a.nombre}</span>
                  </label>
                  {marcado && (
                    <input className="input !min-h-9 !text-sm flex-1 min-w-36" placeholder="Papel en el área"
                      list={`papeles-${a.id}`} value={edit.areas[a.id] ?? ""}
                      onChange={(e) => setEdit({ ...edit, areas: { ...edit.areas, [a.id]: e.target.value } })} />
                  )}
                  <datalist id={`papeles-${a.id}`}>
                    {(PAPELES[a.id] ?? []).map((p) => <option key={p} value={p} />)}
                  </datalist>
                </div>
              );
            })}
          </fieldset>

          <Campo label="Notas">
            <textarea className="input !h-20 py-2" value={edit.notas ?? ""} onChange={(e) => setEdit({ ...edit, notas: e.target.value })} />
          </Campo>
          {edit.id && (
            <button type="button" className="btn btn-ghost w-full"
              style={{ color: edit.activo ? "var(--danger)" : "var(--ok)" }}
              onClick={() => setEdit({ ...edit, activo: !edit.activo })}>
              {edit.activo ? <><UserX size={17} /> Marcar como baja</> : <><UserCheck size={17} /> Reactivar</>}
            </button>
          )}
          {error && <Aviso tipo="error">{error}</Aviso>}

          <datalist id="puestos">
            {["Operador de cámara", "Técnico", "Coordinador", "Ayudante", "Administración"].map((p) => <option key={p} value={p} />)}
          </datalist>
          <datalist id="departamentos">
            {["EXPLO", "A3C", "L6C"].map((p) => <option key={p} value={p} />)}
          </datalist>
        </Modal>
      )}
    </div>
  );
}

function Filtro({ activo, onClick, color, children }: {
  activo: boolean; onClick: () => void; color: string; children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      aria-pressed={activo}
      className="inline-flex items-center gap-1.5 h-9 px-3 rounded-full text-sm font-semibold border transition"
      style={activo
        ? { background: color, borderColor: color, color: "white" }
        : { borderColor: "var(--border)", color, background: "var(--surface)" }}
    >
      {children}
    </button>
  );
}
