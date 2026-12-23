import Link from "next/link";

type Section = "competition" | "analytics";

export function AppHeader({ active }: { active: Section }) {
  const tabs: { href: "/" | "/analytics"; label: string; section: Section }[] = [
    { href: "/", label: "Competition", section: "competition" },
    { href: "/analytics", label: "Analytics", section: "analytics" },
  ];

  return (
    <header className="mx-auto max-w-7xl px-5 pt-7 sm:px-8">
      <Link href="/" className="inline-flex items-center gap-3 text-lg font-bold tracking-tight text-white">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-lime-300 text-sm text-slate-950">LL</span>
        LIFT LEAGUE
      </Link>
      <nav aria-label="Main navigation" className="mt-7 flex gap-2 border-b border-white/10">
        {tabs.map((tab) => (
          <Link
            key={tab.section}
            href={tab.href}
            prefetch={false}
            aria-current={tab.section === active ? "page" : undefined}
            className={`border-b-2 px-4 pb-3 text-sm font-medium transition-colors ${
              tab.section === active
                ? "border-lime-300 text-white"
                : "border-transparent text-slate-400 hover:text-white"
            }`}
          >
            {tab.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
