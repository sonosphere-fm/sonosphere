// Keeps the CLA tracking issue up to date and records signatures given as a comment on it.
// Pull request signatures are recorded by contributor-assistant/github-action in the same file (see .github/workflows/cla.yml).
// Run by .github/workflows/cla-tracker.yml; needs GITHUB_TOKEN, GITHUB_REPOSITORY and optionally GITHUB_EVENT_PATH.
import { readFileSync } from "node:fs";

export const SIGN_PHRASE = "I have read the CLA Document and I hereby sign the CLA";
export const MARKER = "<!-- cla-tracker -->";
export const PUSH_MARKER = "<!-- cla-push -->";
export const SIGNATURES_BRANCH = "cla-signatures";
export const SIGNATURES_PATH = "signatures/version1/cla.json";
export const ALLOWLIST = ["sonosphere-bot"];

export type Signature = {
  name: string;
  id: number;
  comment_id: number;
  created_at: string;
  repoId: number;
  pullRequestNo: number;
};
export type Person = { login: string; id: number };

export const isBot = (login: string, type?: string) =>
  type === "Bot" || login.endsWith("[bot]") || ALLOWLIST.includes(login.toLowerCase());

export const isSignComment = (body: string) => body.trim() === SIGN_PHRASE;

export function parseSignatures(text: string | null): { signedContributors: Signature[] } {
  if (!text) return { signedContributors: [] };
  const parsed = JSON.parse(text) as { signedContributors?: Signature[] };
  return { signedContributors: parsed.signedContributors ?? [] };
}

export function split(people: Person[], signed: Signature[]) {
  const signedIds = new Set(signed.map((s) => s.id));
  return {
    signed: people.filter((p) => signedIds.has(p.id)),
    unsigned: people.filter((p) => !signedIds.has(p.id)),
  };
}

export function issueBody(people: Person[], signed: Signature[], repo: string) {
  const { signed: done, unsigned } = split(people, signed);
  const line = (p: Person) => `- @${p.login}`;
  return [
    MARKER,
    "Everyone who has contributed code to Sonosphere is asked to sign the [Contributor License Agreement](" +
      `https://github.com/${repo}/blob/main/CLA.md). Pull requests from people who have not signed are blocked until they do.`,
    "",
    "**To sign, comment exactly this on this issue:**",
    "",
    "```",
    SIGN_PHRASE,
    "```",
    "",
    "The comment is your signature. It is recorded with your GitHub username, your numeric GitHub id and the time. " +
      "You can also sign on your next pull request, where the bot asks the same thing.",
    "",
    `## Not signed yet (${unsigned.length})`,
    "",
    ...(unsigned.length ? unsigned.map(line) : ["Everyone has signed."]),
    "",
    `## Signed (${done.length})`,
    "",
    ...(done.length ? done.map(line) : ["No one yet."]),
    "",
    `Contributors are the accounts GitHub lists for this repository, without bots. This list updates when someone signs and once a week.`,
  ].join("\n");
}

export type PushedCommit = {
  sha: string;
  author: { login: string; id: number; type?: string } | null;
  commit: { author: { name: string; email: string } };
};

// Commits on main whose author has not signed and is not exempt. An author GitHub cannot match to an account
// is reported too, because nothing can show they signed.
export function unsignedCommits(commits: PushedCommit[], signed: Signature[]) {
  const signedIds = new Set(signed.map((s) => s.id));
  return commits.filter((c) => {
    if (!c.author) return true;
    return !isBot(c.author.login, c.author.type) && !signedIds.has(c.author.id);
  });
}

