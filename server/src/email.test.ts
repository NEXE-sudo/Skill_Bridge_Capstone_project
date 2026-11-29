import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const createTransport = vi.hoisted(() => vi.fn());

vi.mock("nodemailer", () => ({
  default: { createTransport },
}));

beforeEach(() => {
  vi.resetModules();
  createTransport.mockReset();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("authentication email configuration", () => {
  it("defaults to enabled and validates the supported modes", async () => {
    const { getAuthEmailMode, validateEmailConfiguration } = await import("./email.js");

    expect(getAuthEmailMode({})).toBe("enabled");
    expect(validateEmailConfiguration({ AUTH_EMAIL_MODE: "disabled", NODE_ENV: "production" })).toBe("disabled");
    expect(() => getAuthEmailMode({ AUTH_EMAIL_MODE: "sometimes" })).toThrow("AUTH_EMAIL_MODE must be either enabled or disabled");
    expect(() => validateEmailConfiguration({ AUTH_EMAIL_MODE: "enabled", NODE_ENV: "production" })).toThrow(
      "SMTP_URL and EMAIL_FROM are required when AUTH_EMAIL_MODE=enabled in production",
    );
    expect(validateEmailConfiguration({
      AUTH_EMAIL_MODE: "enabled",
      NODE_ENV: "production",
      SMTP_URL: "smtp://smtp.example.test",
      EMAIL_FROM: "noreply@example.test",
    })).toBe("enabled");
  });

  it("does not create an SMTP transport or send mail when disabled without SMTP settings", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("AUTH_EMAIL_MODE", "disabled");
    vi.stubEnv("SMTP_URL", "");
    vi.stubEnv("EMAIL_FROM", "");
    const { emailProvider } = await import("./email.js");

    await emailProvider.send({ to: "user@example.test", subject: "Test", text: "No mail" });

    expect(createTransport).not.toHaveBeenCalled();
  });

  it("continues sending through SMTP when enabled", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("AUTH_EMAIL_MODE", "enabled");
    vi.stubEnv("SMTP_URL", "smtp://smtp.example.test");
    vi.stubEnv("EMAIL_FROM", "noreply@example.test");
    const sendMail = vi.fn().mockResolvedValue(undefined);
    createTransport.mockReturnValue({ sendMail });
    const { emailProvider } = await import("./email.js");
    const message = { to: "user@example.test", subject: "Test", text: "Enabled" };

    await emailProvider.send(message);

    expect(createTransport).toHaveBeenCalledWith("smtp://smtp.example.test");
    expect(sendMail).toHaveBeenCalledWith({ from: "noreply@example.test", ...message });
  });
});
