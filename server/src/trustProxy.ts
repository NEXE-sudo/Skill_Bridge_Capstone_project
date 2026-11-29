import { z } from "zod";

export function parseTrustProxySetting(setting: string | undefined): false | number {
  const value = setting ?? "false";
  if (value === "true") return 1;
  if (value === "false") return false;

  const trustedHops = z.coerce.number().int().min(0).safeParse(value);
  if (!trustedHops.success) throw new Error("TRUST_PROXY must be false, true, or a non-negative trusted-hop count");
  return trustedHops.data;
}
