import { lazy } from "react";
import { Suspense } from "../suspense";
import { hasFlag } from "country-flag-icons";
import { countryCode } from "../../shared/countries";

const Flag = lazy(() => import("./flag").then((m) => ({ default: m.Flag })));

export function CountryLabel({ country, label = country }: { country: string; label?: string }) {
  const code = countryCode(country) ?? country.trim().toUpperCase();
  if (!hasFlag(code)) return label;
  return (
    <>
      <span className="country-flag inline-block w-[21px] h-[14px] me-[0.35em] align-[-0.15em]" aria-hidden="true">
        <Suspense fallback={null}>
          <Flag code={code} />
        </Suspense>
      </span>
      {label}
    </>
  );
}
