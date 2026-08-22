"use client";

import { Activity, Gauge, LayoutDashboard, LogOut, Menu, Receipt, ShieldCheck, Trophy, Users, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "../../lib/api/api-client";

const NAV = [
  { href: "/admin", label: "DASHBOARD", icon: LayoutDashboard },
  { href: "/admin/users", label: "USERS", icon: Users },
  { href: "/admin/teams", label: "TEAMS", icon: ShieldCheck },
  { href: "/admin/tournaments", label: "TOURNAMENTS", icon: Trophy },
  { href: "/admin/registrations", label: "REGISTRATIONS", icon: Receipt },
];

function NavLinks({ pathname, onNavigate }: { pathname: string; onNavigate?: () => void }) {
  return (
    <nav className="admin-sidebar-nav" aria-label="Admin navigation">
      {NAV.map(({ href, label, icon: Icon }) => {
        const active = href === "/admin" ? pathname === "/admin" : pathname.startsWith(href);
        return (
          <Link key={href} className={`admin-sidebar-link${active ? " active" : ""}`} href={href} onClick={onNavigate} aria-current={active ? "page" : undefined}>
            <Icon size={15} /> {label}
          </Link>
        );
      })}
    </nav>
  );
}

export function AdminShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [drawer, setDrawer] = useState(false);
  const [viewer, setViewer] = useState<{ email: string; capabilities: string[] } | null>(null);

  useEffect(() => {
    api.get<{ account: { email: string; capabilities: string[] } }>("/auth/me").then((data) => setViewer({ email: data.account.email, capabilities: data.account.capabilities })).catch(() => {});
  }, []);

  async function logout() {
    try { await api.post("/auth/logout", {}); } catch { /* session already gone */ }
    router.replace("/login");
    router.refresh();
  }

  return (
    <div className="admin-frame">
      <aside className="admin-sidebar">
        <Link className="admin-sidebar-brand" href="/admin">PINTOO <b>ADMIN</b></Link>
        <NavLinks pathname={pathname} />
        <div className="admin-sidebar-foot">
          <span className="admin-sidebar-account">{viewer?.email ?? "…"}</span>
          {viewer?.capabilities.includes("PLAYER") && <a href="/player"><ShieldCheck size={14} /> SWITCH TO PLAYER</a>}
          {viewer?.capabilities.includes("ORGANIZER") && <a href="/organizer"><Gauge size={14} /> SWITCH TO ORGANIZER</a>}
          <button type="button" onClick={logout}><LogOut size={14} /> LOG OUT</button>
        </div>
      </aside>
      <div className="admin-mobilebar">
        <button type="button" aria-label="Open admin navigation" onClick={() => setDrawer(true)}><Menu size={20} /></button>
        <Link className="admin-sidebar-brand" href="/admin">PINTOO <b>ADMIN</b></Link>
        <span style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 8, color: "#9797a2", fontSize: 10 }}><Activity size={13} /> COMMAND CENTER</span>
      </div>
      {drawer && (
        <div className="admin-drawer-backdrop" role="presentation" onClick={() => setDrawer(false)}>
          <section className="admin-drawer glass-panel" role="dialog" aria-modal="true" aria-label="Admin navigation" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="admin-drawer-close" aria-label="Close navigation" onClick={() => setDrawer(false)}><X size={16} /></button>
            <NavLinks pathname={pathname} onNavigate={() => setDrawer(false)} />
            <div className="admin-sidebar-foot">
              <span className="admin-sidebar-account">{viewer?.email ?? "…"}</span>
              {viewer?.capabilities.includes("PLAYER") && <a href="/player"><ShieldCheck size={14} /> SWITCH TO PLAYER</a>}
              <button type="button" onClick={logout}><LogOut size={14} /> LOG OUT</button>
            </div>
          </section>
        </div>
      )}
      <div className="admin-content">{children}</div>
    </div>
  );
}
