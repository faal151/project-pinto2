import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { TeamPage } from "../_components/team-page";

export default async function Page() {
  if (!(await cookies()).get("pintoo_session")) redirect("/login?returnTo=/team");
  return <TeamPage />;
}
