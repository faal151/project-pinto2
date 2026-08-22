"use client";


import { AlertCircle, Bell, ChevronDown, Compass, Crosshair, Home, LoaderCircle, LogOut, Medal, Settings, ShieldCheck, Trophy, UserRound, Users, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { PlayerHomeModel } from "../_features/player-home/types";
import { api } from "../../lib/api/api-client";

function Section({ title, children, error }: { title: string; children: React.ReactNode; error?: boolean }) {
  return <section className="player-section"><div className="player-section-head"><p>{title}</p>{error && <button type="button">RETRY</button>}</div>{error ? <div className="section-error">Signal lost. Section tidak dapat dimuat.</div> : children}</section>;
}

export function PlayerHome({ initialData }: { initialData: PlayerHomeModel }) {
  const router = useRouter();
  const pathname = usePathname();
  const [data] = useState(initialData);
  const [game, setGame] = useState(data.activeGameId);
  const [play, setPlay] = useState(false);
  const [playPulse, setPlayPulse] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const [viewer, setViewer] = useState<{ account: { capabilities: string[]; adminRoles: { scopeType: string }[] } } | null>(null);
  const profile = data.gameProfiles.find((item) => item.id === game) ?? data.gameProfiles[0];
  const c = data.competitive;
  const progress = c ? Math.min(100, Math.round((c.cp / c.nextCp) * 100)) : 0;
  const remainingCp = c ? Math.max(0, c.nextCp - c.cp) : 0;
  const admin = Boolean(viewer?.account.adminRoles.some((role) => role.scopeType === "GLOBAL"));
  const organizer = Boolean(viewer?.account.capabilities.includes("ORGANIZER"));

  useEffect(() => { void api.get<{ account: { capabilities: string[]; adminRoles: { scopeType: string }[] } }>("/auth/me").then(setViewer).catch(() => {}); }, []);

  async function logout() {
    if (loggingOut) return;
    setLoggingOut(true);
    setLogoutError("");
    try {
      await api.post("/auth/logout", {});
      router.replace("/login");
      router.refresh();
    } catch {
      setLoggingOut(false);
      setLogoutError("Unable to log out. Please try again.");
    }
  }

  function togglePlay() {
    setPlayPulse(false);
    requestAnimationFrame(() => setPlayPulse(true));
    setPlay((open) => !open);
  }

  return <main className="player-page landing-player">
    <header className="player-head">
      <Image src="/logotype.png" alt="PINTOO" width={130} height={38} priority />
      <label className="game-switch"><span>{profile.name}</span><select value={game} onChange={(event) => setGame(event.target.value)} aria-label="Pilih game profile">{data.gameProfiles.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select><ChevronDown size={15} /></label>
      <button className="bell" type="button" aria-label={`${data.notifications} notifikasi belum dibaca`}><Bell size={19} />{data.notifications > 0 && <i>{data.notifications}</i>}</button>
      <div className="account-access">
        <button className="avatar" type="button" aria-label="Buka account menu" aria-expanded={accountOpen} onClick={() => setAccountOpen(!accountOpen)}>{data.displayName.slice(0, 1)}</button>
        {accountOpen && <div className="account-menu glass-panel"><div className="account-menu-user"><b>{data.displayName}</b><span>PLAYER MODE</span></div><Link href="/coming-soon?feature=profile&from=player" onClick={() => setAccountOpen(false)}><UserRound size={15} /> MY PROFILE</Link><Link href="/coming-soon?feature=settings&from=player" onClick={() => setAccountOpen(false)}><Settings size={15} /> SETTINGS</Link>{admin && <a href="/admin"><ShieldCheck size={15} /> SWITCH TO ADMIN MODE</a>}{organizer && <a href="/organizer"><Trophy size={15} /> SWITCH TO ORGANIZER MODE</a>}<button type="button" onClick={() => { setAccountOpen(false); setLogoutOpen(true); }}><LogOut size={15} /> LOGOUT</button></div>}
      </div>
    </header>

    <div className="player-content">
      <section className={`competitive-card glass-panel${c ? "" : " unranked-card"}`}>
        <div className="hero-identity"><div><p className="hud-label">COMPETITIVE PLAYER <span>LIVE</span></p><p className="hero-ign" title={profile.ign}>{profile.ign}</p><p className="game-name">{profile.name}<i /> REGION UNAVAILABLE</p></div><div className="tier-orb"><Medal size={34} /></div></div>
        {c ? <><div className="competitive-main"><div><span className="hud-label">CURRENT TIER</span><h1>{c.tier}</h1></div><div className="hero-rank"><span>REGIONAL RANK</span><b>{c.rank ?? "UNRANKED"}</b></div></div><div className="cp"><div><b>{c.cp.toLocaleString()} <small>CP</small></b><span>{c.cp.toLocaleString()} / {c.nextCp.toLocaleString()}<br />{remainingCp.toLocaleString()} CP TO {c.nextTier}</span></div><i aria-label={`${progress}% menuju tier berikutnya`}><em style={{ width: `${progress}%` }} /></i></div></> : <div className="unranked-content"><div><span className="hud-label">CURRENT TIER</span><h1>UNRANKED</h1><p>0 CP</p></div><div><b>YOUR JOURNEY STARTS AT ZERO</b><a className="button" href="#tournaments">FIND YOUR FIRST TOURNAMENT</a></div></div>}
      </section>

      <div className="player-dashboard-grid">
        <div className="player-main-column">
          <Section title="NEXT COMPETITIONS" error={data.errors?.includes("tournaments")}><div className="player-upcoming-head"><span>UPCOMING ARENAS</span><Link href="/tournaments">VIEW ALL →</Link></div><div className="player-upcoming-list" id="tournaments">{data.tournaments.length ? data.tournaments.slice(0, 3).map((item) => <article className="player-upcoming-card glass-panel" key={item.slug ?? item.name}><div className="player-upcoming-poster">{item.image ? <Image src={item.image} alt={item.name} fill sizes="96px" /> : <div className="home-tournament-fallback" aria-label={`${item.name} fallback`}>PINTOO</div>}</div><div className="player-upcoming-content"><span className="player-upcoming-status">OPEN</span><h2>{item.name}</h2><p className="player-upcoming-game">{item.game ?? profile.name}</p><div className="player-upcoming-facts"><div><small>STARTS</small><b>{item.date}</b></div><div className="player-upcoming-prize"><small>PRIZE POOL</small><b>{item.prize}</b></div></div><Link href={item.slug ? `/tournaments/${item.slug}` : "/tournaments"}>VIEW TOURNAMENT <span aria-hidden="true">→</span></Link></div></article>) : <div className="empty-card">NO UPCOMING COMPETITIONS<Link href="/tournaments">EXPLORE TOURNAMENTS</Link></div>}</div></Section>
        </div>
        <aside className="player-side-column">
          <Section title="ACTIVE SEASON" error={data.errors?.includes("season")}>{data.season ? <div className="season-card glass-panel"><div><span>{data.season.name}</span><b>{data.season.days} DAYS LEFT</b></div><div><p>PLAYER <strong>{data.season.playerRank ?? "-"}</strong></p><p>TEAM <strong>{data.season.teamRank ?? "-"}</strong></p></div></div> : <div className="empty-card compact-empty">NO ACTIVE SEASON</div>}</Section>
          <Section title={data.challenge ? "CHALLENGE RECEIVED" : "QUICK ACTION"}><div className={`challenge-card glass-panel${data.challenge ? " incoming" : ""}`}>{data.challenge ? <><div><span>{data.challenge.game}</span><b>{data.challenge.player} CHALLENGED YOU</b></div><div><button className="button" type="button">ACCEPT</button><button type="button">REJECT</button></div></> : <><div><span>READY WHEN YOU ARE</span><b>CHALLENGE A PLAYER</b></div><a href="/coming-soon?feature=matchmaking&from=player">FIND OPPONENT</a></>}</div></Section>
          <Section title="TEAM SUMMARY"><article className={`team-summary glass-panel${data.team ? "" : " no-team"}`}>{data.team ? <><div className="team-mark" aria-hidden="true">{data.team.name.slice(0, 1)}</div><div><span>YOUR TEAM</span><b>{data.team.name}</b><p>{data.team.tier} <i /> {data.team.rank ?? "UNRANKED"}</p><small>{data.team.role}</small></div><a href="/team">VIEW TEAM</a></> : <><div><span>NO TEAM YET</span>{data.openToTeam && <small className="open-team-badge">OPEN TO TEAM</small>}<p>{data.openToTeam ? "You’re currently available for team invitations." : "Find a squad to compete together."}</p></div><Link href="/coming-soon?feature=team-discovery&from=player">DISCOVER TEAMS</Link></>}</article></Section>
          <Section title="RECENT ACHIEVEMENT">{data.achievement ? <article className="achievement-card glass-panel"><span>{data.achievement.rarity}</span><b>{data.achievement.name}</b><p>{data.achievement.source}</p><small>{data.achievement.date}</small></article> : <div className="achievement-empty">NO RECENT ACHIEVEMENTS</div>}</Section>
        </aside>
      </div>
    </div>
    <nav className="player-nav" aria-label="Player navigation"><a className={pathname === "/player" ? "active" : ""} href="/player"><Home size={18} /><span>HOME</span></a><Link className={pathname.startsWith("/tournaments") ? "active" : ""} href="/tournaments"><Trophy size={18} /><span>TOURNAMENT</span></Link><button className={`play-nav${play ? " active" : ""}${playPulse ? " pulse" : ""}`} type="button" onClick={togglePlay} onAnimationEnd={() => setPlayPulse(false)} aria-label="Open play menu" aria-expanded={play}><Crosshair size={18} /><span>PLAY</span></button><Link className={pathname.startsWith("/team") ? "active" : ""} href="/team"><Users size={18} /><span>TEAM</span></Link><button className={pathname.startsWith("/profile") ? "active" : ""} type="button" onClick={() => setAccountOpen(true)}><UserRound size={18} /><span>PROFILE</span></button></nav>
    {play && <div className="play-sheet glass-panel"><button type="button" onClick={() => setPlay(false)} aria-label="Tutup"><X size={18} /></button><Compass size={24} /><b>FIND YOUR NEXT MATCH</b><p>Matchmaking segera hadir.</p></div>}
    {logoutOpen && <div className="logout-backdrop" role="presentation"><section className="logout-dialog glass-panel" role="dialog" aria-modal="true" aria-labelledby="logout-title"><LogOut size={22} /><h2 id="logout-title">LOG OUT?</h2><p>You will need to sign in again to access your player account.</p>{logoutError && <div className="logout-error" role="alert"><AlertCircle size={16} /> {logoutError}</div>}<div><button type="button" disabled={loggingOut} onClick={() => { setLogoutOpen(false); setLogoutError(""); }}>CANCEL</button><button className="button" type="button" disabled={loggingOut} onClick={logout}>{loggingOut ? <><LoaderCircle className="spinner" size={16} /> LOGGING OUT...</> : "LOG OUT"}</button></div></section></div>}
  </main>;
}
