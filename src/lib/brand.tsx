/** Icono de la marca (una "U" sobre índigo) reutilizado por favicon, iconos PWA y Apple. */
export function BrandIcon({ size, maskable = false }: { size: number; maskable?: boolean }) {
  // En los iconos "maskable" el contenido va dentro de la zona segura (80 %).
  const glyph = Math.round(size * (maskable ? 0.5 : 0.62));
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "linear-gradient(135deg, #6366f1, #4338ca)",
        color: "white",
        fontSize: glyph,
        fontWeight: 800,
        borderRadius: maskable ? 0 : Math.round(size * 0.22),
      }}
    >
      U
    </div>
  );
}
