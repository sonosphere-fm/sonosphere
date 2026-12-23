import { expect, spyOn, test } from "bun:test";
import { retryS3 } from "./retry";

const failure = (code: string) => Object.assign(new Error("an unexpected error has occurred"), { code });

test("a dropped connection to storage is tried again, a refusal is not", async () => {
  const timers = spyOn(globalThis, "setTimeout").mockImplementation(((run: () => void) => {
    run();
    return 0;
  }) as unknown as typeof setTimeout);
  try {
    for (const code of ["DNSResolveFailed", "ConnectionRefused", "SlowDown"]) {
      let calls = 0;
      const read = async () => {
        if (++calls < 3) throw failure(code);
        return "bytes";
      };
      expect(await retryS3(read)).toBe("bytes");
      expect(calls).toBe(3);
    }
    let calls = 0;
    const denied = retryS3(async () => {
      calls++;
      throw failure("AccessDenied");
    });
    await expect(denied).rejects.toThrow("unexpected error");
    expect(calls).toBe(1);
  } finally {
    timers.mockRestore();
  }
});
