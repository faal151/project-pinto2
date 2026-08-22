"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { notFound, useRouter } from "next/navigation";
import { ApiError } from "../../../lib/api/api-error";
import { api, mediaUrl } from "../../../lib/api/api-client";
import { ArrowLeft, ArrowUpRight, Check, Trophy } from "lucide-react";
import { RegisteredTeamMarquee } from "../../_components/registered-team-marquee";

type Detail = {
  slug: string;
  name: string;
  game: { name: string };
  region: { name: string };
  organizer: { displayName: string | null; logoUrl: string | null };
  description: string;
  competitionType: string;
  tierMode: string;
  tierRequirement: { minTier: { name: string } | null; maxTier: { name: string } | null; minimumCp: number | null; maximumCp: number | null };
  dates: { registrationOpenAt: string; registrationCloseAt: string; startAt: string };
  capacity: { maxParticipants: number; registeredCount: number; remainingSlots: number };
  money: { entryFee: string; prizePool: string };
  roster: { minRoster: number | null; maxRoster: number | null; mainPlayerCount: number | null; substituteCount: number | null };
  registeredTeamsPreview?: { id: string; name: string; logoUrl: string | null }[];
  status: string;
  posterUrl: string | null;
  bannerUrl: string | null;
  sponsors: { sponsor: { id: string; name: string } }[];
};

type Context = { leader: boolean; message: string | null; team: { id: string; name: string; members: { gameProfileId: string; ign: string; role: string | null; tier: string | null }[] } | null };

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

function rupiah(value: string): string {
  return `Rp ${Number(value).toLocaleString("id-ID")}`;
}

function shortDate(value: string): string {
  return new Date(value).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
}

