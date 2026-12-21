import { useState, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { Decorator } from "@storybook/react";
import type { Session } from "next-auth";
import { SessionProvider } from "next-auth/react";

/**
 * Shared mocks for component stories.
 *
 * Stories render the real components. Only the network and the session are
 * replaced: `mockApi()` stubs `fetch` for the life of a story, and
 * `withProviders` supplies the same React Query and NextAuth contexts as
 * `src/components/Providers.tsx`.
 */

/**
 * Throwaway keys derived from a fixed test string. They are checksum-valid but
 * belong to nobody and were never funded. `muxed` is the M-address form of `a`.
 */
export const TEST_ADDRESS = {
  a: "GDN4HXCOFEJADEB7ITEAEH4WTY6DA4BXYXLCBIQS3CBXIH5JUBV5GCD2",
  b: "GC72LDO3IERA3V4RZXFXE6HVSKKBHUIINTAJSPTPTB2XBCJ6IP4BMLS2",
  muxed:
    "MDN4HXCOFEJADEB7ITEAEH4WTY6DA4BXYXLCBIQS3CBXIH5JUBV5GAAAAAAAAAAE2LQVO",
} as const;

type MockHandler = () => Response | Promise<Response>;

/** `"GET /api/thing"` → handler. A pathname matches exactly. */
export type MockRoutes = Record<string, MockHandler>;

export const json =
  (body: unknown, status = 200): MockHandler =>
  () =>
    new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    });

/** Never settles, so the component stays in its loading state. */
export const pending: MockHandler = () => new Promise<Response>(() => {});

/** What `fetch` does when the browser is offline. */
export const offline: MockHandler = () =>
  Promise.reject(new TypeError("Failed to fetch"));

/**
 * Story `beforeEach` that replaces `fetch` and restores it afterwards. An
 * unmocked request fails loudly instead of reaching a real backend.
 */
export function mockApi(routes: MockRoutes) {
  return () => {
    const original = globalThis.fetch;
    globalThis.fetch = async (input, init) => {
      const url = input instanceof Request ? input.url : String(input);
      const method =
        init?.method ?? (input instanceof Request ? input.method : "GET");
      const key = `${method} ${new URL(url, "http://localhost").pathname}`;
      const handler = routes[key];
      if (!handler) throw new Error(`Unmocked request in story: ${key}`);
      return handler();
    };
    return () => {
      globalThis.fetch = original;
    };
  };
}

/**
 * Every role field is set because Storybook deep-merges `parameters`: a key
 * left out would be inherited from the file's default session.
 */
export function fakeSession(user: Partial<Session["user"]> = {}): Session {
  return {
    user: {
      id: "user-1",
      githubUsername: "alice",
      isMaintainer: false,
      maintainerOrgId: "default",
      availableOrgs: [],
      ...user,
    },
    expires: "2099-01-01T00:00:00.000Z",
  };
}

function Providers({
  session,
  children,
}: {
  session: Session | null;
  children: ReactNode;
}) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { retry: false, refetchOnWindowFocus: false },
          mutations: { retry: false },
        },
      })
  );

  return (
    <SessionProvider session={session} refetchOnWindowFocus={false}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </SessionProvider>
  );
}

/** Reads the session from `parameters.session`; omitted means signed out. */
export const withProviders: Decorator = (Story, { parameters }) => (
  <Providers session={parameters.session ?? null}>
    <Story />
  </Providers>
);
