"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, DatabaseZap, CheckCircle2, AlertTriangle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Aviso } from "@/components/PantallaAcceso";

// App antigua de Control de Coberturas (Firebase personal). Esta configuración es pública:
// está en el config.js de la propia web publicada.
const FIREBASE = {
  apiKey: "AIzaSyBPzEe5Z8Ne1lQlPelS26pR4RUI0sG896c",
  authDomain: "control-viajes-efb8d.firebaseapp.com",
  projectId: "control-viajes-efb8d",
  storageBucket: "control-viajes-efb8d.firebasestorage.app",
  messagingSenderId: "678270714166",
  appId: "1:678270714166:web:6e75f71ddaed789260f397",
};
const SDK = "https://www.gstatic.com/firebasejs/10.13.2";
const COLECCIONES = ["usuarios", "personal", "programas", "secciones", "rotacion", "ofertasViaje", "viajes"];
const LOTE = 300;

type Linea = { texto: string; tipo: "info" | "ok" | "error" };
type Fila = { coleccion: string; id: string; datos: unknown };

// Convierte los valores de Firestore al formato que usa la app en EXPLO
// (las fechas de servidor pasan a {"__ts": ISO}).
function convertir(v: unknown): unknown {
  if (v === null || v === undefined) return v ?? null;
  if (Array.isArray(v)) return v.map(convertir);
  if (typeof v === "object") {
    const o = v as Record<string, unknown> & { toDate?: () => Date };
    if (typeof o.toDate === "function") return { __ts: o.toDate().toISOString() };
    if ("latitude" in o && "longitude" in o) return { lat: o.latitude, lng: o.longitude };
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(o)) out[k] = convertir(x);
    return out;
  }
  return v;
}

export function ImportadorCc() {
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
      const app = initializeApp(FIREBASE, "importacion-cc-" + Date.now());
      const auth = A.getAuth(app);
      await A.signInWithEmailAndPassword(auth, email.trim(), pass).catch((e: { message?: string }) => {
        throw new Error(`No se ha podido entrar en la app antigua: ${e.message ?? e}`);
      });
      setPass("");
      anotar("Sesión abierta en la app antigua.", "ok");
      const db = F.getFirestore(app);
      type DocFS = { id: string; data: () => Record<string, unknown> };
      const leer = async (ruta: string): Promise<DocFS[]> => (await F.getDocs(F.collection(db, ruta))).docs;

      const filas: Fila[] = [];
      for (const c of COLECCIONES) {
        const docs = await leer(c);
        docs.forEach((d) => filas.push({ coleccion: c, id: d.id, datos: convertir(d.data()) }));
        anotar(`${c}: ${docs.length} documentos.`);
        if (c === "viajes") {
          let n = 0;
          for (const v of docs) {
            const js = await leer(`viajes/${v.id}/jornadas`);
            js.forEach((j) => filas.push({ coleccion: `viajes/${v.id}/jornadas`, id: j.id, datos: convertir(j.data()) }));
            n += js.length;
          }
          anotar(`jornadas: ${n} documentos (de ${docs.length} viajes).`);
        }
      }

      const nuevo = createClient();
      for (let i = 0; i < filas.length; i += LOTE) {
        const { error } = await nuevo.from("cc_docs").upsert(
          filas.slice(i, i + LOTE).map((f) => ({ ...f, actualizado: new Date().toISOString() })),
          { onConflict: "coleccion,id" },
        );
        if (error) throw new Error(`cc_docs: ${error.message}`);
        anotar(`Copiados ${Math.min(i + LOTE, filas.length)} de ${filas.length}…`);
      }
      const { count } = await nuevo.from("cc_docs").select("id", { count: "exact", head: true });
      anotar(`En la app ahora: ${count ?? "?"} documentos de CC.`, "ok");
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
      <Link href="/cc" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-text">
        <ArrowLeft size={16} /> Volver a CC
      </Link>
      <div>
        <h1 className="font-[family-name:var(--font-display)] text-3xl sm:text-4xl font-semibold">Importar control de coberturas</h1>
        <p className="text-muted mt-1">
          Copia viajes, jornadas, personal, programas, secciones, rotación, ofrecimientos y usuarios desde la app
          antigua (Firebase). No borra nada allí y se puede repetir sin duplicar.
        </p>
      </div>
      <form className="card p-5 space-y-3" onSubmit={(e) => { e.preventDefault(); if (!enMarcha) importar(); }}>
        <p className="text-sm">Entra con la cuenta de administrador de la app antigua de control de coberturas:</p>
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