export function commitComment(c: PushedCommit, repo: string) {
  const how = `Sign by replying to this comment with \`${SIGN_PHRASE}\`. You can also comment it on the [CLA tracking issue](https://github.com/${repo}/issues?q=is%3Aissue+${encodeURIComponent("Contributor License Agreement")}) or on your next pull request. The agreement is in [CLA.md](https://github.com/${repo}/blob/main/CLA.md).`;
  if (!c.author) {
    return `${PUSH_MARKER}\nThis commit was pushed to main by ${c.commit.author.name} <${c.commit.author.email}>, which is not linked to a GitHub account, so it cannot be matched to a signed Contributor License Agreement. ${how}`;
  }
  return `${PUSH_MARKER}\n@${c.author.login} this commit was pushed straight to main, but you have not signed the Contributor License Agreement yet. ${how}`;
}

export function addSignature(
  file: { signedContributors: Signature[] },
  person: Person,
  commentId: number,
  at: string,
  repoId: number,
  issue: number
) {
  if (file.signedContributors.some((s) => s.id === person.id)) return false;
  file.signedContributors.push({
    name: person.login,
    id: person.id,
    comment_id: commentId,
    created_at: at,
    repoId,
    pullRequestNo: issue,
  });
  return true;
}

const token = () => process.env.GITHUB_TOKEN ?? "";
const repo = () => process.env.GITHUB_REPOSITORY ?? "";

