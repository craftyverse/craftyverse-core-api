import { describe, expect, it, vi } from "vitest";

import { healthController } from "./health.controller";

describe("healthController", () => {
  it("responds with ok true", async () => {
    const send = vi.fn();

    await healthController({} as never, { send } as never);

    expect(send).toHaveBeenCalledWith({ ok: true });
  });
});
