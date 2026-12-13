// @vitest-environment jsdom
// Audit backlog (2026-12-13): the student Current Affairs module had full
// service CRUD but no admin surface. AdminCurrentAffairsSection must list
// chapters (incl. drafts), drill chapter -> topic -> subtopic -> MCQs, and
// create content through the service layer.
import React, { act } from "react";
import ReactDOM from "react-dom/client";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { AdminCurrentAffairsSection } from "../src/components/admin/AdminCurrentAffairsSection";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const CH = { id: "ch1", title: "December 2026", description: "", month_tag: "2026-12", display_order: 0, is_published: true, created_at: "", updated_at: "" };
const CH_DRAFT = { id: "ch2", title: "January 2027 (Draft)", description: "", month_tag: "2027-01", display_order: 1, is_published: false, created_at: "", updated_at: "" };
const TOPIC = { id: "t1", chapter_id: "ch1", title: "Awards", description: "", display_order: 0, is_published: true, created_at: "", updated_at: "" };
const SUB = { id: "s1", topic_id: "t1", title: "National Awards", summary: "Intro", pdf_drive_url: "", pdf_title: "", display_order: 0, is_published: true, created_at: "", updated_at: "" };
const MCQ = { id: "m1", subtopic_id: "s1", question: "Who won the award?", option_a: "A", option_b: "B", option_c: "C", option_d: "D", correct_option: "B", explanation: "Because.", exam_tag: "Current Affairs", display_order: 0, created_at: "" };

const svc = vi.hoisted(() => ({
  upsertCAChapter: vi.fn(async (p: any) => ({ id: "ch_new", ...p })),
  upsertCATopic: vi.fn(async (p: any) => ({ id: "t_new", ...p })),
  upsertCASubTopic: vi.fn(async (p: any) => ({ id: "s_new", ...p })),
  createCAMcq: vi.fn(async (p: any) => ({ id: "m_new", ...p })),
  deleteCAChapter: vi.fn(async () => {}),
  deleteCATopic: vi.fn(async () => {}),
  deleteCASubTopic: vi.fn(async () => {}),
  deleteCAMcq: vi.fn(async () => {}),
}));

vi.mock("../src/services/currentAffairsService", () => ({
  fetchCAChapters: async (includeUnpublished: boolean) => (includeUnpublished ? [CH, CH_DRAFT] : [CH]),
  fetchCATopics: async () => [TOPIC],
  fetchCASubTopics: async () => [SUB],
  fetchCAMcqs: async () => [MCQ],
  upsertCAChapter: svc.upsertCAChapter,
  deleteCAChapter: svc.deleteCAChapter,
  upsertCATopic: svc.upsertCATopic,
  deleteCATopic: svc.deleteCATopic,
  upsertCASubTopic: svc.upsertCASubTopic,
  deleteCASubTopic: svc.deleteCASubTopic,
  createCAMcq: svc.createCAMcq,
  deleteCAMcq: svc.deleteCAMcq,
  toGoogleDrivePreviewUrl: () => null,
  mapCAMcqsToSessionQuestions: () => [],
}));

vi.mock("../src/utils/audioFeedback", () => ({
  triggerHaptic: vi.fn(),
}));

function setInputValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!;
  setter.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

describe("AdminCurrentAffairsSection", () => {
  let container: HTMLDivElement;
  let root: ReactDOM.Root;

  beforeEach(() => {
    vi.clearAllMocks();
    container = document.createElement("div");
    document.body.appendChild(container);
    root = ReactDOM.createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  const renderSection = async () => {
    await act(async () => {
      root.render(<AdminCurrentAffairsSection />);
    });
    await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
  };

  const clickButton = async (text: string) => {
    const btn = Array.from(container.querySelectorAll("button")).find((b) => b.textContent?.includes(text));
    expect(btn, `button "${text}"`).toBeTruthy();
    await act(async () => { btn!.click(); });
    await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
  };

  it("lists chapters including drafts with Published/Draft badges", async () => {
    await renderSection();
    expect(container.textContent).toContain("December 2026");
    expect(container.textContent).toContain("January 2027 (Draft)");
    expect(container.textContent).toContain("Draft");
  });

  it("drills chapter -> topic -> subtopic -> MCQs and creates a chapter via the service", async () => {
    await renderSection();

    await clickButton("December 2026");
    expect(container.textContent).toContain("Awards");

    await clickButton("Awards");
    expect(container.textContent).toContain("National Awards");

    await clickButton("National Awards");
    expect(container.textContent).toContain("Who won the award?");

    // Add a new chapter through the form.
    const titleInput = Array.from(container.querySelectorAll("input")).find((i) => i.placeholder?.includes("December 2026")) as HTMLInputElement;
    expect(titleInput, "chapter title input").toBeTruthy();
    await act(async () => { setInputValue(titleInput, "February 2027"); });
    await clickButton("Add chapter");
    expect(svc.upsertCAChapter).toHaveBeenCalledWith(expect.objectContaining({ title: "February 2027" }));
  });
});
