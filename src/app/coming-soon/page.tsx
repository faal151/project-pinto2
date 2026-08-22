import Link from "next/link";
import "../status-pages.css";

const FEATURES: Record<string, string> = {
  leaderboard: "LEADERBOARD",
  "team-discovery": "TEAM DISCOVERY",
  achievements: "ACHIEVEMENTS",
  matchmaking: "MATCHMAKING",
  profile: "PLAYER PROFILE",
  settings: "SETTINGS",
  notifications: "NOTIFICATIONS",
};

function backTarget(searchParams?: Record<string, string | string[] | undefined>) {
  const from = typeof searchParams?.from === "string" ? searchParams.from : "";
  if (from === "player") return { href: "/player", label: "BACK TO PLAYER" };
  if (from === "organizer") return { href: "/organizer", label: "BACK TO ORGANIZER" };
  if (from === "admin") return { href: "/admin", label: "BACK TO ADMIN" };
  return { href: "/", label: "BACK TO HOME" };
}

export default async function ComingSoon({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const key = typeof params.feature === "string" ? params.feature : "";
  const feature = FEATURES[key] ?? "THIS FEATURE";
  const back = backTarget(params);
  return (
    <main className="status-page">
      <div className="status-grid" aria-hidden="true" />
      <section className="glass-panel status-panel">
        <i className="status-hud tl" aria-hidden="true" /><i className="status-hud tr" aria-hidden="true" />
        <i className="status-hud bl" aria-hidden="true" /><i className="status-hud br" aria-hidden="true" />
        <p className="status-code">PINTOO <b>{"/"}</b> IN DEVELOPMENT</p>
        <h1 className="status-title">COMING<br /><em>SOON.</em></h1>
        <p className="status-feature">{feature}</p>
        <p className="status-copy">This arena is still being built. The groundwork is laid — the gates open soon.</p>
        <p className="status-tag">FROM ZERO TO LEGACY</p>
        <div className="status-actions">
          <Link className="button" href={back.href}>{back.label}</Link>
          <Link className="button button-ghost" href="/tournaments">EXPLORE TOURNAMENTS</Link>
        </div>
      </section>
    </main>
  );
}
