import { describe, it, expect } from "vitest";
import { getVersionControlNotice, validateVersionControl } from "../src/utils/versionUtils";

const CURRENT = "1.0.173";

describe("validateVersionControl", () => {
  it("returns null for a safe force-update config", () => {
    expect(
      validateVersionControl(
        { latestVersion: "1.0.200", minSupportedVersion: "1.0.100", forceUpdate: true },
        CURRENT
      )
    ).toBeNull();
  });

  it("warns when forceUpdate is on but latestVersion is below the current app version (stale config no-op)", () => {
    const warning = validateVersionControl(
      { latestVersion: "1.0.55", minSupportedVersion: "1.0.50", forceUpdate: true },
      CURRENT
    );
    expect(warning).toContain("below the current app version");
  });

  it("does not warn about stale latestVersion when forceUpdate is off", () => {
    expect(
      validateVersionControl(
        { latestVersion: "1.0.55", minSupportedVersion: "1.0.50", forceUpdate: false },
        CURRENT
      )
    ).toBeNull();
  });

  it("warns and blocks when minSupportedVersion is above the current app version (mass hard-lock)", () => {
    const warning = validateVersionControl(
      { latestVersion: "1.0.300", minSupportedVersion: "1.0.200", forceUpdate: true },
      CURRENT
    );
    expect(warning).toContain("hard-lock every user");
  });

  it("warns when minSupportedVersion is higher than latestVersion", () => {
    const warning = validateVersionControl(
      { latestVersion: "1.0.150", minSupportedVersion: "1.0.160", forceUpdate: false },
      CURRENT
    );
    expect(warning).toContain("higher than latest version");
  });

  it("allows force update when latestVersion equals the current app version (older users get forced correctly)", () => {
    expect(
      validateVersionControl(
        { latestVersion: CURRENT, minSupportedVersion: "1.0.100", forceUpdate: true },
        CURRENT
      )
    ).toBeNull();
  });

  it("returns null for missing config", () => {
    expect(validateVersionControl(null, CURRENT)).toBeNull();
    expect(validateVersionControl(undefined, CURRENT)).toBeNull();
    expect(validateVersionControl({}, CURRENT)).toBeNull();
  });
});

describe("getVersionControlNotice", () => {
  it("returns info notice when forceUpdate is on and latestVersion equals currentVersion", () => {
    const notice = getVersionControlNotice(
      { latestVersion: CURRENT, minSupportedVersion: "1.0.100", forceUpdate: true },
      CURRENT
    );
    expect(notice).toContain("won't see a popup");
  });

  it("returns null when forceUpdate is off or latestVersion differs", () => {
    expect(
      getVersionControlNotice(
        { latestVersion: CURRENT, minSupportedVersion: "1.0.100", forceUpdate: false },
        CURRENT
      )
    ).toBeNull();
    expect(
      getVersionControlNotice(
        { latestVersion: "1.0.200", minSupportedVersion: "1.0.100", forceUpdate: true },
        CURRENT
      )
    ).toBeNull();
    expect(getVersionControlNotice(null, CURRENT)).toBeNull();
  });
});
