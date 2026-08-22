"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import { Sparkles } from "@react-three/drei";
import { gsap } from "gsap";
import Image from "next/image";
import {
  ArrowUpRight,
  ChevronRight,
  CircleDot,
  Crown,
  Menu,
  ShieldCheck,
  Swords,
  Trophy,
  Zap,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { api, mediaUrl } from "../lib/api/api-client";

type RankingRow = [string, string, string, string, string];

function SignalCore() {
  const core = useRef<THREE.Mesh>(null);
  useFrame((state) => {
    if (!core.current) return;
    core.current.rotation.x = state.clock.elapsedTime * 0.18;
    core.current.rotation.y = state.clock.elapsedTime * 0.31;
  });
  return (
    <>
      <ambientLight intensity={1.1} />
      <pointLight position={[2, 2, 3]} color="#ff2638" intensity={28} />
      <pointLight position={[-3, -1, 2]} color="#54d8ff" intensity={16} />
      <mesh ref={core} scale={1.4}>
        <icosahedronGeometry args={[1, 2]} />
        <meshStandardMaterial color="#e6172b" emissive="#ad0917" emissiveIntensity={1.5} metalness={0.85} roughness={0.2} wireframe />
      </mesh>
      <Sparkles count={80} scale={7} size={2} speed={0.3} color="#ff5360" />
    </>
  );
}

function Countdown({ target }: { target: string }) {
  const [value, setValue] = useState(["00", "00", "00", "00"]);
  useEffect(() => {
    const update = () => {
      const seconds = Math.max(0, Math.floor((new Date(target).getTime() - Date.now()) / 1000));
      const parts = [Math.floor(seconds / 86400), Math.floor((seconds % 86400) / 3600), Math.floor((seconds % 3600) / 60), seconds % 60];
      setValue(parts.map((part) => String(part).padStart(2, "0")));
    };
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [target]);
  return (
    <div className="countdown" aria-label="Waktu menuju tournament">
      {value.map((item, index) => (
        <div className="countdown-unit" key={item + index}>
          <strong>{item}</strong>
          <span>{["Hari", "Jam", "Menit", "Detik"][index]}</span>
        </div>
      ))}
    </div>
  );
}

function RankingTable({ title, rows, type }: { title: string; rows: RankingRow[]; type: "player" | "team" }) {
  return (
    <section className="ranking-panel glass-panel">
      <div className="section-heading compact">
        <div>
          <p className="eyebrow"><span /> LIVE RANKING</p>
          <h2>{title}</h2>
        </div>
        <a href="#" aria-label={`Lihat semua ${title}`}>Lihat semua <ChevronRight size={15} /></a>
      </div>
      <div className="rank-list">
        {!rows.length && <div className="landing-empty">No official ranking yet.</div>}
        {rows.map(([rank, name, game, score, initials]) => (
          <div className="rank-row" key={name}>
            <b className={rank === "01" ? "first" : ""}>{rank}</b>
            <div className={`rank-avatar ${type}`}>{initials}</div>
            <div className="rank-name"><strong>{name}</strong><span>{game}</span></div>
            <div className="rank-score"><strong>{score}</strong><span>CP</span></div>
          </div>
        ))}
      </div>
    </section>
  );
}

export default function Home() {
  const heroRef = useRef<HTMLElement>(null);
  type LandingTournament = { id: string; slug: string; name: string; game: { name: string }; region: { name: string }; artwork: string | null; bannerUrl: string | null; posterUrl: string | null; tierMode: string; prizePool: string; startAt: string; registrationCloseAt: string; organizerName?: string | null };
  type LandingResponse = { featuredTournament: LandingTournament | null; upcomingTournaments: LandingTournament[]; playerLeaderboardPreview: RankingRow[]; teamLeaderboardPreview: RankingRow[]; sponsors: { placementType: string; sponsor: { id: string; name: string } }[] };
  const [landing, setLanding] = useState<LandingResponse | null>(null);
  const [landingLoading, setLandingLoading] = useState(true);
  const [landingError, setLandingError] = useState("");
  useEffect(() => { api.get<LandingResponse>("/public/landing").then(setLanding).catch(() => setLandingError("Live tournament data unavailable.")).finally(() => setLandingLoading(false)); }, []);
  useEffect(() => {
    const context = gsap.context(() => {
      gsap.from("[data-reveal]", { y: 22, opacity: 0, duration: 0.72, ease: "power3.out", stagger: 0.09 });
    }, heroRef);
    return () => context.revert();
  }, []);

  return (
    <main>
      <section className="hero" ref={heroRef}>
        <div className="aurora aurora-red" /><div className="aurora aurora-blue" />
        <header className="site-header container" data-reveal>
          <a className="brand brand-image" href="#top" aria-label="PINTOO home"><Image className="brand-logotype" src="/logotype.png" alt="PINTOO" width={148} height={42} priority /><Image className="brand-mark" src="/logo.png" alt="" width={42} height={42} aria-hidden="true" /></a>
          <nav><a href="#tournament">Tournament</a><a href="#ranking">Leaderboard</a><a href="#players">Players</a><a href="#teams">Teams</a></nav>
          <div className="header-actions"><a href="/login">Login</a><a className="button button-small" href="/register">Join PINTOO <ArrowUpRight size={15} /></a><button aria-label="Buka menu"><Menu size={21} /></button></div>
        </header>

        <div className="hero-grid container" id="top">
          <div className="hero-copy">
            <p className="eyebrow" data-reveal><span /> PIN TO 0 // COMPETITIVE ESPORTS</p>
            <h1 data-reveal><span className="glitch" data-text="MAKE YOUR">MAKE YOUR</span><br /><em className="zero-journey" aria-label="ZERO"><span>Z</span><span>E</span><span>R</span><span className="zero-symbol">0</span></em> <span className="glitch" data-text="COUNT.">COUNT.</span></h1>
            <p className="hero-text" data-reveal>Lapangan kompetitif untuk gamer yang membangun nama, satu match, satu rank, satu legacy dalam satu waktu.</p>
            <div className="hero-cta" data-reveal><a className="button" href="/register">Mulai perjalanan <ArrowUpRight size={17} /></a><a className="text-link" href="#tournament">Explore tournament <ChevronRight size={17} /></a></div>
            <div className="hero-meta" data-reveal><div><strong>04</strong><span>GAME LIVE</span></div><div><strong>01</strong><span>REGION ACTIVE</span></div><div><strong>∞</strong><span>LEGACY AHEAD</span></div></div>
          </div>
          <div className="signal-stage" aria-hidden="true"><div className="signal-ring ring-one" /><div className="signal-ring ring-two" /><div className="signal-label top">SIGNAL ACQUIRED</div><div className="signal-label bottom">PINT TO ZERO</div><Canvas camera={{ position: [0, 0, 5], fov: 45 }}><SignalCore /></Canvas></div>
        </div>
        <div className="marquee"><span>BUILD YOUR LEGACY</span><CircleDot size={15} /><span>OFFICIAL TOURNAMENTS</span><CircleDot size={15} /><span>CLIMB THE RANK</span><CircleDot size={15} /><span>BUILD YOUR LEGACY</span></div>
      </section>

      <section className="featured-section container" id="tournament">
        <div className="section-heading"><div><p className="eyebrow"><span /> SPOTLIGHT</p><h2>Featured<br />Tournament</h2></div><a className="text-link" href="#all-tournament">All tournaments <ArrowUpRight size={17} /></a></div>
        {landingLoading ? <div className="featured-card glass-panel skeleton-card" /> : landingError ? <div className="landing-empty glass-panel">{landingError}</div> : landing?.featuredTournament ? <article className="featured-card glass-panel"><div className="featured-art" style={mediaUrl(landing.featuredTournament.bannerUrl ?? landing.featuredTournament.posterUrl) ? { backgroundImage: `linear-gradient(90deg, #09090d 2%, transparent 80%), url(${mediaUrl(landing.featuredTournament.bannerUrl ?? landing.featuredTournament.posterUrl)})` } : undefined}><div className="scan-lines" /></div><div className="featured-content"><div className="event-meta-row"><span className="event-game"><Zap size={15} fill="currentColor" /> {landing.featuredTournament.game.name}</span><span className="event-edition">{landing.featuredTournament.region.name}</span></div>{landing.featuredTournament.organizerName && <p className="featured-organizer"><span className="featured-organizer-label">ORGANIZED BY</span><span className="featured-organizer-name">{landing.featuredTournament.organizerName}</span></p>}<h3>{landing.featuredTournament.name}</h3><div className="event-tags"><span className="status-open">REGISTRATION OPEN</span><span>{landing.featuredTournament.tierMode}</span></div><div className="featured-prize"><small>PRIZE POOL</small><b><Trophy size={18} /> Rp {Number(landing.featuredTournament.prizePool).toLocaleString("id-ID")}</b></div><Countdown target={landing.featuredTournament.startAt} /><div className="featured-actions"><a className="button button-ghost" href={`/tournaments/${landing.featuredTournament.slug}`}>View tournament</a><a className="button featured-register" href="/register">Register <ArrowUpRight size={17} /></a></div></div></article> : <div className="landing-empty glass-panel">NO FEATURED TOURNAMENT</div>}
      </section>

      <section className="upcoming-section container" id="all-tournament">
        <div className="section-heading"><div><p className="eyebrow"><span /> ON DECK</p><h2>Upcoming<br />Battles</h2></div><div className="section-number">03 <span>EVENTS</span></div></div>
        <div className="tournament-grid">{landingLoading ? [1,2,3].map((i) => <div className="skeleton-card" key={i} />) : landing?.upcomingTournaments.length ? landing.upcomingTournaments.map((event) => <article className="tournament-card glass-panel" key={event.id}><div className="card-image" style={mediaUrl(event.posterUrl ?? event.bannerUrl) ? { backgroundImage: `linear-gradient(180deg, transparent, #0a0a0e), url(${mediaUrl(event.posterUrl ?? event.bannerUrl)})` } : undefined}><span>{event.tierMode}</span></div><div className="card-body"><p>{event.game.name}</p><h3>{event.name}</h3><div><span>{new Date(event.startAt).toLocaleDateString("id-ID")}</span><span>{event.region.name}</span></div><footer><strong>Rp {Number(event.prizePool).toLocaleString("id-ID")}</strong><a href={`/tournaments/${event.slug}`} aria-label={`Buka ${event.name}`}><ArrowUpRight size={18} /></a></footer></div></article>) : <div className="landing-empty">NO UPCOMING TOURNAMENT</div>}</div>
      </section>

      <section className="ranking-section" id="ranking"><div className="container"><div className="section-heading"><div><p className="eyebrow"><span /> OFFICIAL RANKING</p><h2>Prove it on<br />the board.</h2></div><p className="ranking-intro">Ranking diukur dari performa resmi. Setiap CP adalah bukti dari arena.</p></div><div className="ranking-grid"><div id="players"><RankingTable title="Player Leaderboard" rows={landing?.playerLeaderboardPreview ?? []} type="player" /></div><div id="teams"><RankingTable title="Team Leaderboard" rows={landing?.teamLeaderboardPreview ?? []} type="team" /></div></div></div></section>

      <section className="promo-interlude" aria-label="PINTOO promotional film">
        <video autoPlay muted loop playsInline preload="metadata">
          <source src="/media/pintoo-promo.mp4" type="video/mp4" />
        </video>
        <div className="promo-overlay" />
        <div className="container promo-copy"><p className="eyebrow"><span /> PINTOO MOTION</p><strong>ENTER<br /><em>THE ARENA.</em></strong><span>10 SECOND SIGNAL //</span></div>
      </section>

      <section className="legacy-section container" id="legacy"><div className="legacy-stamp"><svg className="legacy-orbit" viewBox="0 0 220 220" aria-hidden="true"><defs><path id="legacy-orbit-path" d="M110,110 m-91,0 a91,91 0 1,1 182,0 a91,91 0 1,1 -182,0" /></defs><text><textPath href="#legacy-orbit-path">FROM ZERO TO LEGACY • FROM ZERO TO LEGACY • FROM ZERO TO LEGACY • </textPath></text></svg><Image src="/logo.png" alt="PINTOO logo" width={140} height={140} /></div><div><p className="eyebrow"><span /> FROM ZERO TO LEGACY</p><h2>Every run<br />leaves a mark.</h2><p>PINTOO menyimpan rekam kompetitifmu. Dari match pertama sampai podium yang tidak bisa dihapus season berikutnya.</p><a className="text-link" href="/register">Claim your player identity <ArrowUpRight size={17} /></a></div><div className="legacy-points"><div><ShieldCheck /><span>Official tournament<br /><strong>history</strong></span></div><div><Crown /><span>Rank, tier &<br /><strong>achievement</strong></span></div><div><Swords /><span>Built for every<br /><strong>game profile</strong></span></div></div></section>

      {landing?.sponsors.length ? <section className="sponsor-section"><div className="container"><p className="eyebrow center"><span /> POWERED BY THE ONES WHO BELIEVE</p><div className="sponsors">{landing.sponsors.map(({ sponsor }) => <strong key={sponsor.id}>{sponsor.name}</strong>)}</div></div></section> : null}

      <section className="join-section" id="register"><div className="join-aurora" /><div className="container join-content"><p className="eyebrow"><span /> YOUR TURN</p><h2>From zero.<br /><em>To legacy.</em></h2><p>Buat competitive identity. Temukan tournament. Tinggalkan jejakmu.</p><div><a className="button" href="/register">Daftar PINTOO <ArrowUpRight size={17} /></a><a className="text-link" href="/login">Sudah punya akun? Login</a></div></div></section>

      <footer className="site-footer container"><a className="brand footer-brand" href="#top" aria-label="PINTOO home"><Image src="/logotype.png" alt="PINTOO" width={148} height={42} /></a><p>PIN TO 0. FROM ZERO TO LEGACY.</p><div><a href="#instagram">Instagram</a><a href="#discord">Discord</a><a href="#tiktok">TikTok</a></div><small>Images: Unsplash contributors. Demo visual only.</small></footer>
    </main>
  );
}
