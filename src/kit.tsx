import {
  isValidElement,
  useMemo,
  useState,
  type AnchorHTMLAttributes,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type Ref,
  type TextareaHTMLAttributes,
} from "react";
import { Link as RouterLink } from "react-router-dom";
import { Button as AButton } from "@astryxdesign/core/Button";
import { TextInput, type TextInputProps, type TextInputType } from "@astryxdesign/core/TextInput";
import { TextArea, type TextAreaProps } from "@astryxdesign/core/TextArea";
import { CheckboxInput } from "@astryxdesign/core/CheckboxInput";
import { Selector, SelectorOption, type SelectorOptionData } from "@astryxdesign/core/Selector";
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog";
import { Pagination } from "@astryxdesign/core/Pagination";
import { XCircleIcon, SearchIcon } from "./icons";
import { t } from "./i18n";

const SERVER_PATHS = /^(https?:|\/api\/|\/discord$)/;

export const isServerLink = (href: string) => SERVER_PATHS.test(href);

/** Lets Astryx links navigate through the router instead of reloading. */
export const RouteLink = ({ href, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement>) => {
  if (isServerLink(href || "")) return <a href={href} {...rest} />;
  return <RouterLink to={href || ""} {...rest} />;
};

const textOf = (n: ReactNode): string => {
  if (typeof n === "string" || typeof n === "number") return String(n);
  if (Array.isArray(n)) return n.map(textOf).join("");
  if (isValidElement<{ children?: ReactNode }>(n)) return textOf(n.props.children);
  return "";
};

type ButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className"> & {
  kind?: string;
  href?: string;
  download?: boolean;
  loading?: boolean;
};

const loadingButtonClass =
  "[&:where(:has(.astryx-spinner))]:relative aria-busy:cursor-progress [&_.astryx-spinner]:hidden! " +
  "[&:has(.astryx-spinner)>span[aria-hidden=true]:not(:first-child)]:invisible " +
  "[&>span:first-child:has(.astryx-spinner)]:absolute [&>span:first-child:has(.astryx-spinner)]:inset-0 " +
  "[&>span:first-child:has(.astryx-spinner)]:grid [&>span:first-child:has(.astryx-spinner)]:place-items-center " +
  "[&>span:first-child:has(.astryx-spinner)]:opacity-100 [&>span:first-child:has(.astryx-spinner)]:visible " +
  "[&>span:first-child:has(.astryx-spinner)]:animate-none [&>span:first-child:has(.astryx-spinner)]:after:box-border " +
  "[&>span:first-child:has(.astryx-spinner)]:after:border-solid " +
  "[&>span:first-child:has(.astryx-spinner)]:after:[border-width:2.5px] " +
  "[&>span:first-child:has(.astryx-spinner)]:after:[border-inline-end-color:transparent] " +
  "[&>span:first-child:has(.astryx-spinner)]:after:rounded-[50%] [&>span:first-child:has(.astryx-spinner)]:after:size-[18px] " +
  "[&.play-btn>span:first-child:has(.astryx-spinner)]:after:size-[14px] " +
  "[&.play-btn>span:first-child:has(.astryx-spinner)]:after:[border-width:2px] " +
  "[&>span:first-child:has(.astryx-spinner)]:after:animate-[spin_0.7s_linear_infinite] " +
  "motion-reduce:[&>span:first-child:has(.astryx-spinner)]:after:[animation-duration:1.4s]";

/**
 * kind: "btn" (primary), "btn ghost", "btn danger", plus "small". Anything else is a bare control whose
 * look comes from its own class (love, play-btn, chip...).
 */
export function Button({ kind = "", children, disabled, loading, type, title, href, download, ...rest }: ButtonProps) {
  const k = kind.split(/\s+/).filter(Boolean);
  const solid = k.includes("btn");
  let variant: "ghost" | "secondary" | "destructive" | "primary" = "primary";
  if (!solid) variant = "ghost";
  else if (k.includes("ghost")) variant = "secondary";
  else if (k.includes("danger")) variant = "destructive";
  const extra = k.filter((c) => !["btn", "ghost", "danger", "small"].includes(c));
  const className = [solid ? "" : "bare", ...extra, loadingButtonClass].filter(Boolean).join(" ");
  const ariaLabel = rest["aria-label"];
  const text = useMemo(() => (ariaLabel ? "" : textOf(children).replace(/\s+/g, " ").trim()), [ariaLabel, children]);
  const label = ariaLabel || text || title || t("common.button");
  const link = href ? { href, ...(download ? { download: true } : {}) } : { type: type ?? "submit" };
  // Astryx's props leave out `title`, but it passes extra props on to the <button>
  const dom = { ...rest, title };
  return (
    <AButton
      {...dom}
      {...link}
      label={label}
      variant={variant}
      size={solid && !k.includes("small") ? "md" : "sm"}
      isDisabled={disabled}
      isLoading={loading}
      className={className}
    >
      {children}
    </AButton>
  );
}

