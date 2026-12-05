import { render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  callTool,
  callToolJson,
  getTool,
  installModelContext,
  parseToolText,
  uninstallModelContext,
} from "../../../test/webmcp";
import { useDataChanged } from "../../lib/dataEvents";
import { acme, acmeShop, bakery, detail, issue } from "./fixtures";
import { useMonitorActionTools } from "./index";

const mocks = vi.hoisted(() => ({
  access: true,
  listSites: vi.fn(),
  loadSiteDetail: vi.fn(),
  requestSiteScan: vi.fn(),
  requestPageRecheck: vi.fn(),
  markIssueFixed: vi.fn(),
  undoMarkFixed: vi.fn(),
}));

vi.mock("../../../hooks/useMonitorNavAccess", () => ({
  useMonitorNavAccess: () => mocks.access,
}));
vi.mock("../../../services/monitor.service", () => ({
  listSites: mocks.listSites,
  loadSiteDetail: mocks.loadSiteDetail,
  requestSiteScan: mocks.requestSiteScan,
  requestPageRecheck: mocks.requestPageRecheck,
  markIssueFixed: mocks.markIssueFixed,
  undoMarkFixed: mocks.undoMarkFixed,
  isRunActive: (r: { status: string } | undefined) =>
    r?.status === "queued" || r?.status === "running",
}));

function Host({ onRefresh }: { onRefresh?: () => void }) {
  useMonitorActionTools();
  useDataChanged("monitor-site", () => onRefresh?.());
  return null;
}

const FULL_ID = "a1b2c3d4-0000-4000-8000-000000000001";
const OTHER = issue({
  id: "e5f6a7b8-0000-4000-8000-000000000002",
  page_id: "page-pricing",
  rule_id: "image-alt",
});

