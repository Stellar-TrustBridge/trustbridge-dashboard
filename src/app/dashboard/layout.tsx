import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";

import { OrganizationSwitcher } from "@/components/OrganizationSwitcher";
import { authOptions } from "@/lib/auth";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getServerSession(authOptions);

  if (!session) redirect("/");
  if (!session.user.isMaintainer) redirect("/register?error=maintainer");

  const organizations = session.user.organizations ?? [];

  return (
    <>
      {organizations.length > 1 && (
        <OrganizationSwitcher
          organizations={organizations}
        />
      )}
      {children}
    </>
  );
}