const TEXT = new Set(["text", "password", "email", "search", "tel", "url"]);
const isText = (t: string): t is TextInputType => TEXT.has(t);

const controlSurfaceClass =
  "rounded-none border border-[color:var(--control-edge)] bg-site-card " +
  "[box-shadow:inset_0_1px_3px_var(--inset)] focus-within:border-site-accent " +
  "focus-within:[box-shadow:inset_0_1px_3px_var(--inset),0_0_0_3px_color-mix(in_srgb,var(--accent)_22%,transparent)] " +
  "forced-colors:focus-within:[outline:2px_solid_Highlight] " +
  "forced-colors:focus-within:outline-offset-[1px]";

const insetControlClass = `${controlSurfaceClass} focus-within:[outline:0]`;

export const textInputControlClass =
  `${insetControlClass} min-h-[40px] [&_input:focus-visible]:[outline:0] ` +
  "[&_input::placeholder]:text-site-muted [&_input::placeholder]:opacity-100";

const fileInputClass =
  "w-full cursor-pointer bg-site-card p-[6px] file:me-[12px] file:h-[32px] file:cursor-pointer file:[border:0] " +
  "file:bg-[var(--fill)] file:px-[16px] file:py-0 file:[font-family:inherit] file:[line-height:inherit] " +
  "file:text-[13px] file:font-semibold file:tracking-[0.06em] file:text-site-ink file:uppercase " +
  "[&::file-selector-button:hover]:bg-[var(--fill-hover)]";

type InputProps = InputHTMLAttributes<HTMLInputElement> & { ref?: Ref<HTMLInputElement> };

export function Input({
  type = "text",
  value,
  onChange,
  placeholder,
  disabled,
  autoFocus,
  name,
  autoComplete,
  className,
  checked,
  ref,
  required,
  minLength,
  maxLength,
  size,
  autoCapitalize,
  ...rest
}: InputProps) {
  const label = rest["aria-label"] || placeholder || name || t("common.field");
  if (type === "checkbox") {
    return (
      <CheckboxInput
        {...rest}
        label={label}
        isLabelHidden
        value={!!checked}
        onChange={(_, e) => onChange?.(e)}
        isDisabled={disabled}
        isReadOnly={rest.readOnly}
        isRequired={required}
        htmlName={name}
      />
    );
  }
  // dates, numbers and file pickers keep the browser's own control
  if (!isText(type)) {
    return (
      <input
        {...rest}
        ref={ref}
        className={["native-input", type === "file" && fileInputClass, className].filter(Boolean).join(" ")}
        type={type}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        disabled={disabled}
        name={name}
        required={required}
        minLength={minLength}
        maxLength={maxLength}
        size={size}
        autoCapitalize={autoCapitalize}
      />
    );
  }
  // Astryx forwards these native constraints even though TextInputProps does not list them.
  const constraints = { required, minLength, maxLength };
  return (
    <TextInput
      {...constraints}
      {...rest}
      ref={ref}
      type={type}
      label={label}
      isLabelHidden
      value={String(value ?? "")}
      onChange={(_, e) => onChange?.(e)}
      placeholder={placeholder}
      isDisabled={disabled}
      hasAutoFocus={autoFocus}
      autoCapitalize={autoCapitalize as TextInputProps["autoCapitalize"]}
      isReadOnly={rest.readOnly}
      isRequired={required}
      htmlName={name}
      autoComplete={autoComplete}
      containerClassName={`field min-w-0 flex-1 ${className || ""}`}
      controlClassName={textInputControlClass}
    />
  );
}

type SearchFieldProps = {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  autoFocus?: boolean;
  label?: string;
  clearable?: boolean;
};

