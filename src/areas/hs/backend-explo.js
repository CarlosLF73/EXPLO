/* eslint-disable */
// =====================================================================
//  HS · Backend sobre el Supabase de EXPLO (sustituye a backend-firebase.js)
//  Misma interfaz que el backend de Firebase: la app (app.js) no cambia.
//  - Acceso: la sesión es la de la app EXPLO (EXPLO_SB, inyectado por nube.js).
//  - Perfil: nombre y rol salen de EXPLO; administrador de HS = administrador de EXPLO.
//  - Usuarios y permisos se gestionan en EXPLO → Usuarios.
// =====================================================================
function createExploBackend() {
  const sb = window.EXPLO_SB;
  let usuario = null, perfil = null;
  const refrescos = new Set();   // suscripciones abiertas: se refrescan tras cada cambio propio
  const refrescarTodo = () => refrescos.forEach(f => f());

  const aMiembro = r => ({ id: r.id, name: r.nombre, quota: Number(r.cupo), active: r.activo, order: r.orden });
  const aAnotacion = r => ({
    id: r.id, workerId: r.miembro_id, workerName: r.miembro_nombre, date: r.fecha, month: r.mes,
    start: r.inicio, end: r.fin, hours: Number(r.horas), sources: r.origen || [], sourceIds: r.origen_ids || [],
    note: r.nota || "", overLimit: r.sobre_limite, createdBy: r.creado_por, createdByName: r.creado_por_nombre,
    updatedBy: r.editado_por, updatedByName: r.editado_por_nombre, createdAt: r.created_at, updatedAt: r.updated_at
  });
  const deAnotacion = d => {
    const o = {};
    if ("workerId" in d) o.miembro_id = d.workerId;
    if ("workerName" in d) o.miembro_nombre = d.workerName;
    if ("date" in d) o.fecha = d.date;
    if ("month" in d) o.mes = d.month;
    if ("start" in d) o.inicio = d.start;
    if ("end" in d) o.fin = d.end;
    if ("hours" in d) o.horas = d.hours;
    if ("sources" in d) o.origen = d.sources;
    if ("sourceIds" in d) o.origen_ids = d.sourceIds;
    if ("note" in d) o.nota = d.note || null;
    if ("overLimit" in d) o.sobre_limite = !!d.overLimit;
    if ("createdBy" in d) o.creado_por = d.createdBy;
    if ("createdByName" in d) o.creado_por_nombre = d.createdByName;
    if ("updatedBy" in d) o.editado_por = d.updatedBy;
    if ("updatedByName" in d) o.editado_por_nombre = d.updatedByName;
    return o;
  };
  const fallo = e => {
    const err = new Error(e.message || String(e));
    if (/row-level|permission|policy/i.test(e.message || "")) err.code = "permission-denied";
    return err;
  };
  const comprobar = r => { if (r.error) throw fallo(r.error); return r.data; };
  const tras = async promesa => { const d = comprobar(await promesa); setTimeout(refrescarTodo, 0); return d; };

  // Suscripción "en directo": carga inicial + avisos de cambios (Supabase Realtime) + repaso cada 30 s
  function enDirecto(tabla, cargar, cb, err) {
    let vivo = true;
    const refrescar = () => cargar().then(d => { if (vivo) cb(d); }).catch(e => err && err(fallo(e)));
    refrescar();
    refrescos.add(refrescar);
    const canal = sb.channel(`hs-${tabla}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: tabla }, refrescar)
      .subscribe();
    const t = setInterval(() => { if (!document.hidden) refrescar(); }, 30000);
    return () => { vivo = false; refrescos.delete(refrescar); clearInterval(t); sb.removeChannel(canal); };
  }

  const leerMes = async mes => comprobar(await sb.from("hs_anotaciones").select("*").eq("mes", mes)).map(aAnotacion);

  return {
    mode: "explo",

    // ---------- Acceso (lo gestiona EXPLO) ----------
    onAuth(cb) {
      sb.auth.getSession().then(async ({ data }) => {
        const s = data.session;
        if (!s) { window.top.location.href = "/login"; return; }
        usuario = { uid: s.user.id, email: s.user.email };
        const { data: p } = await sb.from("perfiles").select("nombre, rol, activo").eq("id", s.user.id).maybeSingle();
        perfil = {
          id: s.user.id, email: s.user.email,
          name: (p && p.nombre) || s.user.email.split("@")[0],
          role: p && p.rol === "admin" ? "admin" : "user",
          active: !p || p.activo !== false
        };
        cb(usuario);
      });
      return () => {};
    },
    login: async () => { window.top.location.href = "/login"; },
    register: async () => { throw new Error("Las cuentas se crean en EXPLO → Usuarios."); },
    logout: async () => { window.top.location.href = "/"; },
    resetPassword: async () => { throw new Error("Las contraseñas se gestionan en EXPLO → Usuarios."); },
    async changePassword(actual, nueva) {
      const r1 = await sb.auth.signInWithPassword({ email: usuario.email, password: actual });
      if (r1.error) { const e = new Error("La contraseña actual no es correcta."); e.code = "auth/wrong-password"; throw e; }
      const r2 = await sb.auth.updateUser({ password: nueva });
      if (r2.error) throw fallo(r2.error);
    },

    // ---------- Perfil ----------
    ensureProfile: async () => {},
    onMyProfile(uid, cb) { setTimeout(() => cb(perfil), 0); return () => {}; },
    onUsers(cb, err) {
      // Usuarios de EXPLO con acceso a HS (solo para consulta: se gestionan en EXPLO → Usuarios)
      return enDirecto("usuario_areas", async () => {
        const ua = comprobar(await sb.from("usuario_areas").select("usuario_id, nivel").eq("area_id", "hs"));
        const ids = ua.map(x => x.usuario_id);
        const ps = ids.length ? comprobar(await sb.from("perfiles").select("id, email, nombre, rol, activo").in("id", ids)) : [];
        return ps.map(p => ({ id: p.id, email: p.email, name: p.nombre || p.email, role: p.rol === "admin" ? "admin" : "user", active: p.activo }));
      }, cb, err);
    },
    async updateUser() { throw new Error("Los usuarios y sus permisos se gestionan en EXPLO → Usuarios."); },

    // ---------- Miembros del comité ----------
    onWorkers(cb, err) {
      return enDirecto("hs_miembros", async () => comprobar(await sb.from("hs_miembros").select("*")).map(aMiembro), cb, err);
    },
    async seedWorkers(names, quota) {
      const existentes = comprobar(await sb.from("hs_miembros").select("id").limit(1));
      if (existentes.length) return;
      await tras(sb.from("hs_miembros").insert(names.map((name, i) => ({
        id: "w" + String(i + 1).padStart(2, "0"), nombre: name, cupo: quota, activo: true, orden: i + 1
      }))));
    },
    async saveWorker(id, d) {
      const fila = { id };
      if ("name" in d) fila.nombre = d.name;
      if ("quota" in d) fila.cupo = d.quota;
      if ("active" in d) fila.activo = d.active;
      if ("order" in d) fila.orden = d.order;
      await tras(sb.from("hs_miembros").upsert(fila, { onConflict: "id" }));
    },

    // ---------- Anotaciones ----------
    onEntriesMonth(mes, cb, err) { return enDirecto("hs_anotaciones", () => leerMes(mes), cb, err); },
    getEntriesMonth: leerMes,
    async getEntriesRange(desde, hasta) {
      return comprobar(await sb.from("hs_anotaciones").select("*").gte("mes", desde).lte("mes", hasta)).map(aAnotacion);
    },
    async addEntry(d) { await tras(sb.from("hs_anotaciones").insert(deAnotacion(d))); },
    async updateEntry(id, d) {
      await tras(sb.from("hs_anotaciones").update({ ...deAnotacion(d), updated_at: new Date().toISOString() }).eq("id", id));
    },
    async deleteEntry(id) { await tras(sb.from("hs_anotaciones").delete().eq("id", id)); }
  };
}
