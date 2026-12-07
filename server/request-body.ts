/** Stops reading once the body passes `max`, so an oversized or chunked body is never held in full. */
export async function readCapped(req: Request, max: number): Promise<Uint8Array<ArrayBuffer> | null> {
  const declared = Number(req.headers.get("content-length"));
  if (declared > max) return null;
  let out = new Uint8Array(Number.isSafeInteger(declared) && declared > 0 ? declared : 8192);
  let n = 0;
  for await (const chunk of req.body ?? []) {
    if (n + chunk.length > max) return null;
    if (n + chunk.length > out.length) {
      let size = out.length * 2;
      while (size < n + chunk.length) size *= 2;
      const grown = new Uint8Array(Math.min(size, max));
      grown.set(out.subarray(0, n));
      out = grown;
    }
    out.set(chunk, n);
    n += chunk.length;
  }
  return n === out.length ? out : new Uint8Array(out.buffer, 0, n);
}