const searchInputClass =
  "flex h-full [&>div]:flex [&>div]:h-full [&>div]:min-w-0 [&>div]:flex-1 " +
  "[&_.astryx-text-input]:flex [&_.astryx-text-input]:h-full [&_.astryx-text-input]:min-h-0 " +
  "[&_.astryx-text-input]:min-w-0 [&_.astryx-text-input]:flex-1 [&_.astryx-text-input]:rounded-none " +
  "[&_.astryx-text-input]:px-[14px] [&_.astryx-text-input]:py-0 [&_.astryx-text-input]:[outline:0] [&_input]:w-full " +
  "[&_.astryx-text-input.astryx-text-input]:border-0 [&_.astryx-text-input.astryx-text-input]:[background:transparent] " +
  "[&_.astryx-text-input.astryx-text-input]:[box-shadow:none] " +
  "forced-colors:[&_.astryx-text-input:focus-within]:[outline:0]";

const searchButtonClass =
  "search-go inline-flex h-auto w-[48px] flex-none items-center justify-center rounded-none p-0 text-[18px] " +
  "[border-inline-start:1px_solid_var(--line)] [background:var(--card)] text-site-ink-2 " +
  "[&:hover]:[background:var(--panel)] [&:hover]:text-site-ink " +
  "[.profile-theme[data-profile-accent=custom]_&]:text-(color:--profile-text)";

/** Put it inside a <form>. */
export function SearchField({
  value,
  onChange,
  placeholder,
  autoFocus,
  label = t("common.search"),
  clearable,
}: SearchFieldProps) {
  return (
    <div className={`search-field flex h-[46px] w-full items-stretch overflow-hidden ${controlSurfaceClass}`}>
      <Input
        className={searchInputClass}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={label}
        autoFocus={autoFocus}
      />
      {clearable && value && (
        <Button
          kind="search-clear h-auto w-[36px] min-w-0 flex-none rounded-none border-0 p-0 text-site-muted [background:none] [&:hover]:text-site-ink [&:hover]:[background:none]"
          type="button"
          aria-label={t("common.clearSearch")}
          onClick={() => onChange("")}
        >
          <XCircleIcon />
        </Button>
      )}
      <Button kind={searchButtonClass} aria-label={t("common.search")}>
        <SearchIcon />
      </Button>
    </div>
  );
}

export function Textarea({
  value,
  onChange,
  placeholder,
  disabled,
  autoFocus,
  rows,
  maxLength,
  name,
  className,
  autoCapitalize,
  ...rest
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <TextArea
      {...rest}
      label={rest["aria-label"] || placeholder || name || t("common.text")}
      isLabelHidden
      value={String(value ?? "")}
      onChange={(_, e) => onChange?.(e)}
      placeholder={placeholder}
      isDisabled={disabled}
      hasAutoFocus={autoFocus}
      rows={rows}
      autoCapitalize={autoCapitalize as TextAreaProps["autoCapitalize"]}
      isReadOnly={rest.readOnly}
      isRequired={rest.required}
      htmlMaxLength={maxLength}
      htmlName={name}
      containerClassName={`field min-w-0 flex-1 ${className || ""}`}
      controlClassName={`${insetControlClass} [&_textarea:focus-visible]:[outline:0] [&_textarea::placeholder]:text-site-muted [&_textarea::placeholder]:opacity-100`}
    />
  );
}

export function Select({
  label,
  value,
  onChange,
  options,
  disabled,
  render,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: [string, string][];
  disabled?: boolean;
  render?: (value: string, label: string) => ReactNode;
}) {
  const labels = new Map(options);
  const items = options.map(([v, l]) => ({ value: v, label: l }));
  const custom = render
    ? (option: SelectorOptionData) => (
        <SelectorOption layout="inline" label={render(option.value, labels.get(option.value)!)} />
      )
    : undefined;
  return (
    <Selector
      label={label}
      isLabelHidden
      isDisabled={disabled}
      size="sm"
      value={value}
      onChange={onChange}
      options={items}
      renderOption={custom}
      renderValue={custom}
      controlClassName={`${insetControlClass} font-medium [&_:focus-visible]:[outline:0]`}
    />
  );
}

