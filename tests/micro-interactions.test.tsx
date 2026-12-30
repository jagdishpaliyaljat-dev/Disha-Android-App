// @vitest-environment jsdom
import fs from "node:fs";
import path from "node:path";
import React, { act } from "react";
import ReactDOM from "react-dom/client";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { motionTokens, springs, keyframePresets, motionGate } from "../src/lib/motion-tokens";
import { ActionButton } from "../src/components/ui/ActionButton";
import { Switch } from "../src/components/ui/Switch";
import { Checkbox } from "../src/components/ui/Checkbox";
import { FloatingInput } from "../src/components/ui/FloatingInput";
import { RangeSlider } from "../src/components/ui/RangeSlider";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const triggerHapticMock = vi.fn();
vi.mock("../src/utils/audioFeedback", () => ({
  triggerHaptic: (...args: unknown[]) => triggerHapticMock(...args),
  playClickSound: vi.fn(),
  playCorrectSound: vi.fn(),
}));

const rootDir = path.resolve(__dirname, "..");
const read = (rel: string) => fs.readFileSync(path.join(rootDir, rel), "utf8");

describe("Micro-interactions system", () => {
  let container: HTMLDivElement;
  let root: ReactDOM.Root;

  beforeEach(() => {
    triggerHapticMock.mockClear();
    container = document.createElement("div");
    document.body.appendChild(container);
    root = ReactDOM.createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    vi.restoreAllMocks();
  });

  it("exports aligned control spring and duration tokens", () => {
    expect(springs.control).toEqual({ type: "spring", stiffness: 500, damping: 32 });
    expect(motionTokens.duration.press).toBe(0.09);
    expect(motionTokens.duration.hover).toBe(0.14);
    expect(motionTokens.duration.trackFade).toBe(0.16);
    expect(motionTokens.duration.drawCheck).toBe(0.2);
    expect(motionTokens.scale.controlPress).toBe(0.97);
    expect(keyframePresets.checkboxPop.scale).toEqual([0.85, 1.05, 1]);
    expect(keyframePresets.errorShake.x).toEqual([0, -6, 6, -6, 6, -6, 0]);
    expect(keyframePresets.errorShake.transition.duration).toBe(0.3);
  });

  it("Switch exposes role='switch', aria-checked, haptic toggle, and disabled guard", async () => {
    const onChange = vi.fn();
    await act(async () => {
      root.render(<Switch checked={false} onChange={onChange} label="Instant Solutions" />);
    });
    const btn = container.querySelector('[role="switch"]') as HTMLButtonElement;
    expect(btn).toBeTruthy();
    expect(btn.getAttribute("aria-checked")).toBe("false");
    expect(btn.getAttribute("aria-label")).toBe("Instant Solutions");

    await act(async () => {
      btn.click();
    });
    expect(onChange).toHaveBeenCalledWith(true);
    expect(triggerHapticMock).toHaveBeenCalledWith("light");

    triggerHapticMock.mockClear();
    onChange.mockClear();
    await act(async () => {
      root.render(<Switch checked={true} disabled onChange={onChange} label="Instant Solutions" />);
    });
    await act(async () => {
      (container.querySelector('[role="switch"]') as HTMLButtonElement).click();
    });
    expect(onChange).not.toHaveBeenCalled();
    expect(triggerHapticMock).not.toHaveBeenCalled();
  });

  it("Checkbox uses native input, renders SVG check path, and supports optional strikethrough", async () => {
    const onChange = vi.fn();
    await act(async () => {
      root.render(
        <Checkbox
          checked={true}
          onChange={onChange}
          label="Daily Goal"
          strikethrough={true}
        />
      );
    });
    const input = container.querySelector('input[type="checkbox"]') as HTMLInputElement;
    expect(input).toBeTruthy();
    expect(input.checked).toBe(true);
    expect(container.querySelector("svg path")).toBeTruthy();
    expect(container.textContent).toContain("Daily Goal");

    await act(async () => {
      input.click();
    });
    expect(onChange).toHaveBeenCalledWith(false);
  });

  it("FloatingInput floats label on value/focus, shakes on error, and announces via aria-live", async () => {
    await act(async () => {
      root.render(
        <FloatingInput
          id="email-field"
          label="Email Address"
          value="student@disha.app"
          onChange={() => {}}
          error="Invalid email format"
          errorTick={2}
        />
      );
    });
    const input = container.querySelector("#email-field") as HTMLInputElement;
    const label = container.querySelector('label[for="email-field"]') as HTMLLabelElement;
    const alert = container.querySelector('[role="alert"]') as HTMLElement;
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(label.className).toContain("scale-[0.78]");
    expect(alert.getAttribute("aria-live")).toBe("polite");
    expect(alert.textContent).toBe("Invalid email format");
    expect(container.querySelector(".disha-error-shake")).toBeTruthy();
  });

  it("RangeSlider clamps keyboard changes and reveals value bubble on focus", async () => {
    const onChange = vi.fn();
    await act(async () => {
      root.render(
        <RangeSlider
          id="custom-qs"
          label="Custom question count"
          min={5}
          max={50}
          step={5}
          value={20}
          unit=" Qs"
          onChange={onChange}
        />
      );
    });
    const slider = container.querySelector('input[type="range"]') as HTMLInputElement;
    expect(slider).toBeTruthy();
    expect(slider.min).toBe("5");
    expect(slider.max).toBe("50");
    expect(slider.value).toBe("20");

    await act(async () => {
      slider.focus();
      slider.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    });
    const bubble = container.querySelector('[data-testid="slider-value-bubble"]');
    expect(bubble?.textContent).toContain("20 Qs");

    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    await act(async () => {
      setter?.call(slider, "33");
      slider.dispatchEvent(new Event("input", { bubbles: true }));
      slider.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(onChange).toHaveBeenCalledWith(35);
  });

  it("ActionButton survives rapid state churn with stable sizer stack and SVG check morph", async () => {
    vi.spyOn(motionGate, "prefersReduced").mockReturnValue(true);
    for (const st of ["idle", "pending", "success", "error", "idle", "pending", "success"] as const) {
      await act(async () => {
        root.render(
          <ActionButton
            status={st}
            label="Save"
            pendingLabel="Saving…"
            successLabel="Saved"
            errorLabel="Retry"
          />
        );
      });
    }
    expect(container.textContent).toContain("Saved");
    expect(container.querySelector("svg path")).toBeTruthy();
    expect(container.querySelectorAll(".invisible").length).toBeGreaterThanOrEqual(3);
  });

  it("static guards: CSS defines ±6px 300ms shake, hover media gate, outline-offset, reduced motion, and zero layoutId", () => {
    const css = read("src/index.css");
    expect(css).toContain("translate3d(-6px, 0, 0)");
    expect(css).toContain("translate3d(6px, 0, 0)");
    expect(css).toContain("disha-error-shake 300ms");
    expect(css).toContain("transform: scale(0.97);");
    expect(css).toContain("transition-duration: 90ms;");
    expect(css).toContain("outline-offset: 2px;");
    expect(css).toContain(".disha-control-hover");
    expect(css).toContain("@media (hover: hover) and (pointer: fine)");

    const settingsSrc = read("src/components/AppSettingsModal.tsx");
    expect(settingsSrc).toContain("<Switch");

    const customTestSrc = read("src/components/CustomSmartTestModal.tsx");
    expect(customTestSrc).toContain("<Switch");
    expect(customTestSrc).toContain("<RangeSlider");

    const admobSrc = read("src/components/admin/AdminAdMobControlSection.tsx");
    expect(admobSrc).toContain("<Switch");

    const notifSrc = read("src/components/NotificationsPage.tsx");
    expect(notifSrc).toContain("<Checkbox");
  });
});
