import { getPlayerHomeMock } from "./mock";
import { PlayerHomeModel, PreviewState } from "./types";

const allowedStates = new Set<PreviewState>(["ranked", "unranked", "no-team", "pending-challenge", "empty-tournament"]);
export function getPreviewState(value?: string): PreviewState { return value && allowedStates.has(value as PreviewState) ? value as PreviewState : "ranked"; }
export function isPlayerHomePreviewEnabled() { return process.env.NODE_ENV === "development" && process.env.PLAYER_HOME_PREVIEW === "true"; }

// ponytail: Auth/API adapter belongs here when NestJS exists. Never return mock for authenticated production requests.
export async function getPlayerHomeData(preview?: string, sessionCookie?: string): Promise<PlayerHomeModel | null> {
  if (isPlayerHomePreviewEnabled() && preview) return getPlayerHomeMock(getPreviewState(preview));
  const baseUrl = process.env.NEXT_PUBLIC_API_BASE_URL;
  if (!baseUrl) return null;
  const response = await fetch(`${baseUrl}/player/home`, { cache: "no-store", headers: sessionCookie ? { Cookie: `pintoo_session=${sessionCookie}` } : undefined });
  if (!response.ok) return null;
  const { data } = await response.json() as { data: { viewer: { displayName: string }; activeGameProfile: { id: string; game: { id: string; name: string }; ign: string; openToTeam: boolean }; competitive: { cp: number; tier: string | null; rank: number | null }; activeSeason: { name: string; endAt: string } | null; relevantTournaments: { name: string; slug: string; game: { name: string }; tierMode: string; prizePool: string; startAt: string; posterUrl: string | null; bannerUrl: string | null }[]; pendingChallenge: null; recentAchievement: null; teamSummary: { name: string; tier: string | null; role: string } | null; unreadNotificationCount: number } };
  const media = (path: string | null) => path?.trim() ? `${baseUrl}${path}` : null;
  return { displayName: data.viewer.displayName, gameProfiles: [{ id: data.activeGameProfile.id, name: data.activeGameProfile.game.name, ign: data.activeGameProfile.ign, primaryRole: "", secondaryRole: null }], activeGameId: data.activeGameProfile.id, notifications: data.unreadNotificationCount, competitive: data.competitive.tier ? { tier: data.competitive.tier, rank: data.competitive.rank === null ? null : `#${String(data.competitive.rank).padStart(2, "0")}`, cp: data.competitive.cp, nextCp: 1500, nextTier: "NEXT TIER" } : null, season: data.activeSeason ? { name: data.activeSeason.name, days: Math.max(0, Math.ceil((new Date(data.activeSeason.endAt).getTime() - Date.now()) / 86400000)), playerRank: data.competitive.rank === null ? null : `#${data.competitive.rank}`, teamRank: null } : null, tournaments: data.relevantTournaments.map((t) => ({ name: t.name, game: t.game.name, slug: t.slug, tier: t.tierMode, prize: `Rp ${Number(t.prizePool).toLocaleString("id-ID")}`, date: new Date(t.startAt).toLocaleDateString("id-ID"), image: media(t.posterUrl ?? t.bannerUrl) })), challenge: null, achievement: null, team: data.teamSummary ? { name: data.teamSummary.name, tier: data.teamSummary.tier ?? "UNRANKED", rank: null, role: data.teamSummary.role, upcoming: null } : null, openToTeam: data.activeGameProfile.openToTeam };
}
