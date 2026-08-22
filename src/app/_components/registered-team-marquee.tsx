"use client";

import { mediaUrl } from "../../lib/api/api-client";

export type RegisteredTeamPreview = {
  id: string;
  name: string;
  logoUrl: string | null;
};

function TeamChip({ team }: { team: RegisteredTeamPreview }) {
  const logo = mediaUrl(team.logoUrl);
  const initials = team.name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();
  return (
    <div className="rtm-chip" title={team.name}>
      <span className="rtm-logo-frame">
        {logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="rtm-logo" src={logo} alt="" loading="lazy" />
        ) : (
          <span className="rtm-logo rtm-logo-fallback" aria-hidden="true">{initials || "P"}</span>
        )}
      </span>
      <span className="rtm-name">{team.name}</span>
    </div>
  );
}

export function RegisteredTeamMarquee({
  teams,
  title = "REGISTERED TEAMS",
  subtitle = "Official teams already locked in for this tournament.",
}: {
  teams: RegisteredTeamPreview[];
  title?: string;
  subtitle?: string;
}) {
  if (!teams.length) return null;
  // One unit must be wider than any viewport so the -50% loop never shows a gap.
  const repeats = Math.max(1, Math.ceil(9 / teams.length));
  const unit = Array.from({ length: repeats }, () => teams).flat();
  const duration = Math.min(36, Math.max(24, Math.round(unit.length * 2.4)));

  return (
    <section
      className="td-panel glass-panel rtm"
      aria-label={`${title} — ${teams.length} team`}
      style={{ "--rtm-duration": `${duration}s` } as React.CSSProperties}
    >
      <span className="rtm-aurora rtm-aurora-red" aria-hidden="true" />
      <span className="rtm-aurora rtm-aurora-cyan" aria-hidden="true" />
      <span className="rtm-aurora rtm-aurora-core" aria-hidden="true" />
      <h2 className="rtm-heading">
        <i /> {title}
        <small>{teams.length} TEAM{teams.length > 1 ? "S" : ""}</small>
      </h2>
      {subtitle && <p className="rtm-subtitle">{subtitle}</p>}
      <div className="rtm-panel">
        <div className="rtm-viewport">
          <div className="rtm-track">
            {unit.concat(unit).map((team, index) => (
              <TeamChip key={`${team.id}-${index}`} team={team} />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
