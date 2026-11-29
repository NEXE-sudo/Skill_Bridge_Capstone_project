import { describe, expect, it } from "vitest";
import { parseTrustProxySetting } from "./trustProxy.js";

describe("TRUST_PROXY configuration", () => {
  it("defaults to disabled and maps true to one trusted hop", () => {
    expect(parseTrustProxySetting(undefined)).toBe(false);
    expect(parseTrustProxySetting("false")).toBe(false);
    expect(parseTrustProxySetting("true")).toBe(1);
  });

  it("accepts a non-negative trusted-hop count", () => {
    expect(parseTrustProxySetting("2")).toBe(2);
    expect(parseTrustProxySetting("0")).toBe(0);
  });

  it("rejects invalid configuration", () => {
    expect(() => parseTrustProxySetting("yes")).toThrow(
      "TRUST_PROXY must be false, true, or a non-negative trusted-hop count",
    );
    expect(() => parseTrustProxySetting("-1")).toThrow();
    expect(() => parseTrustProxySetting("1.5")).toThrow();
  });
});
