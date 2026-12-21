"use client";

import { useQuery } from "@tanstack/react-query";

interface Profile {
  githubUsername: string;
  profilePublic: boolean;
  stellarAddress?: string;
  readiness?: "ready" | "low_reserve" | "not_ready";
}

class ProfileNotFoundError extends Error {}

export function ProfileClient({ username }: { username: string }) {
  const profileQuery = useQuery({
    queryKey: ["profile", username],
    retry: false,
    queryFn: async () => {
      const response = await fetch(
        `/api/profiles/${encodeURIComponent(username)}`
      );
      if (response.status === 404) throw new ProfileNotFoundError();
      if (!response.ok) throw new Error("Unable to load profile");
      return (await response.json()).profile as Profile;
    },
  });

  if (profileQuery.isLoading) {
    return (
      <div
        role="status"
        aria-label="Loading profile"
        className="mx-auto max-w-3xl animate-pulse px-4 py-10 sm:px-6"
      >
        <div className="h-8 w-48 rounded bg-muted" />
        <div className="mt-6 h-24 rounded bg-muted" />
      </div>
    );
  }

  if (profileQuery.isError) {
    const notFound = profileQuery.error instanceof ProfileNotFoundError;
    return (
      <section className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <h1 className="text-3xl font-bold">
          {notFound ? "Profile not found" : "Unable to load profile"}
        </h1>
        <p className="mt-3 text-muted-foreground">
          {notFound
            ? "This GitHub profile does not exist in TrustBridge."
            : "Please try again later."}
        </p>
      </section>
    );
  }

  const profile = profileQuery.data;
  if (!profile) return null;

  return (
    <article className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-bold">@{profile.githubUsername}</h1>
      {profile.profilePublic ? (
        <section className="mt-6 rounded-xl border bg-card p-6">
          <h2 className="text-lg font-semibold">Public contributor profile</h2>
          {profile.stellarAddress ? (
            <dl className="mt-4">
              <dt className="text-sm text-muted-foreground">Stellar address</dt>
              <dd className="mt-1 break-all font-mono">
                {profile.stellarAddress}
              </dd>
            </dl>
          ) : (
            <p className="mt-4 text-muted-foreground">
              No Stellar address has been registered.
            </p>
          )}
          {profile.readiness && (
            <p className="mt-4 text-sm">
              Payout readiness: {profile.readiness.replaceAll("_", " ")}
            </p>
          )}
        </section>
      ) : (
        <p className="mt-6 rounded-xl border bg-muted/30 p-6 text-muted-foreground">
          This profile is private.
        </p>
      )}
    </article>
  );
}
