/* =====================================================================
   EXPLO · Capa común para las áreas que vienen de apps con "archivo de datos"
   (Coordinación, EPIS…). Se inyecta en la página antes de su propio código.

   - EXPLO_SB: cliente de Supabase con la MISMA sesión que la app EXPLO
     (lee y escribe la cookie de @supabase/ssr: no hay que volver a entrar).
   - EXPLO_NUBE: imita la API de archivos del navegador (File System Access)
     para que esas apps guarden su "archivo de datos" en la tabla
     area_documentos del Supabase de empresa, y sus copias diarias en
     area_copias, sin cambiar su lógica de guardado y fusión.
   ===================================================================== */
(function () {
  var URL_SB = "__SUPABASE_URL__";
  var ANON = "__SUPABASE_ANON__";
  var AREA = "__AREA__";

  var COOKIES = (function () {
    var MAX = 3180;
    function todas() {
      var o = {};
      document.cookie.split(/;\s*/).forEach(function (c) {
        if (!c) return;
        var i = c.indexOf("=");
        o[decodeURIComponent(c.slice(0, i))] = decodeURIComponent(c.slice(i + 1));
      });
      return o;
    }
    function dec(v) { v = v.replace(/-/g, "+").replace(/_/g, "/"); while (v.length % 4) v += "="; return decodeURIComponent(escape(atob(v))); }
    function enc(v) { return btoa(unescape(encodeURIComponent(v))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
    function poner(n, v, edad) {
      document.cookie = encodeURIComponent(n) + "=" + encodeURIComponent(v) + "; path=/; SameSite=Lax; max-age=" + edad +
        (location.protocol === "https:" ? "; Secure" : "");
    }
    function quitar(k) { var c = todas(); Object.keys(c).forEach(function (n) { if (n === k || n.indexOf(k + ".") === 0) poner(n, "", 0); }); }
    return {
      getItem: function (k) {
        var c = todas(), v = c[k];
        if (v === undefined) { var p = []; for (var i = 0; c[k + "." + i] !== undefined; i++) p.push(c[k + "." + i]); if (!p.length) return null; v = p.join(""); }
        return v.indexOf("base64-") === 0 ? dec(v.slice(7)) : v;
      },
      setItem: function (k, val) {
        quitar(k);
        var v = "base64-" + enc(val), anio = 400 * 24 * 3600;
        if (v.length <= MAX) { poner(k, v, anio); return; }
        for (var i = 0; i * MAX < v.length; i++) poner(k + "." + i, v.slice(i * MAX, (i + 1) * MAX), anio);
      },
      removeItem: function (k) { quitar(k); },
    };
  })();

  var sb = window.supabase.createClient(URL_SB, ANON, {
    auth: {
      storage: COOKIES,
      storageKey: "sb-" + new URL(URL_SB).hostname.split(".")[0] + "-auth-token",
      persistSession: true, autoRefreshToken: true, detectSessionInUrl: false,
    },
  });
  window.EXPLO_SB = sb;

  function falla(error, que) {
    var e = new Error(que + ": " + (error.message || error));
    if (/permission|policy|row-level/i.test(error.message || "")) e.message = que + ": no tienes permiso de edición en esta área";
    return e;
  }

  // "Archivo" principal de datos del área (un JSON en area_documentos)
  function archivo(clave, nombre) {
    return {
      kind: "file", name: nombre || clave, __nube: true,
      queryPermission: async function () { return "granted"; },
      requestPermission: async function () { return "granted"; },
      // Solo la fecha del último guardado; el contenido se descarga al leerlo (text)
      getFile: async function () {
        var r = await sb.from("area_documentos").select("guardado_en").eq("area_id", AREA).eq("clave", clave).maybeSingle();
        if (r.error) throw falla(r.error, "No se pudieron leer los datos");
        var marca = r.data ? Date.parse(r.data.guardado_en) : 0;
        return {
          name: nombre || clave,
          lastModified: marca,
          text: async function () {
            if (!marca) return "";
            var d = await sb.from("area_documentos").select("datos").eq("area_id", AREA).eq("clave", clave).maybeSingle();
            if (d.error) throw falla(d.error, "No se pudieron leer los datos");
            return d.data && d.data.datos != null ? JSON.stringify(d.data.datos) : "";
          },
        };
      },
      createWritable: async function () {
        var trozos = [];
        return {
          write: async function (x) { trozos.push(typeof x === "string" ? x : await new Response(x).text()); },
          close: async function () {
            var datos = JSON.parse(trozos.join("") || "null");
            var r = await sb.from("area_documentos").upsert(
              { area_id: AREA, clave: clave, datos: datos, guardado_en: new Date().toISOString() },
              { onConflict: "area_id,clave" });
            if (r.error) throw falla(r.error, "No se pudieron guardar los datos");
          },
        };
      },
    };
  }

  // Carpeta de copias (respaldo diario) en area_copias
  function copias() {
    function handle(nombre) {
      return {
        kind: "file", name: nombre,
        getFile: async function () {
          var r = await sb.from("area_copias").select("contenido, creado_en").eq("area_id", AREA).eq("nombre", nombre).maybeSingle();
          if (r.error || !r.data) throw Object.assign(new Error("No existe " + nombre), { name: "NotFoundError" });
          return { name: nombre, lastModified: Date.parse(r.data.creado_en), text: async function () { return JSON.stringify(r.data.contenido); } };
        },
        createWritable: async function () {
          var trozos = [];
          return {
            write: async function (x) { trozos.push(typeof x === "string" ? x : await new Response(x).text()); },
            close: async function () {
              var r = await sb.from("area_copias").upsert(
                { area_id: AREA, nombre: nombre, contenido: JSON.parse(trozos.join("") || "null") },
                { onConflict: "area_id,nombre" });
              if (r.error) throw falla(r.error, "No se pudo guardar la copia");
            },
          };
        },
      };
    }
    return {
      kind: "directory", name: "copias",
      getFileHandle: async function (nombre, op) {
        if (!(op && op.create)) {
          var r = await sb.from("area_copias").select("nombre").eq("area_id", AREA).eq("nombre", nombre).maybeSingle();
          if (r.error || !r.data) throw Object.assign(new Error("No existe " + nombre), { name: "NotFoundError" });
        }
        return handle(nombre);
      },
      entries: async function* () {
        var r = await sb.from("area_copias").select("nombre").eq("area_id", AREA).order("nombre");
        for (var i = 0; i < (r.data || []).length; i++) yield [r.data[i].nombre, handle(r.data[i].nombre)];
      },
      removeEntry: async function (nombre) { await sb.from("area_copias").delete().eq("area_id", AREA).eq("nombre", nombre); },
    };
  }

  window.EXPLO_NUBE = {
    area: AREA,
    archivo: archivo,
    carpeta: function () {
      return {
        kind: "directory", name: "EXPLO · servidor", __nube: true,
        queryPermission: async function () { return "granted"; },
        requestPermission: async function () { return "granted"; },
        getFileHandle: async function (nombre) { return archivo(nombre, nombre); },
        getDirectoryHandle: async function (nombre) {
          if (nombre !== "copias") throw new Error("Carpeta no disponible: " + nombre);
          return copias();
        },
      };
    },
    // Si la sesión se pierde, se vuelve a entrar desde la app
    comprobarSesion: async function () {
      var r = await sb.auth.getSession();
      if (!r.data.session) window.top.location.href = "/login";
      return r.data.session;
    },
  };
})();
