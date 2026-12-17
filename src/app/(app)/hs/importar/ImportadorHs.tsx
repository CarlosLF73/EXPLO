"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, DatabaseZap, CheckCircle2, AlertTriangle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Aviso } from "@/components/PantallaAcceso";

// App antigua de horas sindicales (Firebase personal). Esta configuración es pública:
// está en firebase-config.js del repositorio horas-sindicales.
const FIREBASE = {
  apiKey: "AIzaSyBpNRRjcFDG7UO5aK5KB-THYqwsGbAhdFQ",
  authDomain: "horas-sindicales-cf166.firebaseapp.com",
  projectId: "horas-sindicales-cf166",
  storageBucket: "horas-sindicales-cf166.firebasestorage.app",
  messagingSenderId: "135059790244",
  appId: "1:135059790244:web:f19c40e6f60c1cb3b44931",
};
const SDK = "https://www.gstatic.com/firebasejs/10.12.2";
const LOTE = 200;

type Linea = { texto: string; tipo: "info" | "ok" | "error" };
type Doc = Record<string, unknown> & { id: string };

const fechaISO = (v: unknown) => {
  if (!v) return null;
  if (typeof v === "object" && v && "toDate" in v) return (v as { toDate: () => Date }).toDate().toISOString();
  if (typeof v === "string") return v;
  return null;
};

export function ImportadorHs() {
  const [email, setEmail] = useState("charly.lopez@gmail.com");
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
      anotar("Cargando Firebase…");
      const { initializeApp, deleteApp } = await import(/* webpackIgnore: true */ `${SDK}/firebase-app.js`);
      const A = await import(/* webpackIgnore: true */ `${SDK}/firebase-auth.js`);
      const F = await import(/* webpackIgnore: true */ `${SDK}/firebase-firestore.js`);
      const app = initializeApp(FIREBASE, "importacion-hs-" + Date.now());
      const auth = A.getAuth(app);
      await A.signInWithEmailAndPassword(auth, email.trim(), pass).catch((e: { message?: string }) => {
        throw new Error(`No se ha podido entrar en la app antigua: ${e.message ?? e}`);
      });
      setPass("");
      anotar("Sesión abierta en la app antigua.", "ok");
      const db = F.getFirestore(app);
      const leer = async (col: string): Promise<Doc[]> =>
        (await F.getDocs(F.collection(db, col))).docs.map((d: { id: string; data: () => Record<string, unknown> }) => ({ id: d.id, ...d.data() }));

      const nuevo = createClient();

      // 1. Miembros del comité (mismos id: w01, w02…)
      const miembros = await leer("workers");
      anotar(`Miembros del comité: ${miembros.length} leídos.`);
      const { error: e1 } = await nuevo.from("hs_miembros").upsert(
        miembros.map((w) => ({
          id: w.id, nombre: String(w.name ?? w.id), cupo: Number(w.quota ?? 20),
          activo: w.active !== false, orden: typeof w.order === "number" ? w.order : null,
        })),
        { onConflict: "id" },
      );
      if (e1) throw new Error(`hs_miembros: ${e1.message}`);
      anotar(`Miembros del comité copiados: ${miembros.length}.`, "ok");

      // 2. Anotaciones (se identifican por su id de Firebase: repetir no duplica)
      const anot = await leer("entries");
      anotar(`Anotaciones: ${anot.length} leídas.`);
      const filas = anot.map((e) => ({
        firebase_id: e.id,
        miembro_id: String(e.workerId), miembro_nombre: (e.workerName as string) ?? null,
        fecha: e.date, mes: e.month, inicio: e.start, fin: e.end, horas: Number(e.hours),
        origen: e.sources ?? [], origen_ids: e.sourceIds ?? ((e.sources as { workerId: string }[] | undefined) ?? []).map((s) => s.workerId),
        nota: (e.note as string) || null, sobre_limite: !!e.overLimit,
        creado_por: null, creado_por_nombre: (e.createdByName as string) ?? null,
        editado_por: null, editado_por_nombre: (e.updatedByName as string) ?? null,
        created_at: fechaISO(e.createdAt) ?? new Date().toISOString(), updated_at: fechaISO(e.updatedAt),
      }));
      for (let i = 0; i < filas.length; i += LOTE) {
        const { error } = await nuevo.from("hs_anotaciones").upsert(filas.slice(i, i + LOTE), { onConflict: "firebase_id" });
        if (error) throw new Error(`hs_anotaciones: ${error.message}`);
      }
      anotar(`Anotaciones copiadas: ${filas.length}.`, "ok");

      const [{ count: nm }, { count: na }] = await Promise.all([
        nuevo.from("hs_miembros").select("id", { count: "exact", head: true }),
        nuevo.from("hs_anotaciones").select("id", { count: "exact", head: true }),
      ]);
      anotar(`En la app ahora: ${nm ?? "?"} miembros · ${na ?? "?"} anotaciones.`, "ok");
      await A.signOut(auth);
      await deleteApp(app);
      setTerminado(true);
    } catch (e) {
      anotar(e instanceof Error ? e.message : String(e), "error");
      setTerminado(false);
    } finally {
      setEnMarcha(false);
    }
  }

  return (
    <div className="max-w-2xl space-y-5">
      <Link href="/hs" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-text">
        <ArrowLeft size={16} /> Volver a HS
      </Link>
      <div>
        <h1 className="font-[family-name:var(--font-display)] text-3xl sm:text-4xl font-semibold">Importar horas sindicales</h1>
        <p className="text-muted mt-1">
          Copia los miembros del comité y todas las anotaciones desde la app antigua (Firebase). No borra nada allí y se
          puede repetir sin duplicar.
        </p>
      </div>
      <form className="card p-5 space-y-3" onSubmit={(e) => { e.preventDefault(); if (!enMarcha) importar(); }}>
        <p className="text-sm">Entra con la cuenta de administrador de la app antigua de horas sindicales:</p>
        <div className="grid sm:grid-cols-2 gap-3">
          <label className="block">
            <span className="label">Correo</span>
            <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </label>
          <label className="block">
            <span className="label">Contraseña de la app antigua</span>
            <input className="input" type="password" value={pass} onChange={(e) => setPass(e.target.value)} required autoComplete="off" />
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