export function Modal({
  title,
  onClose,
  children,
  width = 460,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  width?: number;
}) {
  return (
    <Dialog
      isOpen
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      width={width}
      purpose="form"
      className={
        "rounded-none bg-site-card text-site-ink [--astryx-dialog-padding:24px] [--astryx-dialog-padding-inline:24px] " +
        "[&_.form>p:first-child]:mt-0 [&_:is(h1,h2,h3):focus]:[outline:none] " +
        "[&_.astryx-heading[tabindex='-1']:is(:focus,:focus-visible)]:[outline:none] " +
        "[&_.astryx-button[data-variant=secondary]:not(.bare):is(:not(:disabled,[aria-disabled=true]),[aria-busy=true])]:border-0 " +
        "[&_.astryx-button[data-variant=secondary]:not(.bare):is(:not(:disabled,[aria-disabled=true]),[aria-busy=true])]:bg-(--fill) " +
        "[&_.astryx-button[data-variant=secondary]:not(.bare):is(:not(:disabled,[aria-disabled=true]),[aria-busy=true])]:text-site-ink " +
        "[&_.astryx-button[data-variant=secondary]:hover:not(.bare):is(:not(:disabled,[aria-disabled=true]),[aria-busy=true])]:bg-(--fill-hover)"
      }
    >
      <DialogHeader
        title={title}
        onOpenChange={() => onClose()}
        className={
          "[&>div]:p-0! [&_.astryx-dialog-header]:p-0! [&_.astryx-dialog-header]:[margin:0_0_14px]! " +
          "[&_.astryx-dialog-header]:min-h-0 [&_.astryx-dialog-header]:items-center " +
          "[&_.astryx-dialog-header_:is(h1,h2,h3)]:m-0 [&_.astryx-dialog-header_:is(h1,h2,h3)]:text-[22px] " +
          "[&_.astryx-dialog-header_:is(h1,h2,h3)]:font-bold [&_.astryx-dialog-header_:is(h1,h2,h3)]:leading-[1.2] " +
          "[&_.astryx-dialog-header-end-content]:me-[-8px]"
        }
      />
      <div className="min-h-0 overflow-y-auto overscroll-contain -m-1 p-1">{children}</div>
    </Dialog>
  );
}

type Ask = { title: string; body?: ReactNode; action: string; danger?: boolean; run: () => Promise<unknown> | void };

/** Render `dialog` somewhere; call `ask({...})` to open it. */
export function useConfirm() {
  const [a, ask] = useState<Ask | null>(null);
  return { ask, dialog: a ? <Confirm a={a} close={() => ask(null)} /> : null };
}

function Confirm({ a, close }: { a: Ask; close: () => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const go = async () => {
    if (busy) return;
    setBusy(true);
    setErr("");
    try {
      await a.run();
      close();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };
  return (
    <Modal title={a.title} onClose={close}>
      <form
        className="form confirm"
        onSubmit={(e) => {
          e.preventDefault();
          go();
        }}
      >
        {a.body && <p className="muted">{a.body}</p>}
        {err && (
          <p className="form-error" role="alert">
            {err}
          </p>
        )}
        <div className="row">
          <Button kind={a.danger ? "btn danger" : "btn"} loading={busy} autoFocus>
            {a.action}
          </Button>
          <Button kind="btn ghost" type="button" onClick={close}>
            {t("common.cancel")}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export const pagerClass =
  "pager mt-[22px] flex flex-wrap items-center justify-center gap-[4px] " +
  "[&_button]:border-2 [&_button]:border-site-line [&_button]:bg-none [&_button]:px-[11px] [&_button]:py-[4px] " +
  "[&_button]:[font-weight:600] [&_button:hover:not(:disabled):not(.on)]:border-site-ink " +
  "[&_button.on]:border-site-accent [&_button.on]:bg-site-accent [&_button.on]:text-site-on-accent " +
  "[&_i]:px-[4px] [&_i]:not-italic [&_i]:text-site-muted";

export function Pages({ page, pages, onChange }: { page: number; pages: number; onChange: (p: number) => void }) {
  return (
    <div className={pagerClass}>
      <Pagination
        className={
          "[&_.astryx-button]:min-w-[38px] [&_.astryx-button]:[border:0] " +
          "[&_.astryx-button]:rounded-none [&_.astryx-button]:tracking-[0] " +
          "[&_.astryx-button:hover:not([aria-current=page],:disabled,[aria-disabled=true])]:[background:var(--panel)] " +
          "[&_.astryx-button[aria-current=page]:not(:disabled,[aria-disabled=true])]:[background:var(--ink)] " +
          "[&_.astryx-button[aria-current=page]:not(:disabled,[aria-disabled=true])]:text-site-bg"
        }
        label={t("common.pagination")}
        page={page}
        totalPages={pages}
        onChange={onChange}
        variant="pages"
        siblingCount={1}
      />
    </div>
  );
}
