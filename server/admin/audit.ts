import { Router } from "../http";
import { staff } from "../guards";
import { paging } from "./common";
import * as repo from "./audit.repo";
import type { AuditList } from "../../shared/admin-content";

export const router = new Router({ jsonOnly: true });

router.get<AuditList>("/api/admin/audit", async (c) => {
  staff(c, "audit.read");
  const pg = paging(c.q, 50);
  const text = (name: string) => (c.q.get(name) || "").trim();
  const filter: repo.AuditFilter = {
    actor: text("actor"),
    action: text("action"),
    subject: text("user"),
    term: text("q"),
    automatic: c.q.get("automatic") === "1",
  };
  const [{ items, total }, actors, actions] = await Promise.all([
    repo.entries(filter, pg),
    repo.actors(),
    repo.actions(),
  ]);
  return { items, ...pg, total, actors, actions };
});
