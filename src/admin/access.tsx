import { useState, type FormEvent } from "react";
import { Suspense } from "../suspense";
import { api, invalidateMatching, qs, useApi, userUrl } from "../lib";
import { Link } from "react-router-dom";
import { Spinner } from "../icons";
import { Button, Input, Select, useConfirm } from "../kit";
import { Async, Section, useAction } from "../ui/base";
import { t } from "./i18n";
import { permissionLabel } from "./permission-labels";
import { AccessProvenance } from "./access-provenance";
import {
  CONTRIBUTION_LIMITS,
  CONTRIBUTION_LIMIT_KEYS,
  resolveAccess,
  rolePermissions,
  type AccessOverview,
  type AccessRole,
  type ContributionLimit,
  type Permission,
  type RoleImpact,
  type RoleMembers,
  type UserAccess,
} from "../../shared/access";

const GROUPS: [Parameters<typeof t>[0], Permission[]][] = [
  [
    "admin.accessGroupStaff",
    [
      "staff.access",
      "dashboard.read",
      "audit.read",
      "notes.manage",
      "catalogue.manage",
      "changelog.manage",
      "cosmetics.manage",
      "labels.manage",
      "settings.manage",
      "database.manage",
      "access.manage",
    ],
  ],
  [
    "admin.accessGroupModeration",
    ["reports.read", "reports.manage", "content.read", "content.manage", "messages.moderate", "messages.transcripts"],
  ],
  [
    "admin.accessGroupAccounts",
    [
      "users.read",
      "users.private.read",
      "users.suspend",
      "users.probation",
      "users.ban",
      "users.verify",
      "users.sessions",
      "users.rename",
      "users.delete",
      "users.impersonate",
    ],
  ],
  [
    "admin.accessGroupMembers",
    [
      "listening.write",
      "shouts.publish",
      "journals.publish",
      "playlists.manage",
      "events.manage",
      "messages.send",
      "wiki.edit",
      "tags.manage",
      "tags.higherLimit",
      "images.upload",
      "images.higherLimit",
      "images.largerUpload",
    ],
  ],
];

const LIMIT_LABELS = {
  tagLimit: "admin.accessTagLimit",
  imageLimit: "admin.accessImageLimit",
  imageUploadMb: "admin.accessImageUploadMb",
} as const satisfies Record<ContributionLimit, Parameters<typeof t>[0]>;

const limitFor = (permission: Permission) =>
  CONTRIBUTION_LIMIT_KEYS.find((key) => CONTRIBUTION_LIMITS[key].permission === permission);

const ACCESS_HEADING = "m-0 font-(family-name:--font-site-display) tracking-[-0.025em] [line-height:1.15]";
const ACCESS_FIELDS = "access-fields grid min-w-0 gap-[1.5rem] m-0 p-0 [border:0]";
const ACCESS_GROUP = "access-group grid min-w-0 gap-[0.6rem] m-0 p-0 [border:0]";
const ACCESS_LEGEND = "mb-[0.6rem] p-0 [font-weight:700]";
const ACCESS_CHIPS = "access-chips flex flex-wrap gap-[0.5rem]";
const ACCESS_CHIP =
  "check access-chip items-center gap-[0.45rem] p-[0.4rem_0.75rem] [border:1px_solid_var(--line)] cursor-pointer has-[input:checked]:[border-color:var(--sun)] has-[input:checked]:[background:color-mix(in_srgb,var(--sun)_12%,transparent)]";
const ACCESS_ACTIONS = "access-actions flex flex-wrap gap-[0.75rem]";
const ACCESS_LIST = "grid m-0 p-0 list-none";
const ROLE_FIELD = "grid min-w-0 max-w-[22rem] flex-[1_1_14rem] gap-[0.3rem] font-semibold";