describe("update_issue_status", () => {
  beforeEach(() => {
    installModelContext();
    mocks.access = true;
    mocks.listSites.mockResolvedValue({
      ok: true,
      value: [acme, acmeShop, bakery],
    });
    mocks.loadSiteDetail.mockResolvedValue({
      ok: true,
      value: detail({ issues: [issue(), OTHER] }),
    });
    mocks.markIssueFixed.mockResolvedValue({ ok: true, value: null });
    mocks.undoMarkFixed.mockResolvedValue({ ok: true, value: null });
  });

  afterEach(() => {
    uninstallModelContext();
    vi.clearAllMocks();
  });

  it("is registered only with Monitor access", () => {
    const { unmount } = render(<Host />);
    expect(getTool("update_issue_status")).toBeDefined();
    unmount();
    mocks.access = false;
    render(<Host />);
    expect(getTool("update_issue_status")).toBeUndefined();
  });

  it.each([
    ["a short ID", "A1B2C3D4"],
    ["a full UUID", FULL_ID],
    ["a rule ID only one issue has", "color-contrast"],
  ])(
    "marks the issue fixed by %s and waits for the refresh",
    async (_label, issueQuery) => {
      const onRefresh = vi.fn();
      render(<Host onRefresh={onRefresh} />);
      const result = await callToolJson("update_issue_status", {
        site: "Acme",
        issue: issueQuery,
        status: "fixed",
        note: " Raised contrast ",
      });
      expect(mocks.markIssueFixed).toHaveBeenCalledWith(
        FULL_ID,
        "Raised contrast",
      );
      expect(onRefresh).toHaveBeenCalledTimes(1);
      expect(result).toEqual({
        status: "marked_fixed",
        site: "Acme",
        issue: {
          id: "a1b2c3d4",
          rule: "color-contrast",
          page_url: "https://acme.com/",
        },
        ui_refreshed: true,
        note: "The next scan confirms the fix.",
      });
      expect(JSON.stringify(result)).not.toContain(FULL_ID);
    },
  );

  it("undoes a fixed mark", async () => {
    mocks.loadSiteDetail.mockResolvedValue({
      ok: true,
      value: detail({ issues: [issue({ state: "marked_fixed" })] }),
    });
    render(<Host />);
    const result = await callToolJson("update_issue_status", {
      site: "Acme",
      issue: "a1b2c3d4",
      status: "open",
    });
    expect(mocks.undoMarkFixed).toHaveBeenCalledWith(FULL_ID);
    expect(result).toMatchObject({ status: "open", issue: { id: "a1b2c3d4" } });
  });

  it("lists the issues when a rule ID is ambiguous", async () => {
    mocks.loadSiteDetail.mockResolvedValue({
      ok: true,
      value: detail({
        issues: [issue(), { ...OTHER, rule_id: "color-contrast" }],
      }),
    });
    render(<Host />);
    const response = await callTool("update_issue_status", {
      site: "Acme",
      issue: "color-contrast",
      status: "fixed",
    });
    expect(response.isError).toBe(true);
    const text = parseToolText(response) as string;
    expect(text).toContain("a1b2c3d4 (https://acme.com/)");
    expect(text).toContain("e5f6a7b8 (https://acme.com/pricing)");
    expect(mocks.markIssueFixed).not.toHaveBeenCalled();
  });

  it.each(["a1", "a1b2c3d4"])("rejects ambiguous ID prefix %s without mutating", async (prefix) => {
    mocks.loadSiteDetail.mockResolvedValue({
      ok: true,
      value: detail({
        issues: [
          issue(),
          issue({ id: "a1b2c3d4-1111-4000-8000-000000000002" }),
        ],
      }),
    });
    render(<Host />);
    const response = await callTool("update_issue_status", {
      site: "Acme",
      issue: prefix,
      status: "fixed",
    });
    expect(response.isError).toBe(true);
    expect(parseToolText(response)).toContain("matches several issues");
    expect(mocks.markIssueFixed).not.toHaveBeenCalled();
    expect(mocks.undoMarkFixed).not.toHaveBeenCalled();
  });

  it("rejects a stale or other-site ID", async () => {
    render(<Host />);
    const response = await callTool("update_issue_status", {
      site: "Acme",
      issue: "deadbeef",
      status: "fixed",
    });
    expect(response.isError).toBe(true);
    expect(parseToolText(response)).toContain(
      "stale or belong to another site",
    );
    expect(mocks.markIssueFixed).not.toHaveBeenCalled();
  });

  it.each([
    ["fixed", "marked_fixed", "already marked fixed"],
    ["fixed", "resolved", "already resolved"],
    ["open", "open", "nothing to undo"],
  ] as const)(
    "rejects status %s when the issue is %s",
    async (status, state, message) => {
      mocks.loadSiteDetail.mockResolvedValue({
        ok: true,
        value: detail({ issues: [issue({ state })] }),
      });
      render(<Host />);
      const response = await callTool("update_issue_status", {
        site: "Acme",
        issue: "a1b2c3d4",
        status,
      });
      expect(response.isError).toBe(true);
      expect(parseToolText(response)).toContain(message);
      expect(mocks.markIssueFixed).not.toHaveBeenCalled();
      expect(mocks.undoMarkFixed).not.toHaveBeenCalled();
    },
  );

  it("rejects a note over 500 characters", async () => {
    render(<Host />);
    const response = await callTool("update_issue_status", {
      site: "Acme",
      issue: "a1b2c3d4",
      status: "fixed",
      note: "x".repeat(501),
    });
    expect(response.isError).toBe(true);
    expect(mocks.markIssueFixed).not.toHaveBeenCalled();
  });

  it("returns candidates when the site is ambiguous", async () => {
    render(<Host />);
    const result = await callToolJson("update_issue_status", {
      site: "acm",
      issue: "a1b2c3d4",
      status: "fixed",
    });
    expect(result).toMatchObject({
      status: "needs_choice",
      candidates: expect.arrayContaining(["Acme", "Acme Shop"]),
    });
    expect(mocks.markIssueFixed).not.toHaveBeenCalled();
  });

  it("passes a service error through", async () => {
    mocks.markIssueFixed.mockResolvedValue({
      ok: false,
      message: "Could not mark the issue fixed.",
    });
    render(<Host />);
    const response = await callTool("update_issue_status", {
      site: "Acme",
      issue: "a1b2c3d4",
      status: "fixed",
    });
    expect(response.isError).toBe(true);
    expect(parseToolText(response)).toContain(
      "Could not mark the issue fixed.",
    );
  });
});
