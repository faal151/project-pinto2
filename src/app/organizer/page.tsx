import { redirect } from "next/navigation";
import { cookies } from "next/headers";

export default async function OrganizerPage() {
  const session = (await cookies()).get("pintoo_session")?.value;
  const base = process.env.NEXT_PUBLIC_API_BASE_URL;
  if (!session || !base) redirect("/login?returnTo=/organizer");
  const response = await fetch(`${base}/auth/me`, { cache: "no-store", headers: { Cookie: `pintoo_session=${session}` } });
  if (!response.ok) redirect("/login?returnTo=/organizer");
  const { data } = await response.json() as { data: { account: { capabilities: string[]; adminRoles: { scopeType: string }[] } } };
  if (!data.account.capabilities.includes("ORGANIZER")) redirect("/player");
  const admin = data.account.adminRoles.some((role) => role.scopeType === "GLOBAL");
  return <main className="admin-page admin-state"><p>ORGANIZER MODE</p><h1>OPERATIONS<br />COMING SOON</h1><p>Organizer dashboard not built yet. Same account and session remain active.</p><div className="organizer-actions"><a className="button" href="/player">PLAYER MODE</a>{admin && <a className="button button-ghost" href="/admin">ADMIN MODE</a>}</div></main>;
}
