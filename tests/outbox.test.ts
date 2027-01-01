import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  alreadySaved,
  forgetUnstoredDays,
  markDayStored,
  markDayUnstored,
  readOutbox,
  readUnstoredDays,
  retryable,
  unreachable,
  writeOutbox,
  type Queued,
} from "@/lib/outbox";
import { memoryStorage } from "./fixtures";

const OUTBOX_KEY = "rephold.outbox.v1";
const DAYS_KEY = "rephold.days.v1";
const failed = (status?: number) => ({ error: { message: "no" }, status });

let storage: ReturnType<typeof memoryStorage>;
beforeEach(() => {
  storage = memoryStorage();
  vi.stubGlobal("localStorage", storage);
  vi.stubGlobal("navigator", { onLine: true });
});

describe("unreachable", () => {
  it("is true when a request failed without reaching the server", () => {
    expect(unreachable(failed(0))).toBe(true);
  });

  it("is true for any failure while the phone says it is offline", () => {
    vi.stubGlobal("navigator", { onLine: false });
    expect(unreachable(failed(400))).toBe(true);
    expect(unreachable(failed())).toBe(true);
  });

  it("is false when the server answered", () => {
    expect(unreachable(failed(400))).toBe(false);
    expect(unreachable(failed(500))).toBe(false);
    expect(unreachable(failed())).toBe(false);
  });

  it("is false without an error, even offline or with status 0", () => {
    expect(unreachable({ error: null, status: 0 })).toBe(false);
    vi.stubGlobal("navigator", { onLine: false });
    expect(unreachable({ error: null, status: 201 })).toBe(false);
  });

  it("copes with no navigator at all", () => {
    vi.stubGlobal("navigator", undefined);
    expect(unreachable(failed(400))).toBe(false);
    expect(unreachable(failed(0))).toBe(true);
  });
});

describe("retryable", () => {
  it("retries when the server was never reached", () => {
    expect(retryable(failed(0))).toBe(true);
  });

  it.each([500, 502, 503, 504, 401, 408, 425, 429])("retries a %i", (status) => {
    expect(retryable(failed(status))).toBe(true);
  });

  it.each([400, 403, 404, 409, 422])("does not retry a %i: the server said no to the change itself", (status) => {
    expect(retryable(failed(status))).toBe(false);
  });

  it("does not retry a failure with no status while online", () => {
    expect(retryable(failed())).toBe(false);
  });

  it("does not retry something that worked", () => {
    expect(retryable({ error: null, status: 200 })).toBe(false);
    expect(retryable({ error: null, status: 500 })).toBe(false);
  });

  it("retries anything that failed while offline", () => {
    vi.stubGlobal("navigator", { onLine: false });
    expect(retryable(failed(400))).toBe(true);
  });
});

describe("alreadySaved", () => {
  it("spots a duplicate-key refusal", () => {
    expect(alreadySaved({ error: { code: "23505" }, status: 409 })).toBe(true);
  });

  it("is false for other errors and for success", () => {
    expect(alreadySaved({ error: { code: "23503" }, status: 409 })).toBe(false);
    expect(alreadySaved({ error: { message: "no" }, status: 500 })).toBe(false);
    expect(alreadySaved({ error: null, status: 201 })).toBe(false);
  });
});

describe("readOutbox and writeOutbox", () => {
  const queue: Queued[] = [
    { id: "a", op: { table: "set_logs", kind: "insert", row: { reps: 8, weight_kg: 60 } }, date: "2026-06-01", recompute: true },
    { id: "b", op: { table: "habit_logs", kind: "delete", match: { id: "x" } }, recompute: false },
  ];

  it("is empty when nothing was written", () => {
    expect(readOutbox()).toEqual([]);
  });

  it("reads back what was written, in order", () => {
    writeOutbox(queue);
    expect(readOutbox()).toEqual(queue);
    expect(storage.items.has(OUTBOX_KEY)).toBe(true);
  });

  it("removes the key once the queue is empty", () => {
    writeOutbox(queue);
    writeOutbox([]);
    expect(storage.items.has(OUTBOX_KEY)).toBe(false);
    expect(readOutbox()).toEqual([]);
  });

  it("reads corrupt JSON as an empty queue", () => {
    storage.items.set(OUTBOX_KEY, "{not json");
    expect(readOutbox()).toEqual([]);
  });

  it("reads JSON that is not a list as an empty queue", () => {
    storage.items.set(OUTBOX_KEY, '{"id":"a"}');
    expect(readOutbox()).toEqual([]);
    storage.items.set(OUTBOX_KEY, "null");
    expect(readOutbox()).toEqual([]);
  });

  it("does not throw when storage is full or switched off", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("quota");
      },
      removeItem: () => {
        throw new Error("denied");
      },
    });
    expect(() => writeOutbox(queue)).not.toThrow();
    expect(() => writeOutbox([])).not.toThrow();
    expect(readOutbox()).toEqual([]);
    expect(readUnstoredDays()).toEqual({});
    expect(() => markDayUnstored("2026-06-01")).not.toThrow();
  });

  it("does not throw where there is no localStorage, as on the server", () => {
    vi.stubGlobal("localStorage", undefined);
    expect(readOutbox()).toEqual([]);
    expect(() => writeOutbox(queue)).not.toThrow();
  });
});

describe("days still to store", () => {
  it("stamps a day, and raises the stamp each time it changes", () => {
    markDayUnstored("2026-06-01");
    expect(readUnstoredDays()).toEqual({ "2026-06-01": 1 });
    markDayUnstored("2026-06-01");
    markDayUnstored("2026-06-02");
    expect(readUnstoredDays()).toEqual({ "2026-06-01": 2, "2026-06-02": 1 });
  });

  it("forgets a day stored with its current stamp", () => {
    markDayUnstored("2026-06-01");
    markDayUnstored("2026-06-02");
    markDayStored("2026-06-01", 1);
    expect(readUnstoredDays()).toEqual({ "2026-06-02": 1 });
  });

  it("keeps a day that changed again while it was being stored", () => {
    markDayUnstored("2026-06-01");
    const stamp = readUnstoredDays()["2026-06-01"];
    markDayUnstored("2026-06-01");
    markDayStored("2026-06-01", stamp);
    expect(readUnstoredDays()).toEqual({ "2026-06-01": 2 });
    markDayStored("2026-06-01", 2);
    expect(readUnstoredDays()).toEqual({});
  });

  it("ignores storing a day that was never marked", () => {
    markDayUnstored("2026-06-02");
    markDayStored("2026-06-01", 1);
    expect(readUnstoredDays()).toEqual({ "2026-06-02": 1 });
  });

  it("removes the key when the last day is stored, and on forgetting them all", () => {
    markDayUnstored("2026-06-01");
    expect(storage.items.has(DAYS_KEY)).toBe(true);
    markDayStored("2026-06-01", 1);
    expect(storage.items.has(DAYS_KEY)).toBe(false);
    markDayUnstored("2026-06-01");
    markDayUnstored("2026-06-02");
    forgetUnstoredDays();
    expect(readUnstoredDays()).toEqual({});
    expect(storage.items.has(DAYS_KEY)).toBe(false);
  });

  it("reads corrupt or wrongly shaped JSON as no days", () => {
    storage.items.set(DAYS_KEY, "oops");
    expect(readUnstoredDays()).toEqual({});
    storage.items.set(DAYS_KEY, '["2026-06-01"]');
    expect(readUnstoredDays()).toEqual({});
    storage.items.set(DAYS_KEY, "null");
    expect(readUnstoredDays()).toEqual({});
  });
});
