"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

export function OrganizationSwitcher({
  organizations,
}: {
  organizations: string[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const activeOrganization = searchParams.get("organization") ?? undefined;
  const active =
    organizations.find((organization) => organization === activeOrganization) ??
    organizations[0];

  return (
    <nav
      aria-label="Organization switcher"
      className="mx-auto flex max-w-6xl items-center gap-3 px-4 pt-5 sm:px-6"
    >
      <span className="text-sm text-muted-foreground">Organization</span>
      <select
        aria-label="Active organization"
        className="rounded-md border bg-background px-3 py-2 text-sm"
        value={active}
        onChange={(event) => {
          const params = new URLSearchParams(searchParams.toString());
          params.set("organization", event.target.value);
          router.replace(`${pathname}?${params.toString()}`);
        }}
      >
        {organizations.map((organization) => (
          <option key={organization} value={organization}>
            {organization}
          </option>
        ))}
      </select>
    </nav>
  );
}