export function AccessSettings() {
  const q = useApi<AccessOverview>("/admin/access");
  const [name, setName] = useState("");
  const act = useAction({ immediate: true });
  const create = (event: FormEvent) => {
    event.preventDefault();
    act.run(async () => {
      await api("/admin/access/roles", { body: { name } });
      setName("");
      q.reload();
    });
  };
  return (
    <Async q={q}>
      {(data) => (
        <div className="access-workspace grid max-w-[60rem] gap-[2.5rem]">
          <header className="access-header">
            <h2 className={`${ACCESS_HEADING} text-[clamp(1.75rem,4vw,2.5rem)]`}>{t("admin.accessTitle")}</h2>
            <p className="m-[0.5rem_0_0] max-w-[62ch] text-site-muted">{t("admin.accessIntro")}</p>
          </header>
          <section className="access-section grid min-w-0 gap-[1rem]" aria-labelledby="access-role-heading">
            <h3 className={`${ACCESS_HEADING} text-[1.375rem]`} id="access-role-heading">
              {t("admin.accessRoleDirectory")}
            </h3>
            <div className="access-role-list grid gap-[0.5rem]">
              {data.roles.map((role) => (
                <details className="access-role [border:1px_solid_var(--line)] [background:var(--card)]" key={role.id}>
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-[1rem] p-[0.85rem_1rem] [&:hover]:[background:var(--panel)] focus-visible:[outline:2px_solid_var(--link)] focus-visible:outline-offset-[-2px] [details[open]>&]:[border-bottom:1px_solid_var(--line)] [&::-webkit-details-marker]:hidden">
                    <h4 className="m-0 text-site-ink text-[1.05rem] [font-weight:700] [letter-spacing:0] normal-case">
                      {role.name}
                    </h4>
                    <span className="access-role-meta text-site-muted text-[0.85rem]">
                      {t(role.system ? "admin.accessBuiltInRole" : "admin.accessCustomRole")}
                    </span>
                  </summary>
                  <RoleEditor key={JSON.stringify(role)} role={role} data={data} reload={q.reload} />
                </details>
              ))}
            </div>
            <form
              className="access-inline-form flex flex-wrap [align-items:end] gap-[0.75rem] [&>:not(label,button)]:basis-full"
              onSubmit={create}
            >
              <label className={ROLE_FIELD}>
                {t("admin.accessNewRole")}
                <Input
                  aria-label={t("admin.accessNewRole")}
                  disabled={act.busy}
                  required
                  maxLength={80}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
              <Button kind="btn ghost" type="submit" disabled={act.busy || !name.trim()}>
                {t("admin.accessCreate")}
              </Button>
              {act.note}
            </form>
          </section>
        </div>
      )}
    </Async>
  );
}

function RoleMemberList({ role }: { role: AccessRole }) {
  const [shown, setShown] = useState(false);
  if (role.system === "default") return <p className="muted small">{t("admin.accessDefaultMembers")}</p>;
  return (
    <div className="access-members grid justify-items-start gap-[0.5rem] pt-[1rem] [border-top:1px_solid_var(--line)]">
      <Button type="button" kind="small" aria-expanded={shown} onClick={() => setShown(!shown)}>
        {t(shown ? "admin.accessHideMembers" : "admin.accessViewMembers")}
      </Button>
      {shown && (
        <Suspense fallback={<Spinner />}>
          <RoleMemberPage role={role} />
        </Suspense>
      )}
    </div>
  );
}

