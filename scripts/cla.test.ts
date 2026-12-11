import { expect, test } from "bun:test";
import {
  addSignature,
  commitComment,
  isBot,
  isSignComment,
  issueBody,
  MARKER,
  parseSignatures,
  PUSH_MARKER,
  SIGN_PHRASE,
  split,
  unsignedCommits,
} from "./cla";

const people = [
  { login: "ada", id: 1 },
  { login: "grace", id: 2 },
  { login: "linus", id: 3 },
];

test("only the exact sentence counts as a signature", () => {
  expect(isSignComment(SIGN_PHRASE)).toBe(true);
  expect(isSignComment(`  ${SIGN_PHRASE}\n`)).toBe(true);
  expect(isSignComment(`${SIGN_PHRASE}, but not really`)).toBe(false);
  expect(isSignComment("I agree")).toBe(false);
});

test("bots never have to sign", () => {
  expect(isBot("dependabot[bot]")).toBe(true);
  expect(isBot("someone", "Bot")).toBe(true);
  expect(isBot("Sonosphere-Bot")).toBe(true);
  expect(isBot("ada")).toBe(false);
});

test("signatures use the same file format as the pull request bot and match by id", () => {
  const file = parseSignatures(null);
  expect(file).toEqual({ signedContributors: [] });
  expect(addSignature(file, people[0]!, 10, "2026-12-12T00:00:00Z", 99, 5)).toBe(true);
  expect(file.signedContributors[0]).toEqual({
    name: "ada",
    id: 1,
    comment_id: 10,
    created_at: "2026-12-12T00:00:00Z",
    repoId: 99,
    pullRequestNo: 5,
  });
  expect(addSignature(file, { login: "ada-renamed", id: 1 }, 11, "later", 99, 5)).toBe(false);
  expect(file.signedContributors).toHaveLength(1);
  expect(parseSignatures(JSON.stringify(file)).signedContributors).toHaveLength(1);
});

test("people are split into signed and unsigned by id", () => {
  const file = parseSignatures(null);
  addSignature(file, { login: "grace-old-name", id: 2 }, 1, "t", 1, 1);
  const { signed, unsigned } = split(people, file.signedContributors);
  expect(signed.map((p) => p.login)).toEqual(["grace"]);
  expect(unsigned.map((p) => p.login)).toEqual(["ada", "linus"]);
});

test("the issue lists both groups, pings the unsigned and says how to sign", () => {
  const file = parseSignatures(null);
  addSignature(file, people[1]!, 1, "t", 1, 1);
  const body = issueBody(people, file.signedContributors, "sonosphere-fm/sonosphere");
  expect(body.startsWith(MARKER)).toBe(true);
  expect(body).toContain(SIGN_PHRASE);
  expect(body).toContain("## Not signed yet (2)");
  expect(body).toContain("- @ada");
  expect(body).toContain("- @linus");
  expect(body).toContain("## Signed (1)");
  expect(body.split("## Signed (1)")[1]).toContain("- @grace");
  expect(body).toContain("https://github.com/sonosphere-fm/sonosphere/blob/main/CLA.md");
});

test("an empty list reads sensibly", () => {
  expect(issueBody([], [], "o/r")).toContain("Everyone has signed.");
  expect(issueBody(people, [], "o/r")).toContain("No one yet.");
});

const commit = (sha: string, author: { login: string; id: number; type?: string } | null) => ({
  sha,
  author,
  commit: { author: { name: "Nobody", email: "nobody@example.test" } },
});

test("pushed commits are flagged unless the author signed or is a bot", () => {
  const file = parseSignatures(null);
  addSignature(file, people[0]!, 1, "t", 1, 1);
  const flagged = unsignedCommits(
    [
      commit("a", people[0]!),
      commit("b", people[1]!),
      commit("c", { login: "dependabot[bot]", id: 9, type: "Bot" }),
      commit("d", null),
    ],
    file.signedContributors
  );
  expect(flagged.map((c) => c.sha)).toEqual(["b", "d"]);
});

test("the commit comment pings the author, or explains an unlinked email", () => {
  const named = commitComment(commit("b", people[1]!), "sonosphere-fm/sonosphere");
  expect(named.startsWith(PUSH_MARKER)).toBe(true);
  expect(named).toContain("@grace");
  expect(named).toContain(SIGN_PHRASE);
  expect(named).toContain("replying to this comment");
  const unknown = commitComment(commit("d", null), "sonosphere-fm/sonosphere");
  expect(unknown).not.toMatch(/(^|\s)@\w/);
  expect(unknown).toContain("nobody@example.test");
});
