import { scrobbleMany, setNowPlaying } from "../listening/service";
import { verifyRecordingMbids } from "./repo";
import type { SubmissionStore } from "./submissions";

export const submissionStore: SubmissionStore = {
  setNowPlaying,
  scrobbleMany,
  verifyRecordingMbids,
};
