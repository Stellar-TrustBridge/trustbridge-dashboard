import React from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";

describe("Button", () => {
  it("applies default variant and size classes", () => {
    render(<Button>Save</Button>);
    const button = screen.getByRole("button", { name: "Save" });
    expect(button.className).toContain("bg-primary");
    expect(button.className).toContain("h-10");
    expect(button.className).toContain("px-4");
  });

  it("applies the requested variant and size classes", () => {
    render(
      <Button variant="destructive" size="sm">
        Delete
      </Button>,
    );
    const button = screen.getByRole("button", { name: "Delete" });
    expect(button.className).toContain("bg-destructive");
    expect(button.className).toContain("h-9");
    expect(button.className).toContain("rounded-md");
  });

  it("renders the child element when asChild is true", () => {
    render(
      <Button asChild variant="link">
        <a href="/docs">Docs</a>
      </Button>,
    );

    const link = screen.getByRole("link", { name: "Docs" });
    expect(link.tagName).toBe("A");
    expect(link.getAttribute("href")).toBe("/docs");
    expect(link.className).toContain("text-primary");
    expect(screen.queryByRole("button", { name: "Docs" })).not.toBeInTheDocument();
  });
});

describe("Input", () => {
  it("forwards ref, type, and disabled to the native input", () => {
    const ref = React.createRef<HTMLInputElement>();
    render(<Input ref={ref} type="email" disabled aria-label="Email" />);

    const input = screen.getByLabelText("Email");
    expect(ref.current).toBe(input);
    expect(input).toHaveAttribute("type", "email");
    expect(input).toBeDisabled();
  });
});

describe("Label", () => {
  it("associates with its input via htmlFor", () => {
    render(
      <div>
        <Label htmlFor="email">Email address</Label>
        <Input id="email" type="email" />
      </div>,
    );

    expect(screen.getByLabelText("Email address")).toHaveAttribute("id", "email");
  });
});

describe("Card", () => {
  it("renders Card subcomponents and their children", () => {
    render(
      <Card data-testid="card-root">
        <CardHeader>
          <CardTitle>Card title</CardTitle>
          <CardDescription>Card description</CardDescription>
        </CardHeader>
        <CardContent>
          <p>Body content</p>
        </CardContent>
      </Card>,
    );

    expect(screen.getByTestId("card-root")).toBeInTheDocument();
    expect(screen.getByText("Card title").tagName).toBe("H3");
    expect(screen.getByText("Card description")).toBeInTheDocument();
    expect(screen.getByText("Body content")).toBeInTheDocument();
  });
});

describe("Separator", () => {
  it("is decorative by default and exposes no separator role", () => {
    const { container } = render(<Separator data-testid="sep" />);
    const separator = container.querySelector('[data-testid="sep"]');
    expect(separator).not.toBeNull();
    expect(separator).toHaveAttribute("data-orientation", "horizontal");
    expect(screen.queryByRole("separator")).not.toBeInTheDocument();
  });

  it("exposes role and aria-orientation when not decorative", () => {
    render(<Separator decorative={false} orientation="vertical" />);

    const separator = screen.getByRole("separator");
    expect(separator).toHaveAttribute("aria-orientation", "vertical");
    expect(separator).toHaveAttribute("data-orientation", "vertical");
  });
});
