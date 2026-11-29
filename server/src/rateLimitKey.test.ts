import express from "express";
import { rateLimit } from "express-rate-limit";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { requestIpRateLimitKey } from "./rateLimitKey.js";
import { parseTrustProxySetting } from "./trustProxy.js";

const app = express();
app.set("trust proxy", parseTrustProxySetting("2"));
app.use(rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 2,
  keyGenerator: requestIpRateLimitKey,
  standardHeaders: "draft-7",
  legacyHeaders: false,
}));
app.get("/health", (_req, res) => res.sendStatus(200));

function rateLimitRemaining(response: { headers: Record<string, string | string[] | undefined> }) {
  const header = response.headers["ratelimit"];
  if (typeof header !== "string") throw new Error("RateLimit header is missing");
  const match = /\bremaining=(\d+)/.exec(header);
  if (!match) throw new Error(`RateLimit header has no remaining count: ${header}`);
  return Number(match[1]);
}

function forwardedRequest(clientIp: string) {
  return request(app)
    .get("/health")
    .set("X-Forwarded-For", `${clientIp}, 10.0.0.1`)
    .set("Forwarded", "for=203.0.113.200");
}

describe("rate-limit client IP keys", () => {
  it("uses the trusted X-Forwarded-For address, not the Forwarded header", async () => {
    const first = await forwardedRequest("198.51.100.71");
    const repeated = await forwardedRequest("198.51.100.71");
    const limited = await forwardedRequest("198.51.100.71");
    const otherClient = await forwardedRequest("198.51.100.72");

    expect([first.status, repeated.status, limited.status, otherClient.status]).toEqual([200, 200, 429, 200]);
    expect(rateLimitRemaining(first)).toBe(1);
    expect(rateLimitRemaining(repeated)).toBe(0);
    expect(rateLimitRemaining(otherClient)).toBe(1);
  });

  it("groups IPv6 clients by subnet while keeping other subnets separate", async () => {
    const first = await forwardedRequest("2001:db8:abcd:1200::1");
    const sameSubnet = await forwardedRequest("2001:db8:abcd:12ff::1");
    const limited = await forwardedRequest("2001:db8:abcd:12aa::1");
    const otherSubnet = await forwardedRequest("2001:db8:abcd:1300::1");

    expect([first.status, sameSubnet.status, limited.status, otherSubnet.status]).toEqual([200, 200, 429, 200]);
    expect(rateLimitRemaining(first)).toBe(1);
    expect(rateLimitRemaining(sameSubnet)).toBe(0);
    expect(rateLimitRemaining(otherSubnet)).toBe(1);
  });
});
