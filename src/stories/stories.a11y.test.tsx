/**
 * Runs every story below in jsdom as part of `npm test`.
 *
 * For each story this executes its `play` function (state, failure and
 * keyboard assertions) and then scans the result with axe, using the same
 * WCAG tags as the Playwright gates in `tests/e2e`. No rule is disabled, but
 * axe cannot compute `color-contrast` in jsdom; see docs/VISUAL_REGRESSION.md.
 */

import axe from "axe-core";
import { composeStories, setProjectAnnotations } from "@storybook/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import * as addressInput from "./AddressInput.stories";
import * as addressQr from "./AddressQr.stories";
import * as dlqPanel from "./DlqPanel.stories";
import * as freighterProofCard from "./FreighterProofCard.stories";
import * as header from "./Header.stories";
import * as notificationBell from "./NotificationBell.stories";
import * as orgSwitcher from "./OrgSwitcher.stories";
import * as restorePanel from "./RestorePanel.stories";
import * as sessionPanel from "./SessionPanel.stories";
import * as sorobanOutbox from "./SorobanOutboxDeadLetterPanel.stories";
import * as trustlineGuidance from "./TrustlineGuidancePanel.stories";

// Global CSS is applied by Next.js and Storybook, not by Vitest.
vi.mock("../app/globals.css", () => ({}));

import preview from "../../.storybook/preview";

setProjectAnnotations(preview);

// jsdom has no canvas. Without this, axe's icon-font probe logs a stack trace
// for every story.
HTMLCanvasElement.prototype.getContext = () => null;

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

const modules = {
  AddressInput: composeStories(addressInput),
  AddressQr: composeStories(addressQr),
  DlqPanel: composeStories(dlqPanel),
  FreighterProofCard: composeStories(freighterProofCard),
  Header: composeStories(header),
  NotificationBell: composeStories(notificationBell),
  OrgSwitcher: composeStories(orgSwitcher),
  RestorePanel: composeStories(restorePanel),
  SessionPanel: composeStories(sessionPanel),
  SorobanOutboxDeadLetterPanel: composeStories(sorobanOutbox),
  TrustlineGuidancePanel: composeStories(trustlineGuidance),
};

afterEach(() => {
  document.body.replaceChildren();
});

describe.each(Object.entries(modules))("%s stories", (_component, stories) => {
  it.each(Object.entries(stories))(
    "%s plays and has no axe violations",
    async (_name, Story) => {
      const canvasElement = document.createElement("div");
      document.body.append(canvasElement);

      await Story.run({ canvasElement });

      const { violations } = await axe.run(canvasElement, {
        runOnly: WCAG_TAGS,
      });
      expect(violations, JSON.stringify(violations, null, 2)).toEqual([]);
    },
    15_000
  );
});
