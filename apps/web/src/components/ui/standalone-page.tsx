import type { ReactNode } from "react";

import { NiloBrandLockup } from "../onboarding/NiloBrandPage";

export function StandalonePage({ children }: { readonly children: ReactNode }) {
  return (
    // The page owns scrolling because root cannot scroll; safe centering keeps oversized cards top-aligned.
    <div className="flex h-full flex-col items-center-safe justify-center-safe overflow-y-auto scrollbar-gutter-both bg-(--paper) px-4 py-10 text-foreground [--paper:#fff] sm:px-6 dark:[--paper:#101010]">
      <NiloBrandLockup compact />
      <section className="mt-7 w-full max-w-xl rounded-2xl border border-border bg-background p-6">
        {children}
      </section>
    </div>
  );
}

export function StandalonePageHeader({
  context,
  title,
  description,
}: {
  readonly context?: ReactNode;
  readonly title: ReactNode;
  readonly description: ReactNode;
}) {
  return (
    <>
      {context ? <p className="mb-1.5 text-sm text-muted-foreground">{context}</p> : null}
      <h1 className="text-xl leading-tight font-semibold">{title}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{description}</p>
    </>
  );
}
