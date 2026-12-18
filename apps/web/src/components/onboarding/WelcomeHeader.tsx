import { useGT } from "gt-react";
import { useTheme } from "../../hooks/useTheme";
import { cn } from "../../lib/utils";

export function WelcomeHeader({
  setup = false,
  onBack,
  disabled,
}: {
  readonly setup?: boolean;
  readonly onBack?: (() => void) | undefined;
  readonly disabled?: boolean;
}) {
  const gt = useGT();
  const { resolvedTheme, setAppearanceMode } = useTheme();
  const dark = resolvedTheme === "dark";
  const control =
    "flex cursor-pointer items-center justify-center hover:brightness-94 active:translate-y-px focus-visible:outline-2 focus-visible:-outline-offset-2";
  return (
    <header
      className={cn(
        setup && "top-1",
        "drag-region relative z-1 flex items-center justify-end px-5.5 py-5.5 wco:mr-(--workspace-native-controls-inset) [@media(max-width:550px),(max-height:760px)]:px-4.25 [@media(max-width:550px),(max-height:760px)]:py-4.75",
      )}
    >
      {onBack && (
        <button
          className={cn(
            control,
            "relative -top-2.5 mr-auto h-10 gap-1.75 text-sm leading-[normal] disabled:opacity-50 ml-[max(0px,var(--workspace-controls-left)-22px)]",
          )}
          type="button"
          disabled={disabled}
          onClick={onBack}
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="rotate-180"
            aria-hidden
          >
            <path d="M4 12h16m-7-7 7 7-7 7" />
          </svg>
          {gt({ context: "verb, leaves without importing" })`Back`}
        </button>
      )}
      <button
        type="button"
        aria-label={gt`Dark mode`}
        aria-pressed={dark}
        onClick={() => setAppearanceMode(dark ? "light" : "dark")}
        className={cn(control, "size-[43px] rounded-full border border-(--edge) bg-(--paper)")}
      >
        <svg
          width="21"
          height="21"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
        >
          {dark ? (
            <>
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" />
            </>
          ) : (
            <path d="M20.8 14a9 9 0 0 1-11-11 9.1 9.1 0 1 0 11 11Z" />
          )}
        </svg>
      </button>
    </header>
  );
}
