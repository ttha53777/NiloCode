import type { ReactNode } from "react";

import mascot from "../../assets/nilo-welcome.png";
import { cn } from "../../lib/utils";
import styles from "./DesktopSignInStep.module.css";
import { WelcomeHeader } from "./WelcomeHeader";

export const brandControl =
  "flex cursor-pointer items-center justify-center hover:brightness-94 active:translate-y-px disabled:pointer-events-none disabled:opacity-60 focus-visible:outline-2 focus-visible:-outline-offset-2";
export const brandField = cn(
  styles.field,
  "flex h-[54px] w-full items-center gap-3 bg-(--paper) rounded-2xl border border-(--edge)",
);
export const brandPrimaryButton = cn(
  brandControl,
  brandField,
  "border-(--ink) bg-(--ink) text-(--paper) hover:opacity-90",
);
export const brandSecondaryButton = cn(brandControl, brandField);

/** The doodle mascot over the two-part wordmark; `compact` for pages whose task needs the room. */
export function NiloBrandLockup({ compact = false }: { readonly compact?: boolean }) {
  return (
    <div className="text-center dark:[--invert:1]">
      <img
        src={mascot}
        alt=""
        draggable={false}
        width="181"
        height="173"
        className={cn(
          styles.mascot,
          "mx-auto mix-blend-multiply dark:mix-blend-screen",
          compact
            ? "h-[104px] w-auto"
            : "h-[173px] [@media(max-width:550px),(max-height:760px)]:h-auto [@media(max-width:550px),(max-height:760px)]:w-[149px]",
        )}
      />
      <p
        lang="en"
        translate="no"
        aria-hidden
        className={cn(
          styles.wordmark,
          compact ? cn(styles.wordmarkCompact, "mt-2.5") : "mt-3.25 mb-2.25",
        )}
      >
        {/* oxlint-disable-next-line t3code/no-untranslated-copy -- Fixed lettering of the two-part NiloCode wordmark. */}
        Nilo
        {/* oxlint-disable-next-line t3code/no-untranslated-copy -- Fixed lettering of the two-part NiloCode wordmark. */}
        <em>Code</em>
      </p>
    </div>
  );
}

/** The sign-in page's paper, mascot, and wordmark around a signed-out task such as pairing. */
export function NiloBrandPage({
  title,
  subtitle,
  busy = false,
  children,
  footer,
}: {
  readonly title: ReactNode;
  readonly subtitle: ReactNode;
  readonly busy?: boolean;
  readonly children?: ReactNode;
  readonly footer?: ReactNode;
}) {
  return (
    <main className="h-dvh min-h-0 overflow-y-auto scrollbar-gutter-both bg-(--paper) [--paper:#fff] dark:[--paper:#101010]">
      <div
        className={cn(
          styles.page,
          "grid min-h-full bg-(--paper) text-(--ink) [--edge:#dedede] [--ink:#101010] [--soft:#686868] dark:[--edge:#393939] dark:[--ink:#fff] dark:[--soft:#aaa] dark:[--invert:1]",
        )}
      >
        <WelcomeHeader />
        <div
          aria-busy={busy}
          className="relative -top-[28px] m-auto w-[min(372px,100%-43px)] pt-2.25 pb-8.75 text-center [@media(max-width:550px),(max-height:760px)]:pt-1.5 [@media(max-width:550px),(max-height:760px)]:pb-4.25"
        >
          <NiloBrandLockup />
          <h1 className="text-lg font-semibold">{title}</h1>
          <p className="mt-1 text-(--soft)">{subtitle}</p>
          {children}
        </div>
        {footer ? (
          <footer className="mx-auto max-w-md px-4.75 pt-5.5 text-center text-(--soft)">
            {footer}
          </footer>
        ) : (
          <div />
        )}
      </div>
    </main>
  );
}
