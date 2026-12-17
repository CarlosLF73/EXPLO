/* =====================================================================
   CC · Capa compatible con Firebase (la parte que usa la app) sobre EXPLO
   ---------------------------------------------------------------------
   La app de Control de Coberturas se escribió para Firebase (Auth +
   Firestore, SDK "compat"). Esta capa imita esa API y guarda cada
   documento como una fila de la tabla cc_docs del Supabase de EXPLO:
     cc_docs(coleccion, id, datos jsonb)   ej. coleccion = 'viajes'
                                               coleccion = 'viajes/<id>/jornadas'
   - auth(): la sesión es la de EXPLO (EXPLO_SB, inyectado por nube.js).
   - firestore(): collection/doc/where/get/add/set/update/delete/batch,
     FieldValue.serverTimestamp/arrayUnion/arrayRemove/delete/increment.
   Las fechas de servidor se guardan como {"__ts": ISO} y se devuelven
   como objetos tipo Timestamp (seconds, toDate(), toMillis()).
   ===================================================================== */
(function () {
  const sb = window.EXPLO_SB;
  const TABLA = 'cc_docs';

  // ---------- Valores especiales ----------
  class FieldValueOp { constructor(tipo, valores) { this.tipo = tipo; this.valores = valores; } }
  const FieldValue = {
    serverTimestamp: () => new FieldValueOp('ts'),
    arrayUnion: (...v) => new FieldValueOp('union', v),
    arrayRemove: (...v) => new FieldValueOp('remove', v),
    delete: () => new FieldValueOp('delete'),
    increment: (n) => new FieldValueOp('inc', [n]),
  };

  class Timestamp {
    constructor(iso) { this._ms = Date.parse(iso); this.seconds = Math.floor(this._ms / 1000); this.nanoseconds = (this._ms % 1000) * 1e6; }
    toDate() { return new Date(this._ms); }
    toMillis() { return this._ms; }
    static now() { return new Timestamp(new Date().toISOString()); }
    static fromDate(d) { return new Timestamp(d.toISOString()); }
  }

  const esObjetoPlano = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
    && !(v instanceof FieldValueOp) && !(v instanceof Date) && !(v instanceof Timestamp);

  // De la app a la base de datos
  function aBD(v, previo) {
    if (v instanceof FieldValueOp) {
      if (v.tipo === 'ts') return { __ts: new Date().toISOString() };
      const lista = Array.isArray(previo) ? previo.slice() : [];
      if (v.tipo === 'union') { v.valores.forEach(x => { if (!lista.some(y => JSON.stringify(y) === JSON.stringify(x))) lista.push(aBD(x)); }); return lista; }
      if (v.tipo === 'remove') return lista.filter(y => !v.valores.some(x => JSON.stringify(aBD(x)) === JSON.stringify(y)));
      if (v.tipo === 'inc') return (Number(previo) || 0) + v.valores[0];
      return undefined;
    }
    if (v instanceof Timestamp) return { __ts: v.toDate().toISOString() };
    if (v instanceof Date) return { __ts: v.toISOString() };
    if (Array.isArray(v)) return v.map(x => aBD(x));
    if (esObjetoPlano(v)) {
      const o = {};
      for (const [k, x] of Object.entries(v)) {
        const r = aBD(x, previo && previo[k]);
        if (r !== undefined && !(x instanceof FieldValueOp && x.tipo === 'delete')) o[k] = r;
      }
      return o;
    }
    return v === undefined ? null : v;
  }

  // De la base de datos a la app
  function deBD(v) {
    if (Array.isArray(v)) return v.map(deBD);
    if (v && typeof v === 'object') {
      if (typeof v.__ts === 'string' && Object.keys(v).length === 1) return new Timestamp(v.__ts);
      const o = {};
      for (const [k, x] of Object.entries(v)) o[k] = deBD(x);
      return o;
    }
    return v;
  }

  // Mezcla profunda (set con {merge:true})
  function mezclar(base, cambios) {
    const out = esObjetoPlano(base) ? { ...base } : {};
    for (const [k, v] of Object.entries(cambios)) {
      if (v instanceof FieldValueOp && v.tipo === 'delete') { delete out[k]; continue; }
      out[k] = esObjetoPlano(v) && esObjetoPlano(out[k]) ? mezclar(out[k], v) : aBD(v, out[k]);
    }
    return out;
  }

  // update: claves con puntos ('plataforma.totalHoras') = ruta dentro del documento
  function aplicarUpdate(base, cambios) {
    const out = JSON.parse(JSON.stringify(base || {}));
    for (const [ruta, v] of Object.entries(cambios)) {
      const partes = ruta.split('.');
      let nodo = out;
      for (let i = 0; i < partes.length - 1; i++) {
        if (!esObjetoPlano(nodo[partes[i]])) nodo[partes[i]] = {};
        nodo = nodo[partes[i]];
      }
      const ultima = partes[partes.length - 1];
      if (v instanceof FieldValueOp && v.tipo === 'delete') delete nodo[ultima];
      else nodo[ultima] = aBD(v, nodo[ultima]);
    }
    return out;
  }

  function error(e) {
    const err = new Error(e && e.message ? e.message : String(e));
    if (/row-level|permission|policy|42501/i.test(err.message)) err.code = 'permission-denied';
    return err;
  }
  const nuevoId = () => (crypto.randomUUID ? crypto.randomUUID().replace(/-/g, '').slice(0, 20)
    : Date.now().toString(36) + Math.random().toString(36).slice(2, 12));

  // ---------- Documentos ----------
  class DocSnap {
    constructor(ref, datos) { this.ref = ref; this.id = ref.id; this.exists = datos !== undefined && datos !== null; this._d = datos; }
    data() { return this.exists ? deBD(this._d) : undefined; }
    get(campo) { const d = this.data(); return d ? d[campo] : undefined; }
  }

  async function leerFila(coleccion, id) {
    const r = await sb.from(TABLA).select('datos').eq('coleccion', coleccion).eq('id', id).maybeSingle();
    if (r.error) throw error(r.error);
    return r.data ? r.data.datos : null;
  }
  async function escribirFila(coleccion, id, datos) {
    const r = await sb.from(TABLA).upsert({ coleccion, id, datos, actualizado: new Date().toISOString() }, { onConflict: 'coleccion,id' });
    if (r.error) throw error(r.error);
  }

  class DocRef {
    constructor(coleccion, id) { this._col = coleccion; this.id = id; this.path = `${coleccion}/${id}`; }
    collection(sub) { return new CollectionRef(`${this._col}/${this.id}/${sub}`); }
    async get() { return new DocSnap(this, await leerFila(this._col, this.id)); }
    async set(datos, opciones) {
      const previo = opciones && opciones.merge ? await leerFila(this._col, this.id) : null;
      await escribirFila(this._col, this.id, opciones && opciones.merge ? mezclar(previo || {}, datos) : aBD(datos));
    }
    async update(cambios) {
      const previo = await leerFila(this._col, this.id);
      if (previo === null) { const e = new Error('No existe el documento ' + this.path); e.code = 'not-found'; throw e; }
      await escribirFila(this._col, this.id, aplicarUpdate(previo, cambios));
    }
    async delete() {
      const r = await sb.from(TABLA).delete().eq('coleccion', this._col).eq('id', this.id);
      if (r.error) throw error(r.error);
    }
  }

  // ---------- Colecciones y consultas ----------
  class Query {
    constructor(coleccion, filtros = [], orden = null, limite = null) { this._col = coleccion; this._f = filtros; this._o = orden; this._l = limite; }
    where(campo, op, valor) { return new Query(this._col, [...this._f, [campo, op, valor]], this._o, this._l); }
    orderBy(campo, dir = 'asc') { return new Query(this._col, this._f, [campo, dir], this._l); }
    limit(n) { return new Query(this._col, this._f, this._o, n); }
    async get() {
      const filas = [];
      for (let desde = 0; ; desde += 1000) {
        let q = sb.from(TABLA).select('id, datos').eq('coleccion', this._col);
        for (const [campo, op, valor] of this._f) {
          const v = aBD(valor);
          if (op === '==') q = q.contains('datos', { [campo]: v });
          else if (op === 'array-contains') q = q.contains('datos', { [campo]: [v] });
          // otros operadores: se filtran abajo, en el navegador
        }
        const r = await q.order('id').range(desde, desde + 999);
        if (r.error) throw error(r.error);
        filas.push(...r.data);
        if (r.data.length < 1000) break;
      }
      let docs = filas.map(f => new DocSnap(new DocRef(this._col, f.id), f.datos));
      for (const [campo, op, valor] of this._f) {
        if (op === '==' || op === 'array-contains') continue;
        docs = docs.filter(d => {
          const x = d.data()[campo];
          switch (op) {
            case '!=': return x !== valor;
            case '<': return x < valor;
            case '<=': return x <= valor;
            case '>': return x > valor;
            case '>=': return x >= valor;
            case 'in': return valor.includes(x);
            case 'not-in': return !valor.includes(x);
            case 'array-contains-any': return Array.isArray(x) && x.some(y => valor.includes(y));
            default: return true;
          }
        });
      }
      if (this._o) {
        const [campo, dir] = this._o;
        const s = dir === 'desc' ? -1 : 1;
        docs.sort((a, b) => { const x = a.data()[campo], y = b.data()[campo]; return (x > y ? 1 : x < y ? -1 : 0) * s; });
      }
      if (this._l) docs = docs.slice(0, this._l);
      return { docs, empty: docs.length === 0, size: docs.length, forEach: (fn) => docs.forEach(fn) };
    }
  }

  class CollectionRef extends Query {
    constructor(coleccion) { super(coleccion); this.id = coleccion.split('/').pop(); this.path = coleccion; }
    doc(id) { return new DocRef(this._col, id || nuevoId()); }
    async add(datos) { const ref = this.doc(); await ref.set(datos); return ref; }
  }

  class Batch {
    constructor() { this._ops = []; }
    set(ref, datos, opciones) { this._ops.push(() => ref.set(datos, opciones)); return this; }
    update(ref, cambios) { this._ops.push(() => ref.update(cambios)); return this; }
    delete(ref) { this._ops.push(() => ref.delete()); return this; }
    async commit() { for (const op of this._ops) await op(); }
  }

  const db = {
    collection: (c) => new CollectionRef(c),
    doc: (ruta) => { const p = ruta.split('/'); return new DocRef(p.slice(0, -1).join('/'), p[p.length - 1]); },
    batch: () => new Batch(),
  };

  // ---------- Acceso (sesión de EXPLO) ----------
  const auth = {
    currentUser: null,
    onAuthStateChanged(cb) {
      (async () => {
        const { data } = await sb.auth.getSession();
        const s = data.session;
        if (!s) { cb(null); return; }
        const { data: p } = await sb.from('perfiles').select('nombre, rol').eq('id', s.user.id).maybeSingle();
        auth.currentUser = {
          uid: s.user.id, email: s.user.email,
          displayName: (p && p.nombre) || null,
          esAdminExplo: !!(p && p.rol === 'admin'),
        };
        cb(auth.currentUser);
      })().catch(e => { console.error(e); cb(null); });
      return () => {};
    },
    signOut: async () => { window.top.location.href = '/'; },
  };

  window.EXPLO_FIREBASE = { auth: () => auth, firestore: () => db };
  // La app usa firebase.firestore.FieldValue y firebase.firestore.Timestamp
  window.firebase = { firestore: Object.assign(() => db, { FieldValue, Timestamp }) };
})();
