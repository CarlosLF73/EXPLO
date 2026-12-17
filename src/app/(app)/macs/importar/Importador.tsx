"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, DatabaseZap, CheckCircle2, AlertTriangle } from "lucide-react";
import { createClient as clienteNuevo } from "@/lib/supabase/client";
import { createClient as crearCliente, type SupabaseClient } from "@supabase/supabase-js";
import { Aviso } from "@/components/PantallaAcceso";

// MACS antiguo (Supabase personal). La clave "anon" es pública: está en la propia web de mfr-gastos.
const ANTIGUO_URL = "https://rtivrsmvjardvkbghlin.supabase.co";
const ANTIGUO_ANON =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJ0aXZyc212amFyZHZrYmdobGluIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzk4ODg4MTQsImV4cCI6MjA5NTQ2NDgxNH0.An3ugYj-jJn2ek4vgRQ2Jnkvx9LKUjMy-WEJiUu_9V8";

const TABLAS = ["config", "pedidos", "gastos", "documentos", "pedido_docs"] as const;
const LOTE = 200;

type Linea = { texto: string; tipo: "info" | "ok" | "error" };

async function leerTodo(sb: SupabaseClient, tabla: string) {
  const filas: Record<string, unknown>[] = [];
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await sb.from(tabla).select("*").order("id").range(desde, desde + 999);
    if (error) throw new Error(`${tabla}: ${error.message}`);
    filas.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  return filas;
}

export function Importador() {
  const [email, setEmail] = useState("clopezf@mediapro.tv");
  const [pass, setPass] = useState("");
  const [enMarcha, setEnMarcha] = useState(false);
  const [log, setLog] = useState<Linea[]>([]);
  const [terminado, setTerminado] = useState<null | boolean>(null);

  const anotar = (texto: string, tipo: Linea["tipo"] = "info") => setLog((l) => [...l, { texto, tipo }]);

  async function importar() {
    setEnMarcha(true);
    setLog([]);
    setTerminado(null);
    try {
      const antiguo = crearCliente(ANTIGUO_URL, ANTIGUO_ANON, {
        auth: { persistSession: false, autoRefreshToken: false, storageKey: "macs-antiguo" },
      });
      const nuevo = clienteNuevo();

      anotar("Entrando en el MACS antiguo…");
      const { error: eLogin } = await antiguo.auth.signInWithPassword({ email: email.trim(), password: pass });
      if (eLogin) throw new Error(`No se ha podido entrar en el MACS antiguo: ${eLogin.message}`);
      setPass("");
      anotar("Sesión abierta en el MACS antiguo.", "ok");

      // 1. Datos
      const rutas: string[] = [];
      for (const t of TABLAS) {
        const filas = await leerTodo(antiguo, t);
        anotar(`${t}: ${filas.length} registros leídos.`);
        for (let i = 0; i < filas.length; i += LOTE) {
          const lote = filas.slice(i, i + LOTE);
          const { error } = await nuevo.from(`macs_${t}`).upsert(lote, { onConflict: "id" });
          if (error) throw new Error(`macs_${t}: ${error.message}`);
        }
        if (t === "documentos" || t === "pedido_docs") {
          for (const f of filas) if (typeof f.storage_path === "string" && f.storage_path) rutas.push(f.storage_path);
        }
        anotar(`macs_${t}: ${filas.length} registros copiados.`, "ok");
      }

      // 2. Archivos adjuntos
      const unicas = [...new Set(rutas)];
      anotar(`Copiando ${unicas.length} archivos adjuntos…`);
      let ok = 0;
      const fallos: string[] = [];
      for (const ruta of unicas) {
        const { data: blob, error: eBajar } = await antiguo.storage.from("documentos").download(ruta);
        if (eBajar || !blob) { fallos.push(`${ruta} (no se ha podido descargar)`); continue; }
        const { error: eSubir } = await nuevo.storage.from("macs").upload(ruta, blob, {
          upsert: true, contentType: blob.type || undefined,
        });
        if (eSubir) fallos.push(`${ruta} (${eSubir.message})`); else ok++;
      }
      anotar(`Archivos copiados: ${ok} de ${unicas.length}.`, fallos.length ? "error" : "ok");
      fallos.slice(0, 20).forEach((f) => anotar(`Sin copiar: ${f}`, "error"));

      // 3. Comprobación
      const resumen: string[] = [];
      for (const t of TABLAS) {
        const { count } = await nuevo.from(`macs_${t}`).select("id", { count: "exact", head: true });
        resumen.push(`${t} ${count ?? "?"}`);
      }
      anotar(`En la app ahora: ${resumen.join(" · ")}`, "ok");
      await antiguo.auth.signOut();
      setTerminado(fallos.length === 0);
    } catch (e) {
      anotar(e instanceof Error ? e.message : "Error inesperado", "error");
      setTerminado(false);
    } finally {
      setEnMarcha(false);
    }
  }

  return (
    <div className="max-w-2xl space-y-5">
      <Link href="/macs" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-text">
        <ArrowLeft size={16} /> Volver a MACS
      </Link>
      <div>
        <h1 className="font-[family-name:var(--font-display)] text-3xl sm:text-4xl font-semibold">Importar MACS antiguo</h1>
        <p className="text-muted mt-1">
          Copia gastos, pedidos, configuración y archivos adjuntos desde el MACS antiguo (mfr-gastos) a esta app.
          No borra nada en el antiguo y se puede repetir: lo que ya esté copiado se actualiza, no se duplica.
        </p>
      </div>

      <form
        className="card p-5 space-y-3"
        onSubmit={(e) => { e.preventDefault(); if (!enMarcha) importar(); }}
      >
        <p className="text-sm">Entra con el usuario y la contraseña que usas en el MACS antiguo:</p>
        <div className="grid sm:grid-cols-2 gap-3">
          <label className="block">
            <span className="label">Correo</span>
            <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </label>
          <label className="block">
            <span className="label">Contraseña del MACS antiguo</span>
            <input className="input" type="password" value={pass} onChange={(e) => setPass(e.target.value)} required
              autoComplete="off" />
          </label>
        </div>
        <button className="btn btn-primary" disabled={enMarcha}>
          <DatabaseZap size={18} /> {enMarcha ? "Importando…" : "Importar"}
        </button>
      </form>

      {terminado !== null && (
        <Aviso tipo={terminado ? "ok" : "error"}>
          {terminado ? "Importación terminada sin errores." : "La importación no ha terminado bien: revisa el detalle."}
        </Aviso>
      )}

      {log.length > 0 && (
        <ol className="card p-4 space-y-1.5 text-sm font-mono">
          {log.map((l, i) => (
            <li key={i} className="flex gap-2" style={{ color: l.tipo === "error" ? "var(--danger)" : l.tipo === "ok" ? "var(--ok)" : undefined }}>
              {l.tipo === "ok" ? <CheckCircle2 size={15} className="mt-0.5 shrink-0" /> : l.tipo === "error" ? <AlertTriangle size={15} className="mt-0.5 shrink-0" /> : <span className="w-[15px] shrink-0" />}
              {l.texto}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
