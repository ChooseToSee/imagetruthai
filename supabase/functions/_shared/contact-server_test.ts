import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { hasPerAddressLimit } from "./contact-server.ts";

Deno.test("signed-out feedback is not limited as one shared sender", () => {
  assertEquals(hasPerAddressLimit("anonymous@imagetruthai.com"), false);
  assertEquals(hasPerAddressLimit(" Anonymous@ImageTruthAI.com "), false);
  assertEquals(hasPerAddressLimit("someone@example.com"), true);
});
