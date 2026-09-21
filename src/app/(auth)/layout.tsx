import Link from "next/link";
import { Building2 } from "lucide-react";
import { ThemeToggleButton } from "@/components/ThemeToggle";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="relative flex flex-1 flex-col items-center justify-center gap-6 px-4 py-10 pt-[max(2.5rem,env(safe-area-inset-top))]">
      <ThemeToggleButton className="absolute right-3 top-[max(0.75rem,env(safe-area-inset-top))]" />
      <Link href="/login" className="flex items-center gap-2.5 text-2xl font-bold tracking-tight">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white">
          <Building2 size={22} />
        </span>
        Urbas
      </Link>
      <div className="w-full max-w-sm">{children}</div>
    </main>
  );
}
