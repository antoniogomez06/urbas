import { sportInfo } from "@/lib/sports";

export function courtImageUrl(path: string | null | undefined) {
  if (!path) return null;
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/court-images/${path}`;
}

/** Foto de la pista o, si no hay, un fondo degradado con el icono del deporte. */
export function CourtCover({
  sport,
  imagePath,
  name,
  className = "h-36",
}: {
  sport: string;
  imagePath?: string | null;
  name: string;
  className?: string;
}) {
  const info = sportInfo(sport);
  const url = courtImageUrl(imagePath);
  return (
    <div className={`relative w-full overflow-hidden rounded-xl bg-gradient-to-br ${info.gradient} ${className}`}>
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={name} loading="lazy" className="h-full w-full object-cover" />
      ) : (
        <span className="absolute inset-0 flex items-center justify-center text-6xl drop-shadow" aria-hidden="true">
          {info.emoji}
        </span>
      )}
      <span className="absolute bottom-2 left-2 rounded-full bg-black/55 px-2.5 py-0.5 text-xs font-medium text-white backdrop-blur">
        {info.emoji} {info.label}
      </span>
    </div>
  );
}