function RoleMemberPage({ role }: { role: AccessRole }) {
  const [page, setPage] = useState(1);
  const q = useApi<RoleMembers>(`/admin/access/roles/${role.id}/members${qs({ page })}`);
  return (
    <Async q={q}>
      {({ items, hasMore }) => (
        <>
          {items.length ? (
            <ul
              className={`${ACCESS_LIST} access-member-list w-full grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-[0.25rem_1rem]`}
            >
              {items.map((user) => (
                <li key={user.id}>
                  <Link to={userUrl(user.username)}>{user.username}</Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">{t("admin.accessNoMembers")}</p>
          )}
          {(page > 1 || hasMore) && (
            <div className="row">
              <Button type="button" kind="small" disabled={page === 1 || q.loading} onClick={() => setPage(page - 1)}>
                {t("admin.accessPreviousMembers")}
              </Button>
              <Button type="button" kind="small" disabled={!hasMore || q.loading} onClick={() => setPage(page + 1)}>
                {t("admin.accessNextMembers")}
              </Button>
            </div>
          )}
        </>
      )}
    </Async>
  );
}

function RoleEditor({ role, data, reload }: { role: AccessRole; data: AccessOverview; reload: () => void }) {
  const [name, setName] = useState(role.name);
  const [permissions, setPermissions] = useState(role.permissions);
  const [inherits, setInherits] = useState(role.inherits);
  const [badge, setBadge] = useState(role.badgeId?.toString() ?? "");
  const [limits, setLimits] = useState(
    Object.fromEntries(CONTRIBUTION_LIMIT_KEYS.map((key) => [key, role[key]?.toString() ?? ""])) as Record<
      ContributionLimit,
      string
    >
  );
  const act = useAction({ immediate: true });
  const confirm = useConfirm();
  const url = `/admin/access/roles/${role.id}`;
  const parents = role.system === "default" ? [] : data.roles.filter((r) => r.id !== role.id && r.system !== "default");
  const inherited = new Map<Permission, string>();
  for (const parent of parents.filter((r) => inherits.includes(r.id))) {
    for (const permission of rolePermissions(data.roles, parent.id)) {
      if (!inherited.has(permission)) inherited.set(permission, parent.name);
    }
  }
  const body = {
    name,
    permissions,
    inherits,
    ...(data.canEditLimits &&
      Object.fromEntries(CONTRIBUTION_LIMIT_KEYS.map((key) => [key, limits[key] ? Number(limits[key]) : null]))),
  };
  const save = async () => {
    const badgeId = badge ? Number(badge) : null;
    const changes = data.badges && badgeId !== (role.badgeId ?? null) ? { ...body, badgeId } : body;
    await api(url, { method: "PATCH", body: changes });
    invalidateMatching((path) => path === "/user-labels");
    reload();
  };
  const toggle = (permission: Permission, on: boolean) =>
    setPermissions(on ? [...permissions, permission] : permissions.filter((p) => p !== permission));
  return (
    <form
      className="access-editor grid gap-[1.5rem] p-[1.25rem_1rem]"
      onSubmit={(e) => {
        e.preventDefault();
        act.run(async () => {
          const impact = await api<RoleImpact>(`${url}/preview`, { body });
          if (!impact.added.length && !impact.removed.length) return save();
          const none = t("admin.accessImpactNone");
          confirm.ask({
            title: t("admin.accessSaveRoleTitle", { name }),
            body: t("admin.accessImpactText", {
              added: impact.added.map(permissionLabel).join(", ") || none,
              removed: impact.removed.map(permissionLabel).join(", ") || none,
              users: impact.affectedUsers.toLocaleString(),
            }),
            action: t("admin.accessSaveRole"),
            run: save,
          });
        });
      }}
    >
      <fieldset className={ACCESS_FIELDS} disabled={act.busy}>
        <div className="access-row flex flex-wrap [align-items:start] gap-[0.75rem]">
          <label className={ROLE_FIELD}>
            {t("admin.accessRoleName")}
            <Input
              aria-label={t("admin.accessRoleName")}
              required
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          {data.badges && (
            <label className={ROLE_FIELD}>
              {t("admin.accessRoleBadge")}
              <Select
                label={t("admin.accessRoleBadge")}
                value={badge}
                onChange={setBadge}
                options={[
                  ["", t("admin.accessNoRoleBadge")],
                  ...data.badges.map(({ id, text }): [string, string] => [String(id), text]),
                ]}
              />
            </label>
          )}
        </div>
        {parents.length > 0 && (
          <fieldset className={ACCESS_GROUP}>
            <legend className={ACCESS_LEGEND}>{t("admin.accessIncludes")}</legend>
            <div className={ACCESS_CHIPS}>
              {parents.map((parent) => (
                <label className={ACCESS_CHIP} key={parent.id}>
                  <Input
                    type="checkbox"
                    aria-label={parent.name}
                    checked={inherits.includes(parent.id)}
                    onChange={(e) =>
                      setInherits(
                        e.target.checked ? [...inherits, parent.id] : inherits.filter((id) => id !== parent.id)
                      )
                    }
                  />{" "}
                  <span>{parent.name}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <fieldset className={ACCESS_GROUP}>
          <legend className={ACCESS_LEGEND}>{t("admin.accessPermissions")}</legend>
          <div className="access-groups grid grid-cols-[repeat(auto-fit,minmax(min(100%,17rem),1fr))] gap-[1.5rem_2rem]">
            {GROUPS.map(([heading, group]) => {
              const shown = group.filter((permission) => data.permissions.includes(permission));
              if (!shown.length) return null;
              return (
                <div className="access-perm-group" key={heading}>
                  <h5 className="m-[0_0_0.4rem] text-site-muted text-[0.75rem] [font-weight:700] [letter-spacing:0.08em] uppercase">
                    {t(heading)}
                  </h5>
                  <ul className={ACCESS_LIST}>
                    {shown.map((permission) => {
                      const from = inherited.get(permission);
                      const limit = data.canEditLimits ? limitFor(permission) : undefined;
                      const own = permissions.includes(permission);
                      return (
                        <li
                          key={permission}
                          className="access-perm flex flex-wrap items-center gap-[0.2rem_0.6rem] p-[0.3rem_0]"
                        >
                          <label className="check flex items-center gap-[0.5rem] cursor-pointer has-[input:disabled]:text-site-muted has-[input:disabled]:cursor-default">
                            <Input
                              type="checkbox"
                              aria-label={permissionLabel(permission)}
                              checked={own || !!from}
                              disabled={!own && !!from}
                              onChange={(e) => toggle(permission, e.target.checked)}
                            />{" "}
                            <span>{permissionLabel(permission)}</span>
                          </label>
                          {!own && from && (
                            <small className="text-site-muted">{t("admin.accessFromRole", { role: from })}</small>
                          )}
                          {limit && own && (
                            <Input
                              type="number"
                              className="access-limit w-[6rem]"
                              aria-label={t(LIMIT_LABELS[limit])}
                              title={t(LIMIT_LABELS[limit])}
                              min={CONTRIBUTION_LIMITS[limit].standard}
                              max={CONTRIBUTION_LIMITS[limit].max}
                              placeholder={String(CONTRIBUTION_LIMITS[limit].standard)}
                              value={limits[limit]}
                              onChange={(e) => setLimits({ ...limits, [limit]: e.target.value })}
                            />
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
          </div>
        </fieldset>
        <div className={ACCESS_ACTIONS}>
          <Button type="submit" kind="btn" loading={act.busy} disabled={act.busy || !name.trim()}>
            {t("admin.accessSaveRole")}
          </Button>
          {!role.system && (
            <Button
              type="button"
              kind="btn danger"
              onClick={() =>
                confirm.ask({
                  title: t("admin.accessDelete"),
                  action: t("admin.accessDelete"),
                  danger: true,
                  run: async () => {
                    await api(url, { method: "DELETE" });
                    invalidateMatching((path) => path === "/user-labels");
                    reload();
                  },
                })
              }
            >
              {t("admin.accessDelete")}
            </Button>
          )}
        </div>
      </fieldset>
      {act.note}
      <RoleMemberList role={role} />
      {confirm.dialog}
    </form>
  );
}

export function UserAccessSection({ username }: { username: string }) {
  const overview = useApi<AccessOverview>("/admin/access");
  const q = useApi<UserAccess>(`/admin/access/users/${encodeURIComponent(username)}`);
  return (
    <Section title={t("admin.accessTitle")}>
      <Async q={overview}>
        {(data) => (
          <Async q={q}>
            {(user) => <UserForm key={JSON.stringify(user)} user={user} data={data} reload={q.reload} />}
          </Async>
        )}
      </Async>
    </Section>
  );
}

function UserForm({ user, data, reload }: { user: UserAccess; data: AccessOverview; reload: () => void }) {
  const [roles, setRoles] = useState(user.roles);
  const [overrides, setOverrides] = useState(user.overrides);
  const act = useAction({ immediate: true });
  const locked = user.owner || act.busy;
  const effective = resolveAccess(data.roles, roles, [], user.owner).permissions;
  const addable = data.permissions.filter((permission) => !overrides.some((o) => o.permission === permission));
  return (
    <form
      className="access-editor access-user-editor grid gap-[1.5rem] p-0"
      onSubmit={(e) => {
        e.preventDefault();
        act.run(async () => {
          await api(`/admin/access/users/${encodeURIComponent(user.username)}`, {
            method: "PATCH",
            body: { roles, overrides },
          });
          invalidateMatching((path) => path === "/user-labels" || /^\/admin\/access\/roles\/\d+\/members\?/.test(path));
          reload();
        });
      }}
    >
      {user.owner && <p className="muted">{t("admin.accessOwner")}</p>}
      <fieldset className={ACCESS_FIELDS} disabled={locked}>
        <fieldset className={ACCESS_GROUP}>
          <legend className={ACCESS_LEGEND}>{t("admin.accessRoles")}</legend>
          <div className={ACCESS_CHIPS}>
            {data.roles
              .filter((r) => r.system !== "default")
              .map((role) => (
                <label className={ACCESS_CHIP} key={role.id}>
                  <Input
                    type="checkbox"
                    aria-label={role.name}
                    checked={roles.includes(role.id)}
                    onChange={(e) =>
                      setRoles(e.target.checked ? [...roles, role.id] : roles.filter((id) => id !== role.id))
                    }
                  />{" "}
                  <span>{role.name}</span>
                </label>
              ))}
          </div>
        </fieldset>
        <fieldset className={ACCESS_GROUP}>
          <legend className={ACCESS_LEGEND}>{t("admin.accessExceptions")}</legend>
          <p className="muted small m-0">{t("admin.accessExceptionsHelp")}</p>
          {overrides.length > 0 && (
            <ul className={`${ACCESS_LIST} access-exceptions gap-[0.5rem]`}>
              {overrides.map(({ permission, allow }) => (
                <li key={permission} className="flex flex-wrap items-center gap-[0.5rem_0.75rem]">
                  <span className="flex-[1_1_14rem]">{permissionLabel(permission)}</span>
                  <Select
                    label={permissionLabel(permission)}
                    disabled={locked}
                    value={allow ? "allow" : "deny"}
                    onChange={(value) =>
                      setOverrides(
                        overrides.map((o) =>
                          o.permission === permission ? { permission, allow: value === "allow" } : o
                        )
                      )
                    }
                    options={[
                      ["allow", t("admin.accessAllow")],
                      ["deny", t("admin.accessDeny")],
                    ]}
                  />
                  <Button
                    type="button"
                    kind="small"
                    disabled={locked}
                    onClick={() => setOverrides(overrides.filter((o) => o.permission !== permission))}
                  >
                    {t("admin.accessRemoveException")}
                  </Button>
                </li>
              ))}
            </ul>
          )}
          {addable.length > 0 && (
            <div className="access-add-exception max-w-[22rem]">
              <Select
                label={t("admin.accessAddException")}
                disabled={locked}
                value=""
                onChange={(value) => {
                  const permission = value as Permission;
                  setOverrides([...overrides, { permission, allow: !effective.includes(permission) }]);
                }}
                options={[
                  ["", t("admin.accessAddException")],
                  ...addable.map((permission): [string, string] => [permission, permissionLabel(permission)]),
                ]}
              />
            </div>
          )}
        </fieldset>
        <div className={ACCESS_ACTIONS}>
          <Button type="submit" kind="btn" loading={act.busy} disabled={locked}>
            {t("admin.accessSave")}
          </Button>
        </div>
      </fieldset>
      {act.note}
      <details className="access-effective">
        <summary className="text-site-link cursor-pointer">{t("admin.accessShowEffective")}</summary>
        <AccessProvenance roles={data.roles} assigned={roles} overrides={overrides} owner={user.owner} />
      </details>
    </form>
  );
}
