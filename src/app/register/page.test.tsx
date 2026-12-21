import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const { isMaintenanceMode } = vi.hoisted(() => ({
  isMaintenanceMode: vi.fn(),
}));

vi.mock("@/lib/maintenance", () => ({ isMaintenanceMode }));
vi.mock("./RegisterClient", () => ({
  RegisterClient: ({ maintenanceMode }: { maintenanceMode: boolean }) => (
    <div data-maintenance-mode={String(maintenanceMode)} />
  ),
}));

import RegisterPage from "@/app/register/page";

describe("RegisterPage", () => {
  it("passes the maintenance state through to the registration client", () => {
    isMaintenanceMode.mockReturnValue(true);

    const markup = renderToStaticMarkup(<RegisterPage />);

    expect(markup).toContain('data-maintenance-mode="true"');
  });
});
