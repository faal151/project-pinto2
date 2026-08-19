"use client";

import { AlertCircle, Bell, ChevronDown, Compass, Crosshair, Home, LoaderCircle, LogOut, Medal, Settings, ShieldCheck, Trophy, UserRound, Users, X } from "lucide-react";
import Image from "next/image";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { PlayerHomeModel } from "../_features/player-home/types";
import { api } from "../../lib/api/api-client";

function Section({ title, children, error }: { title: string; children: React.ReactNode; error?: boolean }) { return <section className="player-section"><div className="player-section-head"><p>{title}</p>{error && <button>Retry</button>}</div>{error ? <div className="section-error">Signal lost. Section tidak dapat dimuat.</div> : children}</section> }

export function PlayerHome({ initialData }: { initialData: PlayerHomeModel }) {
  const router = useRouter();
  const [data] = useState(initialData);
  const [game, setGame] = useState(data.activeGameId);
  const [play, setPlay] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const [viewer, setViewer] = useState<{ account: { capabilities: string[]; adminRoles: { scopeType: string }[] } } | null>(null);
  const profile = data.gameProfiles.find((item) => item.id === game)!;
  const c = data.competitive;
  const progress = c ? Math.round((c.cp / c.nextCp) * 100) : 0;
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

  return <main className="player-page">
    <header className="player-head">
      <Image src="/logotype.png" alt="PINTOO" width={130} height={38} priority />
      <label className="game-switch">{profile.name}<select value={game} onChange={(event) => setGame(event.target.value)} aria-label="Pilih game profile">{data.gameProfiles.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select><ChevronDown size={15} /></label>
      <button className="bell" aria-label={`${data.notifications} notifikasi belum dibaca`}><Bell size={19} /><i>{data.notifications}</i></button>
      <div className="account-access">
        <button className="avatar" type="button" aria-label="Buka account menu" aria-expanded={accountOpen} onClick={() => setAccountOpen(!accountOpen)}>{data.displayName.slice(0, 1)}</button>
        {accountOpen && <div className="account-menu glass-panel">
          <div className="account-menu-user"><b>{data.displayName}</b><span>PLAYER MODE</span></div>
          <a href="#profile"><UserRound size={15} /> MY PROFILE</a>
          <a href="#settings"><Settings size={15} /> SETTINGS</a>
          {admin && <a href="/admin"><ShieldCheck size={15} /> SWITCH TO ADMIN MODE</a>}
          {organizer && <a href="/organizer"><Trophy size={15} /> SWITCH TO ORGANIZER MODE</a>}
          <button type="button" onClick={() => { setAccountOpen(false); setLogoutOpen(true); }}><LogOut size={15} /> LOGOUT</button>
        </div>}
      </div>
    </header>
    <div className="player-content">
      <section className="competitive-card glass-panel">{c ? <><div className="hero-identity"><div><p className="hud-label">COMPETITIVE PLAYER <span>LIVE</span></p><p className="hero-ign">{profile.ign}</p><p className="game-name">{profile.name} • ACEH TENGAH</p></div><div className="tier-orb"><Medal size={36} /></div></div><div className="competitive-main"><div><span className="hud-label">CURRENT TIER</span><h1>{c.tier}</h1></div><div className="hero-rank"><span>REGIONAL RANK</span><b>{c.rank ?? "UNRANKED"}</b></div></div><div className="cp"><div><b>{c.cp.toLocaleString()} <small>CP / {c.nextCp.toLocaleString()}</small></b><span>{c.nextCp - c.cp} CP TO {c.nextTier}</span></div><i><em style={{ width: `${progress}%` }} /></i></div></> : <><p className="hud-label">COMPETITIVE PLAYER</p><p className="hero-ign">{profile.ign}</p><h1>UNRANKED</h1><p className="unranked-copy">0 CP • YOUR JOURNEY STARTS AT ZERO</p><a className="button" href="#tournaments">FIND YOUR FIRST TOURNAMENT</a></>}</section>
      <div className="player-dashboard-grid"><div className="player-main-column"><Section title="NEXT COMPETITIONS" error={data.errors?.includes("tournaments")}><div className="home-tournaments" id="tournaments">{data.tournaments.length ? data.tournaments.slice(0,3).map((item) => <article className="home-tournament glass-panel" key={item.name}>{item.image ? <Image src={item.image} alt="" width={900} height={500} /> : <div className="home-tournament-fallback" aria-hidden="true">PINTOO</div>}<div><span>{item.tier}</span><h2>{item.name}</h2><p>STARTS {item.date}</p></div><footer><b>{item.prize}</b><a href="#tournament">VIEW TOURNAMENT</a></footer></article>) : <div className="empty-card">NO UPCOMING COMPETITIONS</div>}</div></Section><Section title={data.challenge ? "CHALLENGE RECEIVED" : "QUICK ACTION"}><div className="challenge-card glass-panel">{data.challenge ? <><div><span>{data.challenge.game}</span><b>{data.challenge.player}</b></div><div><button className="button">ACCEPT</button><button>REJECT</button></div></> : <><div><span>READY WHEN YOU ARE</span><b>CHALLENGE A PLAYER</b></div><a href="#challenge">FIND OPPONENT</a></>}</div></Section></div><aside className="player-side-column"><Section title="ACTIVE SEASON" error={data.errors?.includes("season")}>{data.season ? <div className="season-card glass-panel"><div><span>{data.season.name}</span><b>{data.season.days} DAYS LEFT</b></div><div><p>PLAYER <strong>{data.season.playerRank ?? "-"}</strong></p><p>TEAM <strong>{data.season.teamRank ?? "-"}</strong></p></div></div> : <div className="empty-card">NO ACTIVE SEASON</div>}</Section><Section title="TEAM SUMMARY"><article className="team-summary glass-panel"><span>{data.team ? "YOUR TEAM" : "NO TEAM YET"}</span><b>{data.team?.name ?? "OPEN TO NEW TEAM"}</b><p>{data.team ? `${data.team.tier} • ${data.team.rank ?? "UNRANKED"} • ${data.team.role}` : data.openToTeam ? "OPEN TO TEAM" : "PRIVATE"}</p><a href="#team">{data.team ? "VIEW TEAM" : "DISCOVER TEAMS"}</a></article></Section><Section title="RECENT ACHIEVEMENT"><article className="achievement-card glass-panel"><span>{data.achievement?.rarity ?? "NEXT MILESTONE"}</span><b>{data.achievement?.name ?? "NO ACHIEVEMENTS YET"}</b><p>{data.achievement?.source ?? "Start competing to build your legacy."}</p></article></Section></aside></div>
    </div>
    <nav className="player-nav" aria-label="Player navigation"><a className="active" href="/player"><Home size={18} /><span>HOME</span></a><a href="#tournament"><Trophy size={18} /><span>TOURNAMENT</span></a><button type="button" onClick={() => setPlay(!play)} aria-label="Open play menu"><Crosshair size={18} /><span>PLAY</span></button><a href="#team"><Users size={18} /><span>TEAM</span></a><button type="button" onClick={() => setAccountOpen(true)}><UserRound size={18} /><span>PROFILE</span></button></nav>
    {play && <div className="play-sheet glass-panel"><button type="button" onClick={() => setPlay(false)} aria-label="Tutup"><X size={18} /></button><Compass size={24} /><b>FIND YOUR NEXT MATCH</b><p>Matchmaking segera hadir.</p></div>}
    {logoutOpen && <div className="logout-backdrop" role="presentation"><section className="logout-dialog glass-panel" role="dialog" aria-modal="true" aria-labelledby="logout-title"><LogOut size={22} /><h2 id="logout-title">LOG OUT?</h2><p>You will need to sign in again to access your player account.</p>{logoutError && <div className="logout-error" role="alert"><AlertCircle size={16} /> {logoutError}</div>}<div><button type="button" disabled={loggingOut} onClick={() => { setLogoutOpen(false); setLogoutError(""); }}>CANCEL</button><button className="button" type="button" disabled={loggingOut} onClick={logout}>{loggingOut ? <><LoaderCircle className="spinner" size={16} /> LOGGING OUT...</> : "LOG OUT"}</button></div></section></div>}
  </main>;
}
