"use client";

import { Activity, ChevronRight, Crown, Gauge, LogOut, Menu, ShieldCheck, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ApiError } from "../../lib/api/api-error";
import { api } from "../../lib/api/api-client";

type Dashboard = { overview: { players: number; organizers: number; teams: number; tournaments: number }; tournamentOperations: { pendingApproval: number; prizePending: number; active: number; upcoming: number }; teamOperations: { pendingApproval: number }; system: { activeGames: number; activeRegions: number; platformFee: string | null }; recentActivity: { id: string; action: string; entityType: string; reason: string | null; createdAt: string }[] };
type Viewer = { account: { email: string; capabilities: string[]; adminRoles: { role: string; scopeType: string; scopeId: string | null }[] }; profile: { displayName: string } | null };
const nav = ["DASHBOARD", "USERS", "ORGANIZERS", "TEAMS", "TOURNAMENTS", "SEASONS", "GAMES", "TIERS", "SPONSORS", "REGIONS", "ADMINS", "AUDIT LOG", "SETTINGS"];

export default function AdminPage() {
  const router = useRouter();
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [viewer, setViewer] = useState<Viewer | null>(null);
  const [state, setState] = useState<"loading" | "denied" | "error" | "success">("loading");
  const [open, setOpen] = useState(false);
  useEffect(() => { Promise.all([api.get<Dashboard>("/admin/dashboard"), api.get<Viewer>("/auth/me")]).then(([data, account]) => { setDashboard(data); setViewer(account); setState("success"); }).catch((error) => { if (error instanceof ApiError && error.status === 401) router.replace("/login?returnTo=/admin"); else setState(error instanceof ApiError && error.status === 403 ? "denied" : "error"); }); }, [router]);
  async function logout() { await api.post("/auth/logout", {}); router.replace("/login"); router.refresh(); }
  const menuLinks: Record<string, string> = { DASHBOARD: "/admin", USERS: "/admin/users", TEAMS: "/admin/teams", TOURNAMENTS: "/admin/tournaments", REGISTRATIONS: "/admin/registrations" };
  const menu = <nav className="admin-nav" aria-label="Admin navigation">{nav.map((item) => { const href = menuLinks[item]; const enabled = Boolean(href); return <a key={item} className={item === "DASHBOARD" ? "active" : enabled ? "" : "disabled"} href={href} aria-disabled={!enabled}>{item === "DASHBOARD" ? <Gauge size={16} /> : <ChevronRight size={15} />}{item}{!enabled && <small>SOON</small>}</a>; })}</nav>;
  if (state === "loading") return <main className="admin-page admin-state"><div className="admin-pulse" /><p>LOADING COMMAND CENTER</p></main>;
  if (state === "denied") return <main className="admin-page admin-state"><ShieldCheck size={32} /><h1>ACCESS DENIED</h1><p>Admin assignment required for this console.</p><a className="button" href="/player">PLAYER MODE</a></main>;
  if (state === "error" || !dashboard || !viewer) return <main className="admin-page admin-state"><Activity size={32} /><h1>SIGNAL INTERRUPTED</h1><p>Dashboard data unavailable. Try again.</p><button className="button" onClick={() => window.location.reload()}>RETRY</button></main>;
  const role = viewer.account.adminRoles.find((item) => item.scopeType === "GLOBAL");
  const cards = [["TOTAL PLAYERS", dashboard.overview.players, "red"], ["ORGANIZERS", dashboard.overview.organizers, "violet"], ["TEAMS", dashboard.overview.teams, "cyan"], ["TOURNAMENTS", dashboard.overview.tournaments, "gold"]] as const;
  return <main className="admin-page"><aside className={`admin-sidebar ${open ? "open" : ""}`}><div className="admin-mark"><Crown size={22} /><span>PINTOO<br /><b>ADMIN</b></span><button onClick={() => setOpen(false)} aria-label="Close navigation"><X size={18} /></button></div>{menu}<div className="admin-scope"><span>{role?.role.replace("_", " ")}</span><b>{role?.scopeType}</b></div></aside>{open && <button className="admin-scrim" aria-label="Close navigation" onClick={() => setOpen(false)} />}
    <section className="admin-shell"><header className="admin-head"><button className="admin-menu" onClick={() => setOpen(true)} aria-label="Open navigation"><Menu size={20} /></button><div><p>PLATFORM OPERATIONS</p><h1>COMMAND<br /><em>CENTER.</em></h1></div><div className="admin-account"><span>{viewer.profile?.displayName ?? viewer.account.email}</span><small>{role?.role.replace("_", " ")} / {role?.scopeType}</small><div className="admin-mode-menu"><b>ADMIN MODE ✓</b>{viewer.account.capabilities.includes("PLAYER") && <a href="/player">SWITCH TO PLAYER MODE</a>}{viewer.account.capabilities.includes("ORGANIZER") && <a href="/organizer">SWITCH TO ORGANIZER MODE</a>}<button onClick={logout}><LogOut size={14} /> LOGOUT</button></div></div></header>
      <div className="admin-overview">{cards.map(([label, value, tone]) => <article className={`admin-stat ${tone}`} key={label}><span>{label}</span><strong>{value.toLocaleString()}</strong><i /></article>)}</div>
      <div className="admin-grid"><section className="admin-panel operations"><div className="admin-panel-head"><p>TOURNAMENT OPERATIONS</p><span>LIVE READ MODEL</span></div><div className="admin-metrics"><Metric label="Pending approval" value={dashboard.tournamentOperations.pendingApproval} /><Metric label="Prize verification" value={dashboard.tournamentOperations.prizePending} /><Metric label="Active tournaments" value={dashboard.tournamentOperations.active} /><Metric label="Upcoming tournaments" value={dashboard.tournamentOperations.upcoming} /></div></section><section className="admin-panel system"><div className="admin-panel-head"><p>SYSTEM STATUS</p><ShieldCheck size={17} /></div><div className="admin-system-row"><span>Active games</span><b>{dashboard.system.activeGames}</b></div><div className="admin-system-row"><span>Active regions</span><b>{dashboard.system.activeRegions}</b></div><div className="admin-system-row"><span>Platform fee</span><b>{dashboard.system.platformFee === null ? "NOT SET" : `${dashboard.system.platformFee}%`}</b></div><div className="admin-system-row"><span>Team approvals</span><b>{dashboard.teamOperations.pendingApproval} PENDING</b></div></section><section className="admin-panel activity"><div className="admin-panel-head"><p>RECENT ADMIN ACTIVITY</p><Activity size={17} /></div>{dashboard.recentActivity.length ? dashboard.recentActivity.map((item) => <div className="admin-activity" key={item.id}><i /><div><b>{item.action.replaceAll("_", " ")}</b><span>{item.reason ?? item.entityType}</span></div><time>{new Date(item.createdAt).toLocaleDateString("id-ID")}</time></div>) : <div className="admin-empty">NO ADMIN ACTIVITY RECORDED</div>}</section></div>
    </section></main>;
}

function Metric({ label, value }: { label: string; value: number }) { return <div><span>{label}</span><b>{value}</b></div>; }
