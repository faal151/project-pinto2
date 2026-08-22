import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { TeamCreateForm } from "../../_components/team-create-form";

export default async function Page() {
  if (!(await cookies()).get("pintoo_session")) redirect("/login?returnTo=/team/create");
  return <TeamCreateForm />;
}
