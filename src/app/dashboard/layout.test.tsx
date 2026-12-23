import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import DashboardLayout from "@/app/dashboard/layout";

describe("DashboardLayout", () => {
  it("renders the dashboard section content", () => {
    render(
      <DashboardLayout>
        <p>Maintainer dashboard</p>
      </DashboardLayout>
    );

    expect(
      screen.getByText("Maintainer dashboard")
    ).toBeInTheDocument();
  });
});
