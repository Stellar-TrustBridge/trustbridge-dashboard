import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

export async function expectNoSeriousAxeViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  const seriousViolations = violations.filter(
    ({ impact }) => impact === "serious" || impact === "critical"
  );

  expect(seriousViolations).toEqual([]);
}
