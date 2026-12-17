/** Muestra a todo el ancho, bajo la cabecera de EXPLO, la página original de un área migrada. */
export function MarcoArea({ src, titulo, barra }: { src: string; titulo: string; barra?: React.ReactNode }) {
  return (
    <div className="-my-5 sm:-my-7" style={{ width: "100vw", marginLeft: "calc(50% - 50vw)" }}>
      {barra && (
        <div className="flex justify-end gap-4 px-3 sm:px-5 h-8 items-center bg-surface-2 border-b border-border">{barra}</div>
      )}
      <iframe
        src={src}
        title={titulo}
        className="block w-full border-0 bg-white"
        style={{ height: barra ? "calc(100dvh - 3.75rem - 2rem)" : "calc(100dvh - 3.75rem)" }}
      />
    </div>
  );
}
