# EXPLO · LIQUIDMEDIA

Web app de gestión de recursos técnicos: equipos de cámara, operadores, flota de vehículos (con tarjetas SOLRED) e inventario, para las producciones **Antena 3** y **La Sexta** en Madrid, País Vasco, Galicia y Valencia.

## Áreas de trabajo

Al entrar, cada usuario ve una pantalla de inicio con un icono por área y solo las que tenga permitidas:

| Área | Ruta | Estado |
|---|---|---|
| EXPLO · cámaras, inventario, flota, operadores | `/explo` | En la app |
| COORDINACIÓN · cuadrante de turnos | `/coordinacion` | En la app (página original en `src/areas/coordinacion`, datos en `area_documentos`) |
| MACS · mantenimiento, alquileres, compras y servicios | `/macs` | En la app (página original de mfr-gastos en `src/areas/macs`, tablas `macs_*`) |
| CC · control de coberturas y viajes | `/cc` | En la app (código original en `src/areas/cc/fuente`, capa Firebase→EXPLO `firestore-explo.js`, tabla `cc_docs`) |
| HS · horas sindicales | `/hs` | En la app (página original en `src/areas/hs`, backend `backend-explo.js`, tablas `hs_*`) |
| EPIS · EPIs y PRL | `/epis` | En la app (página original en `src/areas/epis`, datos en `area_documentos`) |
| PERSONAL · base común de trabajadores | `/personal` | En la app |

- Las áreas se definen en `src/lib/areas.ts`.
- **Permisos**: el administrador asigna en *Usuarios → Permisos por área* qué áreas ve cada usuario (`ver` o `editar`). Tabla `usuario_areas`; función `tiene_area()` en la base de datos.
- **Base común de trabajadores**: tabla `operadores` (vista `trabajadores`) + `trabajador_areas` (en qué áreas está cada uno y con qué papel). Todas las áreas usan esta ficha única.

### Áreas que vienen de otras apps
Las páginas originales se guardan en `src/areas/<área>/index.html` y se sirven en `/<área>/app` (solo con permiso),
dentro de un marco bajo la cabecera de EXPLO. `scripts/empaquetar-areas.mjs` las convierte en módulos antes de compilar.
`src/areas/_compartido/nube.js` les da la misma sesión que la app y guarda su "archivo de datos" en el servidor.
CC se monta con `src/areas/cc/montar.mjs` (plantilla + estilos + scripts de `fuente/`).
Los administradores tienen en MACS, HS y CC un importador desde la app antigua (`/<área>/importar`).

## Tecnología

- **Next.js 15** (React) + Tailwind CSS · publicado en **Vercel**
- **Supabase** (PostgreSQL, usuarios, archivos) · proyecto `EXPLO` (eu-west-1)
- Esquema de base de datos en `supabase/migrations/`

## Estructura

```
src/app/login, recuperar      Acceso y recuperación de contraseña
src/app/auth/*                Destino de los enlaces de los correos
src/app/(app)/page.tsx        Pantalla de inicio con las áreas
src/app/(app)/explo/*         Área EXPLO (panel, cámaras, inventario, flota, operadores)
src/app/(app)/personal        Base común de trabajadores
src/app/(app)/<área>          Coordinación, MACS, CC, HS, EPIS
src/app/(app)/admin/usuarios  Gestión de usuarios (solo administrador)
src/app/(app)/cuenta/password Cambio de contraseña
src/lib/supabase/*            Conexión con Supabase
supabase/migrations/*.sql     Definición de la base de datos
```

## Variables de entorno (Vercel → Settings → Environment Variables)

| Variable | Dónde se obtiene |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `https://ajfxobjgbmsjllbkhflo.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase → Project Settings → API Keys → `anon` `public` |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Project Settings → API Keys → `service_role` (**secreta**) |
| `NEXT_PUBLIC_SITE_URL` | La dirección de la app en Vercel, p. ej. `https://explo.vercel.app` |

La clave `service_role` solo va en Vercel. Nunca en el código ni en GitHub.

## Usuarios y contraseñas

- El administrador invita por correo desde **Usuarios**. El invitado recibe un enlace y crea su contraseña.
- Las contraseñas se guardan cifradas: nadie puede leerlas. El administrador puede enviar un enlace de cambio, fijar una contraseña temporal o desactivar el acceso.
- `clopezf@mediapro.tv` es administrador automáticamente.

## Desarrollo local (opcional)

```bash
npm install
cp .env.example .env.local   # y rellenar las claves
npm run dev
```