function dateTime(value: string): string {
  return new Date(value).toLocaleString("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

function statusView(t: Detail): { label: string; tone: string } {
  const closed = new Date(t.dates.registrationCloseAt) <= new Date();
  if (t.status === "COMPLETED") return { label: "COMPLETED", tone: "done" };
  if (t.status === "IN_PROGRESS") return { label: "IN PROGRESS", tone: "live" };
  if (t.status === "REGISTRATION_CLOSED" || (t.status === "PUBLISHED" && closed)) return { label: "REGISTRATION CLOSED", tone: "closed" };
  if (t.capacity.remainingSlots <= 0) return { label: "FULL", tone: "closed" };
  return { label: "REGISTRATION OPEN", tone: "open" };
}

export default function TournamentDetail({ params }: { params: Promise<{ slug: string }> }) {
  const router = useRouter();
  const [detail, setDetail] = useState<Detail | null>(null);
  const [context, setContext] = useState<Context | null>(null);
  const [main, setMain] = useState<string[]>([]);
  const [subs, setSubs] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [gone, setGone] = useState(false);
  const [registering, setRegistering] = useState(false);

  useEffect(() => {
    void params.then(async ({ slug }) => {
      try {
        const t = await api.get<Detail>(`/tournaments/${slug}`);
        setDetail(t);
        if (t.competitionType === "SQUAD") api.get<Context>(`/tournaments/${slug}/squad-registration`).then(setContext).catch(() => {});
      } catch (cause) {
        if (cause instanceof ApiError && cause.status === 404) setGone(true);
        else setMessage("TOURNAMENT SIGNAL UNAVAILABLE");
      }
    });
  }, [params]);

  if (gone) notFound();
  if (!detail)
    return (
      <main className="detail-page td-page">
        <div className="discover-state">{message || "LOADING"}</div>
      </main>
    );

  const t = detail;
  const open = t.status === "PUBLISHED" && t.capacity.remainingSlots > 0 && new Date(t.dates.registrationCloseAt) > new Date();
  const status = statusView(t);
  const art = mediaUrl(t.bannerUrl) ?? mediaUrl(t.posterUrl);
  const fee = Number(t.money.entryFee);
  const startsSoon = new Date(t.dates.startAt) > new Date() && t.status === "PUBLISHED";
  const tierRange = t.tierMode === "OPEN" ? "Open Tier" : [t.tierRequirement.minTier?.name, t.tierRequirement.maxTier?.name].filter(Boolean).join(" – ") || "Open Tier";
  const cpRange = t.tierRequirement.minimumCp == null && t.tierRequirement.maximumCp == null ? "No CP requirement" : `${t.tierRequirement.minimumCp ?? 0} – ${t.tierRequirement.maximumCp ?? "∞"} CP`;
  const fill = Math.min(100, Math.round((t.capacity.registeredCount / Math.max(1, t.capacity.maxParticipants)) * 100));

  const toggle = (id: string, type: "main" | "sub") => {
    const current = type === "main" ? main : subs;
    const other = type === "main" ? subs : main;
    if (other.includes(id)) return;
    const next = current.includes(id) ? current.filter((x) => x !== id) : [...current, id];
    if (type === "main") setMain(next);
    else setSubs(next);
  };

  async function register() {
    if (registering) return;
    setRegistering(true);
    try {
      if (t.competitionType === "SOLO") await api.post(`/tournaments/${t.slug}/register`, {});
      else if (context?.team) await api.post(`/tournaments/${t.slug}/register`, { teamId: context.team.id, mainGameProfileIds: main, substituteGameProfileIds: subs });
      router.push("/my-tournaments");
    } catch (e) {
      if ((e as { status?: number }).status === 401) router.push(`/login?returnTo=/tournaments/${t.slug}`);
      else setMessage(e instanceof Error ? e.message : "NETWORK ERROR");
    } finally { setRegistering(false); }
  }

  const ctaDisabled = !open || (t.competitionType === "SQUAD" && !context?.leader);

  return (
    <main className="td-page">
      <section className="td-hero">
        {art && <div className="td-hero-art" style={{ backgroundImage: `url(${art})` }} />}
        <div className="td-hero-scrim" />
        <div className="td-hero-content container">
          <Link className="td-back" href="/tournaments"><ArrowLeft size={14} /> ALL TOURNAMENTS</Link>
          <div className="event-meta-row">
            <span className="event-game">{t.game.name}</span>
            <span className="event-edition">{t.region.name}</span>
            <span className={`td-status ${status.tone}`}>{status.label}</span>
          </div>
          <h1>{t.name}</h1>
          {t.organizer.displayName && <p className="featured-organizer"><span className="featured-organizer-label">ORGANIZED BY</span><span className="featured-organizer-name">{t.organizer.displayName}</span></p>}
          <div className="td-stats">
            <div className="td-stat gold"><small>PRIZE POOL</small><b>{rupiah(t.money.prizePool)}</b></div>
            <div className="td-stat"><small>STARTS</small><b>{shortDate(t.dates.startAt)}</b></div>
            <div className="td-stat"><small>TYPE</small><b>{t.competitionType}</b></div>
            <div className="td-stat"><small>CAPACITY</small><b>{t.capacity.registeredCount} / {t.capacity.maxParticipants}</b></div>
          </div>
          {startsSoon && <Countdown target={t.dates.startAt} />}
        </div>
      </section>

      <div className="container">
        {t.competitionType !== "SOLO" && (
          <RegisteredTeamMarquee teams={t.registeredTeamsPreview ?? []} />
        )}
      </div>

      <div className="container td-grid">
        <div className="td-main">
          <section className="td-panel glass-panel">
            <h2>ABOUT TOURNAMENT</h2>
            <p>{t.description}</p>
          </section>

          <section className="td-panel glass-panel">
            <h2>ELIGIBILITY</h2>
            <ul className="td-checks">
              <li><Check size={14} /> {t.game.name}</li>
              <li><Check size={14} /> {tierRange}</li>
              <li><Check size={14} /> {cpRange}</li>
              <li><Check size={14} /> {t.region.name}</li>
              <li><Check size={14} /> {t.competitionType}</li>
            </ul>
          </section>

          <section className="td-panel glass-panel">
            <h2>SCHEDULE</h2>
            <div className="td-timeline">
              <div><small>REGISTRATION OPENS</small><b>{dateTime(t.dates.registrationOpenAt)}</b></div>
              <div><small>REGISTRATION CLOSES</small><b>{dateTime(t.dates.registrationCloseAt)}</b></div>
              <div><small>TOURNAMENT STARTS</small><b>{dateTime(t.dates.startAt)}</b></div>
            </div>
          </section>

          {t.competitionType !== "SOLO" && (
            <section className="td-panel glass-panel">
              <h2>ROSTER / FORMAT</h2>
              <div className="td-facts">
                <div><small>MAIN PLAYERS</small><b>{t.roster.mainPlayerCount ?? "—"}</b></div>
                <div><small>SUBSTITUTES</small><b>{t.roster.substituteCount ?? "—"}</b></div>
                <div><small>MIN ROSTER</small><b>{t.roster.minRoster ?? "—"}</b></div>
                <div><small>MAX ROSTER</small><b>{t.roster.maxRoster ?? "—"}</b></div>
              </div>
              {t.competitionType === "SQUAD" && (
                context?.leader && context.team ? (
                  <>
                    <b className="td-team-name">{context.team.name}</b>
                    <div className="squad-builder">
                      {context.team.members.map((m) => (
                        <div key={m.gameProfileId}>
                          <span>{m.ign} • {m.role ?? "ROLE UNSET"} • {m.tier ?? "UNRANKED"}</span>
                          <button className={main.includes(m.gameProfileId) ? "button" : ""} type="button" onClick={() => toggle(m.gameProfileId, "main")}>MAIN</button>
                          <button className={subs.includes(m.gameProfileId) ? "button" : ""} type="button" onClick={() => toggle(m.gameProfileId, "sub")}>SUB</button>
                        </div>
                      ))}
                    </div>
                  </>
                ) : (
                  <p className="td-hint">{context?.message ?? "LOGIN AS TEAM LEADER TO REGISTER"}</p>
                )
              )}
            </section>
          )}

          <section className="td-panel glass-panel td-money">
            <h2>PRIZE &amp; ENTRY</h2>
            <div className="td-facts">
              <div className="gold"><small>PRIZE POOL</small><b><Trophy size={17} /> {rupiah(t.money.prizePool)}</b></div>
              <div><small>ENTRY FEE</small><b>{fee > 0 ? rupiah(t.money.entryFee) : "FREE"}</b></div>
            </div>
          </section>

          {t.sponsors.length > 0 && (
            <section className="td-panel glass-panel">
              <h2>SPONSORS</h2>
              <div className="td-sponsors">{t.sponsors.map(({ sponsor }) => <strong key={sponsor.id}>{sponsor.name}</strong>)}</div>
            </section>
          )}
        </div>

        <aside className="td-side">
          <section className="td-panel glass-panel td-register-card">
            <span className={`td-status ${status.tone}`}>{status.label}</span>
            <div className="td-capacity">
              <div><small>SLOTS</small><b>{t.capacity.registeredCount} / {t.capacity.maxParticipants}</b></div>
              <i><em style={{ width: `${fill}%` }} /></i>
            </div>
            <div className="td-register-rows">
              <div><small>PRIZE POOL</small><b className="gold-text">{rupiah(t.money.prizePool)}</b></div>
              <div><small>ENTRY FEE</small><b>{fee > 0 ? rupiah(t.money.entryFee) : "FREE"}</b></div>
              <div><small>STARTS</small><b>{shortDate(t.dates.startAt)}</b></div>
            </div>
            {message && <small className="td-error">{message}</small>}
            <button className="button td-register-btn" disabled={ctaDisabled || registering} type="button" onClick={register}>
              {registering ? "REGISTERING…" : t.competitionType === "SQUAD" ? "REGISTER SQUAD" : "REGISTER NOW"} {!registering && <ArrowUpRight size={16} />}
            </button>
            {t.competitionType === "SQUAD" && !context?.leader && context && <Link className="button button-ghost td-register-btn" href="/team">GO TO TEAM</Link>}
          </section>

          <section className="td-panel glass-panel">
            <h2>ORGANIZER</h2>
          {t.organizer.displayName ? <p className="featured-organizer"><span className="featured-organizer-label">ORGANIZED BY</span>{t.organizer.logoUrl && <img className="td-organizer-logo" src={mediaUrl(t.organizer.logoUrl) ?? undefined} alt="" />}<span className="featured-organizer-name">{t.organizer.displayName}</span></p> : <p className="td-hint">INDEPENDENT ORGANIZER</p>}
          </section>
        </aside>
      </div>

      {open && (
        <div className="td-mobile-bar">
          <div><small>ENTRY</small><b>{fee > 0 ? rupiah(t.money.entryFee) : "FREE"}</b></div>
          <button className="button" disabled={ctaDisabled} type="button" onClick={register}>
            {t.competitionType === "SQUAD" ? "REGISTER SQUAD" : "REGISTER NOW"}
          </button>
        </div>
      )}
    </main>
  );
}
