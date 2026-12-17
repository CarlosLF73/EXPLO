import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { puedeEditar, puedeEntrar, type AreaId, type Nivel, type Permisos } from "@/lib/areas";

/** Cliente de Supabase para el servidor (páginas, acciones), con la sesión del usuario. */
export async function createClient() {
  const cookieStore = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // Llamado desde un Server Component: el middleware refresca la sesión.
          }
        },
      },
    },
  );
}

export type Perfil = {
  id: string;
  email: string;
  nombre: string | null;
  rol: "admin" | "usuario";
  activo: boolean;
};

/** Devuelve el usuario conectado, su perfil y sus permisos por área (o null si no hay sesión). */
export const getSesion = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const [{ data: perfil }, permisosRes] = await Promise.all([
    supabase.from("perfiles").select("id, email, nombre, rol, activo").eq("id", user.id).single<Perfil>(),
    supabase.from("usuario_areas").select("area_id, nivel").eq("usuario_id", user.id)
      .returns<{ area_id: AreaId; nivel: Nivel }[]>(),
  ]);
  const permisos: Permisos = {};
  if (permisosRes.error) {
    // Base de datos aún sin la migración 0006: se mantiene el acceso de siempre a EXPLO
    permisos.explo = "editar";
  } else {
    for (const p of permisosRes.data ?? []) permisos[p.area_id] = p.nivel;
  }
  const esAdmin = perfil?.rol === "admin" && perfil.activo;
  return { user, perfil, permisos, esAdmin };
});

/** Para las páginas de un área: corta el paso si el usuario no tiene permiso. */
export async function exigirArea(id: AreaId) {
  const sesion = await getSesion();
  if (!sesion) redirect("/login");
  if (!puedeEntrar(sesion.permisos, sesion.esAdmin, id)) redirect("/?sin_permiso=" + id);
  return { ...sesion, puedeEditar: puedeEditar(sesion.permisos, sesion.esAdmin, id) };
}
