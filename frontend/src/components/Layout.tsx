import { useState } from "react"
import { Link, NavLink, Outlet, useMatch } from "react-router-dom"

const mainNav = [
  { to: "/", label: "Profiles", end: true },
  { to: "/models", label: "Models", end: false },
] as const

const ProfileRail = ({ profileId, onNavigate }: { profileId: string; onNavigate?: () => void }) => {
  const links = [
    { to: `/profiles/${profileId}/general`, label: "General" },
    { to: `/profiles/${profileId}/endpoints`, label: "Endpoints" },
    { to: `/profiles/${profileId}/models`, label: "Models & publish" },
    { to: `/profiles/${profileId}/test`, label: "Test API" },
    { to: `/profiles/${profileId}/eval`, label: "Evaluate" },
  ] as const
  return (
    <div className="mt-6 border-t border-line/80 pt-5">
      <p className="px-3 font-mono text-[10px] uppercase tracking-[0.18em] text-ink-muted/90">Profile</p>
      <p className="mt-1 truncate px-3 font-mono text-xs text-aegean/90" title={profileId}>
        {profileId.slice(0, 8)}…
      </p>
      <ul className="mt-3 space-y-0.5" role="list">
        {links.map((item) => (
          <li key={item.to}>
            <NavLink
              to={item.to}
              onClick={() => onNavigate?.()}
              className={({ isActive }) =>
                `pg-nav-link ${isActive ? "text-ink !bg-surface-2 !shadow-[inset_3px_0_0_0] !shadow-brand" : ""}`
              }
            >
              {item.label}
            </NavLink>
          </li>
        ))}
      </ul>
    </div>
  )
}

export const Layout = () => {
  const [mobileOpen, setMobileOpen] = useState(false)
  const profileMatch = useMatch("/profiles/:id/*")
  const profileId = profileMatch?.params.id

  const handleToggleNav = () => setMobileOpen((o) => !o)

  return (
    <div className="pg-app-shell flex min-h-screen text-ink">
      {/* Desktop sidebar */}
      <aside className="relative z-20 hidden w-64 shrink-0 flex-col border-r border-line/90 bg-surface-1/95 backdrop-blur-md md:flex">
        <div className="flex h-16 items-center gap-2 border-b border-line/80 px-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-brand/90 to-brand-dim shadow-lg shadow-brand/20">
            <span className="font-display text-lg font-extrabold text-surface-0">G</span>
          </div>
          <div>
            <Link to="/" className="font-display text-lg font-bold tracking-tight text-ink hover:text-brand transition-colors">
              Guardrails
            </Link>
            <p className="font-mono text-[10px] uppercase tracking-widest text-ink-muted">Control room</p>
          </div>
        </div>
        <nav className="flex-1 overflow-y-auto px-3 py-5 pg-scroll" aria-label="Primary">
          <ul className="space-y-0.5" role="list">
            {mainNav.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `pg-nav-link ${isActive ? "text-ink !bg-surface-2 !shadow-[inset_3px_0_0_0] !shadow-brand" : ""}`
                  }
                >
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
          {profileId ? <ProfileRail profileId={profileId} /> : null}
        </nav>
        <div className="border-t border-line/80 p-4">
          <p className="text-[11px] leading-relaxed text-ink-muted">
            Theme tokens live in <code className="rounded bg-surface-0 px-1 py-0.5 font-mono text-aegean/90">index.css</code>{" "}
            — adjust <span className="text-ink/80">@theme</span> to rebrand.
          </p>
        </div>
      </aside>

      {/* Mobile header */}
      <div className="flex min-h-screen min-w-0 flex-1 flex-col md:min-h-0">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line/90 bg-surface-0/90 px-4 backdrop-blur-md md:hidden">
          <Link to="/" className="font-display text-lg font-bold text-ink">
            Guardrails
          </Link>
          <button
            type="button"
            onClick={handleToggleNav}
            className="pg-btn-secondary px-3 py-2 text-xs"
            aria-expanded={mobileOpen}
            aria-controls="mobile-drawer"
          >
            Menu
          </button>
        </header>

        {mobileOpen ? (
          <div
            id="mobile-drawer"
            className="fixed inset-0 z-40 bg-surface-0/80 backdrop-blur-sm md:hidden"
            role="presentation"
            onClick={() => setMobileOpen(false)}
          >
            <nav
              className="absolute right-0 top-0 flex h-full w-[min(100%,20rem)] flex-col border-l border-line bg-surface-1 p-5 shadow-2xl animate-[pg-fade-up_0.35s_ease-out_both]"
              aria-label="Mobile"
              onClick={(e) => e.stopPropagation()}
            >
              <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-ink-muted mb-3">Navigate</p>
              <ul className="space-y-1">
                {mainNav.map((item) => (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      end={item.end}
                      onClick={() => setMobileOpen(false)}
                      className={({ isActive }) =>
                        `pg-nav-link ${isActive ? "text-ink !bg-surface-2 !shadow-[inset_3px_0_0_0] !shadow-brand" : ""}`
                      }
                    >
                      {item.label}
                    </NavLink>
                  </li>
                ))}
              </ul>
              {profileId ? (
                <div className="mt-6 border-t border-line pt-5">
                  <ProfileRail profileId={profileId} onNavigate={() => setMobileOpen(false)} />
                </div>
              ) : null}
            </nav>
          </div>
        ) : null}

        <main className="pg-main flex-1 px-4 py-8 sm:px-8 lg:px-12 xl:px-16">
          <div className="mx-auto max-w-5xl pg-page">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  )
}
