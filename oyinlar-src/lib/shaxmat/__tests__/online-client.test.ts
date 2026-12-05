import { describe, expect, it } from "vitest";
import { createApi, errorText } from "../online/api";

function fakeFetch(reply: unknown, status = 200) {
  const calls: { url: string; body: Record<string, unknown> }[] = [];
  const f = (async (url: string, init: RequestInit) => {
    calls.push({ url, body: JSON.parse(String(init.body)) });
    return { status, json: async () => reply } as Response;
  }) as unknown as typeof fetch;
  return { f, calls };
}

describe("online api client", () => {
  it("initData va action har so'rovga qo'shiladi", async () => {
    const { f, calls } = fakeFetch({ ok: true, rooms: [] });
    const api = createApi({ url: "https://x/api", initData: () => "auth=1", fetch: f });
    await api.mine();
    await api.move("ABCDEF", { from: 12, to: 28 });
    expect(calls[0].body).toEqual({ action: "mine", initData: "auth=1" });
    expect(calls[1].body).toMatchObject({ action: "move", code: "ABCDEF", move: { from: 12, to: 28 }, initData: "auth=1" });
  });

  it("tarmoq xatosi {ok:false,error:'network'} bo'ladi", async () => {
    const f = (async () => {
      throw new TypeError("offline");
    }) as unknown as typeof fetch;
    const api = createApi({ url: "https://x/api", initData: () => "", fetch: f });
    expect(await api.get("ABCDEF")).toEqual({ ok: false, error: "network" });
  });

  it("noto'g'ri JSON javobi server xatosi sifatida qaytadi", async () => {
    const { f } = fakeFetch("oops");
    const api = createApi({ url: "https://x/api", initData: () => "", fetch: f });
    expect(await api.join("ABCDEF")).toEqual({ ok: false, error: "server-error" });
  });

  it("har bir xato kodi uchun o'zbekcha matn bor", () => {
    for (const e of ["no-room", "full", "unauthorized", "network", "illegal-move", "not-your-turn", "server-error"] as const) {
      expect(errorText(e).length).toBeGreaterThan(5);
    }
  });
});
