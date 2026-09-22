// Avatar de un apodo del foro: iniciales sobre un color, sin foto real (para no
// deshacer el anonimato que da el apodo — ver decisiones de diseño en docs/ESTADO.md).
const PALETTE = [
  "bg-red-500",
  "bg-orange-500",
  "bg-amber-500",
  "bg-lime-600",
  "bg-emerald-600",
  "bg-teal-600",
  "bg-cyan-600",
  "bg-sky-600",
  "bg-blue-600",
  "bg-indigo-600",
  "bg-violet-600",
  "bg-fuchsia-600",
  "bg-pink-600",
];

function hashColor(s: string): string {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return PALETTE[h % PALETTE.length];
}

export function NicknameAvatar({ nickname, size = 32, title }: { nickname: string; size?: number; title?: string }) {
  const initials = nickname.trim().slice(0, 2).toUpperCase() || "?";
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white ${hashColor(nickname)}`}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.4) }}
      title={title}
    >
      {initials}
    </span>
  );
}
