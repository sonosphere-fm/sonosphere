import { explainAccess, type AccessRole, type PermissionOverride } from "../../shared/access";
import { t } from "./i18n";
import { permissionLabel } from "./permission-labels";

export function AccessProvenance({
  roles,
  assigned,
  overrides,
  owner,
}: {
  roles: AccessRole[];
  assigned: number[];
  overrides: PermissionOverride[];
  owner: boolean;
}) {
  const decisions = explainAccess(roles, assigned, overrides, owner).filter(
    ({ allowed, override }) => allowed || override !== undefined
  );
  return (
    <section aria-label={t("admin.accessEffective")}>
      <p className="muted small">{t("admin.accessProvenancePreview")}</p>
      <ul className="access-provenance-grid grid grid-cols-[repeat(auto-fill,minmax(min(100%,16rem),1fr))] gap-[0.75rem_1.5rem] m-[0.75rem_0_0] p-0 list-none">
        {decisions.map(({ permission, allowed, owner, override, grants }) => (
          <li key={permission} className="grid gap-[0.1rem] text-[0.9rem]">
            <strong>{permissionLabel(permission)}</strong>
            <span className="text-site-muted">{t(allowed ? "admin.accessGranted" : "admin.accessNotGranted")}</span>
            {owner && <span className="text-site-muted">{t("admin.accessOwnerGrant")}</span>}
            {override !== undefined && (
              <span className="text-site-muted">
                {t(override ? "admin.accessOverrideAllow" : "admin.accessOverrideDeny")}
              </span>
            )}
            {grants.map(({ kind, path }) => (
              <span className="text-site-muted" key={`${kind}:${path[0].id}:${path.at(-1)?.id}`}>
                {t(kind === "default" ? "admin.accessDefaultSource" : "admin.accessAssignedSource", {
                  path: path.map((role) => role.name).join(t("admin.accessInheritanceSeparator")),
                })}
              </span>
            ))}
            {!owner && override === undefined && !grants.length && (
              <span className="text-site-muted">{t("admin.accessNoGrant")}</span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
