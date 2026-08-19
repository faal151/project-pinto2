import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { PlayerHome } from "../_components/player-home";
import { getPlayerHomeData } from "../_features/player-home/service";

export default async function PlayerPage({ searchParams }: { searchParams: Promise<{ preview?: string }> }) {
  const { preview } = await searchParams;
  const session = (await cookies()).get("pintoo_session")?.value;
  const data = await getPlayerHomeData(preview, session);
  if (!data) redirect("/login?returnTo=/player");
  return <PlayerHome initialData={data} />;
}