async function api<T>(path: string, init: RequestInit & { ok?: number[] } = {}): Promise<{ status: number; data: T }> {
  const response = await fetch(`https://api.github.com/repos/${repo()}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token()}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "Content-Type": "application/json",
      ...init.headers,
    },
  });
  if (!response.ok && !init.ok?.includes(response.status)) {
    throw new Error(`${init.method ?? "GET"} ${path}: HTTP ${response.status} ${await response.text()}`);
  }
  return {
    status: response.status,
    data: (response.status === 204 ? null : await response.json().catch(() => null)) as T,
  };
}

async function contributors(): Promise<Person[]> {
  const people: Person[] = [];
  for (let page = 1; ; page++) {
    const { data } = await api<{ login: string; id: number; type: string }[]>(
      `/contributors?per_page=100&page=${page}`
    );
    if (!data?.length) break;
    people.push(...data.filter((c) => !isBot(c.login, c.type)).map(({ login, id }) => ({ login, id })));
    if (data.length < 100) break;
  }
  return people;
}

async function ensureBranch() {
  const found = await api(`/git/ref/heads/${SIGNATURES_BRANCH}`, { ok: [404] });
  if (found.status !== 404) return;
  const { data: info } = await api<{ default_branch: string }>("");
  const { data: base } = await api<{ object: { sha: string } }>(`/git/ref/heads/${info.default_branch}`);
  await api("/git/refs", {
    method: "POST",
    body: JSON.stringify({ ref: `refs/heads/${SIGNATURES_BRANCH}`, sha: base.object.sha }),
  });
}

async function readSignatures() {
  const found = await api<{ content: string; sha: string }>(`/contents/${SIGNATURES_PATH}?ref=${SIGNATURES_BRANCH}`, {
    ok: [404],
  });
  if (found.status === 404) return { file: parseSignatures(null), sha: undefined as string | undefined };
  return {
    file: parseSignatures(Buffer.from(found.data.content, "base64").toString("utf8")),
    sha: found.data.sha,
  };
}

async function writeSignatures(file: unknown, sha: string | undefined, message: string) {
  await api(`/contents/${SIGNATURES_PATH}`, {
    method: "PUT",
    body: JSON.stringify({
      message,
      branch: SIGNATURES_BRANCH,
      sha,
      content: Buffer.from(JSON.stringify(file, null, 2)).toString("base64"),
    }),
  });
}

async function findTracker() {
  const { data } = await api<{ number: number; body: string | null; pull_request?: unknown }[]>(
    "/issues?state=open&per_page=100"
  );
  return data.find((i) => !i.pull_request && i.body?.startsWith(MARKER));
}

async function checkPush() {
  const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH ?? "", "utf8")) as {
    before: string;
    after: string;
  };
  const fresh = /^0+$/.test(event.before);
  const commits = fresh
    ? [(await api<PushedCommit>(`/commits/${event.after}`)).data]
    : (await api<{ commits: PushedCommit[] }>(`/compare/${event.before}...${event.after}`)).data.commits;
  await ensureBranch();
  const { file } = await readSignatures();
  const unsigned = unsignedCommits(commits, file.signedContributors);
  for (const c of unsigned) {
    const existing = await api<{ body: string }[]>(`/commits/${c.sha}/comments?per_page=100`);
    if (existing.data.some((comment) => comment.body.startsWith(PUSH_MARKER))) continue;
    await api(`/commits/${c.sha}/comments`, {
      method: "POST",
      body: JSON.stringify({ body: commitComment(c, repo()) }),
    });
    console.log(`Commented on ${c.sha} by ${c.author?.login ?? c.commit.author.email}`);
  }
  console.log(`${commits.length} commits checked, ${unsigned.length} without a signed agreement.`);
}

async function main() {
  const mode = process.argv[2] ?? "refresh";
  if (mode === "push") return checkPush();
  const event = process.env.GITHUB_EVENT_PATH ? JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, "utf8")) : {};
  await ensureBranch();
  const people = await contributors();
  let { file, sha } = await readSignatures();
  let tracker = await findTracker();

  if (event.comment && tracker && event.issue?.number === tracker.number && isSignComment(event.comment.body)) {
    const commenter = event.comment.user as { login: string; id: number; type: string };
    const known = people.some((p) => p.id === commenter.id);
    if (
      known &&
      addSignature(file, commenter, event.comment.id, event.comment.created_at, event.repository.id, tracker.number)
    ) {
      await writeSignatures(file, sha, `@${commenter.login} has signed the CLA in ${repo()}#${tracker.number}`);
      ({ file, sha } = await readSignatures());
      await api(`/issues/comments/${event.comment.id}/reactions`, {
        method: "POST",
        body: JSON.stringify({ content: "+1" }),
      });
    } else if (!known) {
      await api(`/issues/${tracker.number}/comments`, {
        method: "POST",
        body: JSON.stringify({
          body: `@${commenter.login} thanks, but you have not contributed code yet, so there is nothing to sign. When you open your first pull request, the bot will ask you to sign there.`,
        }),
      });
    }
  }

  if (event.comment?.commit_id && !event.issue && isSignComment(event.comment.body)) {
    const commenter = event.comment.user as { login: string; id: number; type: string };
    const { data: pushed } = await api<PushedCommit>(`/commits/${event.comment.commit_id}`);
    const eligible =
      !isBot(commenter.login, commenter.type) &&
      (pushed.author?.id === commenter.id || people.some((p) => p.id === commenter.id));
    if (eligible && addSignature(file, commenter, event.comment.id, event.comment.created_at, event.repository.id, 0)) {
      await writeSignatures(
        file,
        sha,
        `@${commenter.login} has signed the CLA on commit ${String(event.comment.commit_id).slice(0, 8)} in ${repo()}`
      );
      ({ file, sha } = await readSignatures());
      await api(`/comments/${event.comment.id}/reactions`, { method: "POST", body: JSON.stringify({ content: "+1" }) });
    }
  }

  const body = issueBody(people, file.signedContributors, repo());
  if (!tracker) {
    if (mode !== "open") {
      console.log("No tracking issue is open; run the workflow with open=true to create one.");
      return;
    }
    const { data } = await api<{ number: number }>("/issues", {
      method: "POST",
      body: JSON.stringify({ title: "Sign the Contributor License Agreement", body }),
    });
    console.log(`Opened #${data.number}`);
    return;
  }
  await api(`/issues/${tracker.number}`, { method: "PATCH", body: JSON.stringify({ body }) });

  if (mode === "remind") {
    const { unsigned } = split(people, file.signedContributors);
    if (unsigned.length) {
      await api(`/issues/${tracker.number}/comments`, {
        method: "POST",
        body: JSON.stringify({
          body: `Reminder: ${unsigned.map((p) => `@${p.login}`).join(" ")} please sign the CLA by commenting the phrase in the description above.`,
        }),
      });
    }
  }
}

if (import.meta.main) await main();
