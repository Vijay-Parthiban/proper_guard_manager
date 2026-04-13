import { Link, Outlet } from "react-router-dom"

const nav = [
  { to: "/", label: "Profiles" },
  { to: "/models", label: "Models" },
]

export const Layout = () => {
  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b border-slate-700/80 bg-slate-900/80 backdrop-blur">
        <div className="max-w-6xl mx-auto px-4 py-4 flex items-center justify-between gap-4">
          <Link to="/" className="text-lg font-semibold tracking-tight text-emerald-400">
            Guardrails Manager
          </Link>
          <nav className="flex gap-4" aria-label="Main">
            {nav.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className="text-sm text-slate-300 hover:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500 rounded px-1"
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>
      </header>
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-8">
        <Outlet />
      </main>
    </div>
  )
}
