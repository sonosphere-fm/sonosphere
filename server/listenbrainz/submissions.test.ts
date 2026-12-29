import { expect, test } from "bun:test";
import type { ScrobbleResult } from "../../shared/listening";
import {
  parseSubmission,
  parseSubmissionJson,
  readSubmission,
  SubmissionError,
  submitLocally,
  writeSubmission,
  type SubmissionStore,
} from "./submissions";

const AT = 1_700_000_000;
const ARTIST_MBID = "11111111-1111-4111-8111-111111111111";
const GUEST_MBID = "22222222-2222-4222-8222-222222222222";
const RECORDING_MBID = "33333333-3333-4333-8333-333333333333";

const listen = (extra: Record<string, unknown> = {}) => ({
  listened_at: AT - 60,
  track_metadata: {
    artist_name: "Artist and Guest",
    track_name: "Track",
    release_name: "Album",
    additional_info: {
      artist_names: ["Artist", "Guest"],
      artist_mbids: [ARTIST_MBID, GUEST_MBID],
      recording_mbid: RECORDING_MBID,
      duration_ms: 123_500,
      submission_client: "navidrome",
    },
  },
  ...extra,
});

const request = (body: unknown) =>
  new Request("https://sonosphere.test/1/submit-listens", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

function errorOf(run: () => unknown): SubmissionError {
  try {
    run();
  } catch (e) {
    if (e instanceof SubmissionError) return e;
    throw e;
  }
  throw new Error("Expected submission validation to fail");
}

async function requestError(body: unknown): Promise<SubmissionError> {
  try {
    await readSubmission(request(body), { at: AT });
  } catch (e) {
    if (e instanceof SubmissionError) return e;
    throw e;
  }
  throw new Error("Expected submission validation to fail");
}

const accepted: ScrobbleResult = {
  accepted: true,
  id: 1,
  artistId: 2,
  trackId: 3,
  albumId: 4,
};

function fakeStore(results: ScrobbleResult[] = [accepted]) {
  const calls: {
    nowPlaying: [number, unknown][];
    scrobbles: [number, unknown[], string][];
    verification: { mbid: string; trackId: number }[][];
  } = { nowPlaying: [], scrobbles: [], verification: [] };
  const store: SubmissionStore = {
    async setNowPlaying(userId, input) {
      calls.nowPlaying.push([userId, input]);
      return { trackId: 3 };
    },
    async scrobbleMany(userId, inputs, source) {
      calls.scrobbles.push([userId, inputs, source]);
      return results;
    },
    async verifyRecordingMbids(pairs) {
      calls.verification.push(pairs);
    },
  };
  return { calls, store };
}

test("parses a single listen with shared credits, duration and recording MBID", () => {
  const submission = parseSubmission({ listen_type: "single", payload: [listen()] }, { at: AT });
  expect(submission.type).toBe("single");
  expect(submission.listens).toEqual([
    {
      artist: "Artist",
      track: "Track",
      album: "Album",
      timestamp: AT - 60,
      duration: 124,
      artistMbid: ARTIST_MBID,
      guests: ["Guest"],
      mbid: RECORDING_MBID,
      client: "navidrome",
    },
  ]);
});

test("preserves the release artist separately from the recording performer", () => {
  const value = listen();
  Object.assign(value.track_metadata.additional_info, {
    release_artist_name: "Composer",
    release_mbid: RECORDING_MBID,
  });
  const result = parseSubmission({ listen_type: "single", payload: [value] }, { at: AT }).listens[0]!;
  expect(result.artist).toBe("Artist");
  expect(result.albumArtist).toBe("Composer");
  expect(result.releaseMbid).toBe(RECORDING_MBID);
});

test("playing_now rejects listened_at and otherwise has no timestamp", () => {
  const playing = listen();
  delete (playing as { listened_at?: number }).listened_at;
  const submission = parseSubmission({ listen_type: "playing_now", payload: [playing] }, { at: AT });
  expect(submission.listens[0]!.timestamp).toBeUndefined();
  expect(errorOf(() => parseSubmission({ listen_type: "playing_now", payload: [listen()] }, { at: AT })).key).toBe(
    "playingNowWithListenedAt"
  );
});

test("single listens require an integer timestamp inside the accepted range", () => {
  const body = (listened_at: unknown) => ({ listen_type: "single", payload: [listen({ listened_at })] });
  expect(errorOf(() => parseSubmission(body(AT - 0.5), { at: AT })).key).toBe("listenedAtNotInteger");
  expect(errorOf(() => parseSubmission(body(946684799), { at: AT })).key).toBe("listenedAtTooLow");
  expect(errorOf(() => parseSubmission(body(AT + 3601), { at: AT })).key).toBe("listenedAtTooHigh");
});

test("validates document shape, payload size and relay payload types", () => {
  expect(errorOf(() => parseSubmission(null)).key).toBe("invalidJsonDocumentSubmitted");
  expect(errorOf(() => parseSubmission({ listen_type: "other", payload: [listen()] })).key).toBe("invalidListenType");
  expect(errorOf(() => parseSubmission({ listen_type: "single" })).key).toBe("missingPayload");
  expect(errorOf(() => parseSubmission({ listen_type: "single", payload: [] })).key).toBe("noListens");
  expect(errorOf(() => parseSubmission({ listen_type: "single", payload: [listen(), listen()] })).key).toBe(
    "tooManyListensForType"
  );
  expect(
    errorOf(() => parseSubmission({ listen_type: "import", payload: [listen()] }, { allowImport: false })).key
  ).toBe("invalidListenType");
  expect(parseSubmission({ listen_type: "import", payload: [listen(), listen()] }).listens).toHaveLength(2);
  expect(
    errorOf(() => parseSubmission({ listen_type: "import", payload: Array.from({ length: 1001 }, () => listen()) })).key
  ).toBe("tooManyListens");
});

test("validates each listen and its required metadata", () => {
  const body = (payload: unknown[]) => ({ listen_type: "single", payload });
  expect(errorOf(() => parseSubmission(body([null]))).key).toBe("eachListenShouldJsonObject");
  expect(errorOf(() => parseSubmission(body([{}]))).key).toBe("missingTrackMetadata");
  expect(errorOf(() => parseSubmission(body([{ track_metadata: { track_name: "Track" } }]))).key).toBe(
    "missingArtistName"
  );
  expect(errorOf(() => parseSubmission(body([{ track_metadata: { artist_name: "Artist" } }]))).key).toBe(
    "missingTrackName"
  );
});

test("malformed JSON uses the ListenBrainz parse error", async () => {
  expect((await requestError("{")).key).toBe("cannotParseJsonDocument");
  expect((await requestError("[]")).key).toBe("invalidJsonDocumentSubmitted");
  expect(parseSubmissionJson(JSON.stringify({ listen_type: "single", payload: [listen()] }), { at: AT }).type).toBe(
    "single"
  );
});

test("submission bodies above the byte limit are rejected before JSON parsing", async () => {
  const error = await requestError(" ".repeat(2 * 1024 * 1024 + 1));
  expect(error).toMatchObject({ status: 413, key: "payloadTooLarge" });
});

test("passes the submitted listens to the writer with the supplied source", async () => {
  const first = listen();
  const second = listen({
    track_metadata: {
      artist_name: "Other",
      track_name: "Other Track",
      additional_info: { recording_mbid: "44444444-4444-4444-8444-444444444444" },
    },
  });
  const submission = parseSubmission({ listen_type: "import", payload: [first, second] }, { at: AT });
  const { calls, store } = fakeStore([accepted, { accepted: false, reason: "duplicateScrobble" }]);
  await writeSubmission(7, submission, "relay", store);
  expect(calls.scrobbles).toEqual([[7, submission.listens, "relay"]]);
  expect(calls.verification).toEqual([[{ mbid: RECORDING_MBID, trackId: 3 }]]);
});

test("playing_now verifies the recording claim against the resolved track", async () => {
  const playing = listen();
  delete (playing as { listened_at?: number }).listened_at;
  const submission = parseSubmission({ listen_type: "playing_now", payload: [playing] }, { at: AT });
  const { calls, store } = fakeStore();
  await writeSubmission(7, submission, "relay", store);
  expect(calls.nowPlaying).toEqual([[7, submission.listens[0]]]);
  expect(calls.scrobbles).toEqual([]);
  expect(calls.verification).toEqual([[{ mbid: RECORDING_MBID, trackId: 3 }]]);
});

test("ordinary submissions only use the local writer", async () => {
  const { calls, store } = fakeStore();
  const reply = await submitLocally(7, request({ listen_type: "single", payload: [listen()] }), store);
  expect(reply).toEqual({ status: "ok" });
  expect(calls.scrobbles).toHaveLength(1);
  expect(calls.scrobbles[0]![2]).toBe("lb:navidrome");
});

test("local scrobble write failures are surfaced to the relay", async () => {
  const submission = parseSubmission({ listen_type: "single", payload: [listen()] }, { at: AT });
  const { store } = fakeStore();
  store.scrobbleMany = async () => {
    throw new Error("local write failed");
  };
  await expect(writeSubmission(7, submission, "relay", store)).rejects.toThrow("local write failed");
});
