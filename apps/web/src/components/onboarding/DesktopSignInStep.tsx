import type { Clerk } from "@clerk/clerk-js";
import { passkeys } from "@clerk/electron/passkeys";
import { useAuth, useClerk } from "@clerk/react";
import { managedCapabilityDenial } from "@t3tools/client-runtime/contract-labels";
import * as Schema from "effect/Schema";
import { T, useGT } from "gt-react";
import { useRef, useState, type ReactNode } from "react";

import google from "../../assets/google-sign-in.svg";
import mascot from "../../assets/nilo-welcome.png";
import { hasCloudPublicConfig } from "../../cloud/publicConfig";
import { isElectron } from "../../env";
import { useLocalStorage } from "../../hooks/useLocalStorage";
import { useClientSettings, useClientSettingsHydrationStatus } from "../../hooks/useSettings";
import { WelcomeHeader } from "./WelcomeHeader";
import { PRIVACY_POLICY_URL } from "../../legalLinks";
import { cn } from "../../lib/utils";
import { workspaceAreaProps } from "../../lib/workspaceFocus";
import { usePrimaryManagedPolicy } from "../../state/managedPolicy";
import { resolveClerkSignInProps } from "../clerk/authRedirect";
import { SidebarInset } from "../ui/sidebar";
import { toastManager } from "../ui/toast";
import styles from "./DesktopSignInStep.module.css";

type SignInMethod = "github" | "google" | "email" | "passkey";

const SKIPPED_STORAGE_KEY = "t3code:desktop-welcome-sign-in-skipped:v1";

// A person who backs out is not shown an error.
const CANCELLED_CODES = new Set([
  "oauth_access_denied",
  "passkey_operation_aborted",
  "passkey_retrieval_cancelled",
]);

// IsomorphicClerk forwards clerk-js's environment getter, but @clerk/react leaves it untyped.
function hasEnvironment(clerk: object): clerk is Pick<Clerk, "__internal_environment"> {
  return "__internal_environment" in clerk;
}

/** The methods this Clerk instance turns on and this window can finish, in display order. */
function availableMethods(clerk: object): SignInMethod[] {
  const settings = hasEnvironment(clerk) ? clerk.__internal_environment?.userSettings : undefined;
  if (!settings) return [];
  const social = settings.authenticatableSocialStrategies;
  const firstFactor = (attribute: "email_address" | "passkey") =>
    settings.attributes[attribute]?.enabled === true &&
    settings.attributes[attribute].used_for_first_factor;
  const methods: SignInMethod[] = [];
  if (social.includes("oauth_github")) methods.push("github");
  if (social.includes("oauth_google")) methods.push("google");
  if (firstFactor("email_address")) methods.push("email");
  // Linux Electron on the app's own scheme has neither renderer WebAuthn nor the native bridge.
  if (firstFactor("passkey") && passkeys.isSupported()) methods.push("passkey");
  return methods;
}

/**
 * What a loading page shows as disabled rows. Every available method is in this list, so rows
 * can only go away when Clerk loads and Skip never moves down onto a sign-in row.
 */
function likelyMethods(): SignInMethod[] {
  return passkeys.isSupported()
    ? ["github", "google", "email", "passkey"]
    : ["github", "google", "email"];
}

function isCancelled(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    CANCELLED_CODES.has(String(error.code))
  );
}

/**
 * The first step of desktop setup: an optional T3 Connect sign-in before agent setup. It shows
 * only while a fresh desktop install is signed out of a configured, allowed Connect. In every
 * other case, and after Skip or a sign-in, it renders `children` (agent setup).
 */
export function DesktopSignInStep({
  enabled,
  children,
}: {
  // False for routes that ask for a specific part of setup, such as importing projects.
  readonly enabled: boolean;
  readonly children: (back?: () => void) => ReactNode;
}) {
  const hydrated = useClientSettingsHydrationStatus() === "ready";
  const onboardingDone = useClientSettings((settings) => settings.onboardingCompletedAt) !== null;
  const connectDenied = managedCapabilityDenial(usePrimaryManagedPolicy(), "connect") !== undefined;
  const [skipped, setSkipped] = useLocalStorage(SKIPPED_STORAGE_KEY, false, Schema.Boolean);
  // Skip works even when storage refuses the write; storing it only spares the next launch.
  const [skippedNow, setSkippedNow] = useState(false);
  if (
    !enabled ||
    !isElectron ||
    !hasCloudPublicConfig() ||
    !hydrated ||
    onboardingDone ||
    connectDenied
  ) {
    return children();
  }
  return (
    <SignedOutGate
      skipped={skipped || skippedNow}
      onBack={() => {
        setSkipped(false);
        setSkippedNow(false);
      }}
      onSkip={() => {
        setSkippedNow(true);
        setSkipped(true);
      }}
    >
      {children}
    </SignedOutGate>
  );
}

// Clerk hooks need the provider, which exists only when Connect is configured.
function SignedOutGate({
  skipped,
  onBack,
  onSkip,
  children,
}: {
  readonly onSkip: () => void;
  readonly skipped: boolean;
  readonly onBack: () => void;
  readonly children: (back?: () => void) => ReactNode;
}) {
  const clerk = useClerk();
  // Pending sessions count as signed in, as in Connect setup, so they never see this again.
  const { isLoaded, isSignedIn } = useAuth({ treatPendingAsSignedOut: false });
  // A failed Clerk load leaves nothing to sign in with; local setup goes on.
  if (clerk.status === "error" || (isLoaded && isSignedIn)) return children();
  // Undefined while Clerk loads, so no method is clickable before it is known to work.
  const methods = isLoaded ? availableMethods(clerk) : undefined;
  if (methods?.length === 0) return children();
  if (skipped) return children(methods ? onBack : undefined);
  return <SignInPage methods={methods} onSkip={onSkip} />;
}

function SignInPage({
  methods,
  onSkip,
}: {
  readonly methods: readonly SignInMethod[] | undefined;
  readonly onSkip: () => void;
}) {
  const clerk = useClerk();
  const gt = useGT();
  // Skip and each new attempt retire older attempts, so those show no error or fallback modal.
  // This cannot cancel an OAuth grant that the browser already finished.
  const attemptRef = useRef(0);
  // One sign-in at a time: the desktop OAuth transport keeps one attempt id per window, so a
  // second method started before the first opens its browser makes both callbacks fail.
  const [busy, setBusy] = useState(false);

  // Electron routes through the hash, so this keeps the Welcome page.
  const signInModalProps = () => resolveClerkSignInProps(window.location.href, true);

  const attempt = async (signIn: (isCurrent: () => boolean) => Promise<unknown>) => {
    const current = ++attemptRef.current;
    const isCurrent = () => current === attemptRef.current;
    setBusy(true);
    try {
      await signIn(isCurrent);
    } catch (error) {
      if (isCurrent() && !isCancelled(error)) {
        toastManager.add({
          type: "error",
          title: gt`Could not sign in`,
          description: gt`Try again, or skip for now.`,
        });
      }
    }
    if (isCurrent()) setBusy(false);
  };

  const signInWithProvider = async (
    strategy: "oauth_github" | "oauth_google",
    isCurrent: () => boolean,
  ) => {
    // oxlint-disable-next-line t3code/no-rpc-permission-bypass -- Clerk's client, not an environment RPC client
    const signIn = clerk.client?.signIn;
    // Without the desktop transport Clerk would send this window away; its modal handles that.
    if (!signIn || clerk.__internal_oauthTransport === null) {
      clerk.openSignIn(signInModalProps());
      return;
    }
    // Backing out of the browser sends no callback, and the SDK waits minutes for one, so focus
    // frees the buttons once the browser has opened. The transport opens it in the same task
    // that this attempt's new sign-in gets its redirect URL, so a fresh id with a URL means the
    // browser is open. Before then the buttons stay disabled, whatever focus does.
    const previousId = signIn.id;
    const listener = new AbortController();
    window.addEventListener(
      "focus",
      () => {
        if (!isCurrent()) listener.abort();
        else if (
          signIn.id !== previousId &&
          signIn.firstFactorVerification.externalVerificationRedirectURL
        ) {
          setBusy(false);
        }
      },
      { signal: listener.signal },
    );
    // The transport opens the system browser and replaces both URLs with its own callback.
    await signIn
      .authenticateWithRedirect({
        strategy,
        redirectUrl: window.location.href,
        redirectUrlComplete: window.location.href,
        __internal_callbackParams: {
          // Stay here once signed in: Connect setup opens over agent setup.
          __internal_navigateOnSetActive: async () => {},
          // A second factor or missing sign-up fields need Clerk's own screens, unless the
          // person has since skipped or started another method.
          __internal_navigate: async () => {
            if (isCurrent()) clerk.openSignIn(signInModalProps());
          },
        },
      })
      .finally(() => listener.abort());
  };

  const signInWithPasskey = async (isCurrent: () => boolean) => {
    // oxlint-disable-next-line t3code/no-rpc-permission-bypass -- Clerk's client, not an environment RPC client
    const signIn = clerk.client?.signIn;
    if (!signIn) return;
    const result = await signIn.authenticateWithPasskey({ flow: "discoverable" });
    if (result.status === "complete") {
      await clerk.setActive({ session: result.createdSessionId });
    } else if (isCurrent()) {
      clerk.openSignIn(signInModalProps());
    }
  };

  const signInWithEmail = (emailAddress: string) => {
    attemptRef.current += 1;
    // Clerk's own email flow covers codes, passwords and new accounts; hide the providers.
    clerk.openSignIn({
      ...signInModalProps(),
      initialValues: { emailAddress },
      appearance: { elements: { socialButtonsRoot: "hidden", dividerRow: "hidden" } },
    });
  };

  const signInWith = (method: Exclude<SignInMethod, "email">) => {
    void attempt((isCurrent) =>
      method === "passkey"
        ? signInWithPasskey(isCurrent)
        : signInWithProvider(method === "github" ? "oauth_github" : "oauth_google", isCurrent),
    );
  };

  const visible = methods ?? likelyMethods();
  const disabled = methods === undefined || busy;
  const social = visible.filter((method) => method === "github" || method === "google");
  const email = visible.includes("email");
  const control =
    "flex cursor-pointer items-center justify-center hover:brightness-94 active:translate-y-px disabled:pointer-events-none disabled:opacity-60 focus-visible:outline-2 focus-visible:-outline-offset-2";
  const field = cn(
    styles.field,
    "flex h-[54px] w-full items-center gap-3 bg-(--paper) rounded-2xl border border-(--edge)",
  );

  return (
    <SidebarInset
      {...workspaceAreaProps("home", 1, gt`Welcome`)}
      role="main"
      className="h-dvh min-h-0"
    >
      <div className="h-full overflow-y-auto scrollbar-gutter-both bg-(--paper) [--paper:#fff] dark:[--paper:#101010]">
        <div
          className={cn(
            styles.page,
            "grid h-full bg-(--paper) text-(--ink) [--edge:#dedede] [--ink:#101010] [--soft:#686868] dark:[--edge:#393939] dark:[--ink:#fff] dark:[--soft:#aaa] dark:[--invert:1]",
          )}
        >
          <WelcomeHeader />
          <div
            aria-busy={disabled}
            className="relative -top-[28px] m-auto w-[min(372px,100%-43px)] pt-2.25 pb-8.75 text-center [@media(max-width:550px),(max-height:760px)]:pt-1.5 [@media(max-width:550px),(max-height:760px)]:pb-4.25"
          >
            <img
              src={mascot}
              alt=""
              draggable={false}
              width="181"
              height="173"
              className={cn(
                styles.mascot,
                "mx-auto h-[173px] mix-blend-multiply dark:mix-blend-screen [@media(max-width:550px),(max-height:760px)]:h-auto [@media(max-width:550px),(max-height:760px)]:w-[149px]",
              )}
            />
            <h1 lang="en" translate="no" className={cn(styles.wordmark, "mt-3.25 mb-2.25")}>
              {/* oxlint-disable-next-line t3code/no-untranslated-copy -- Fixed lettering of the two-part NiloCode wordmark. */}
              Nilo
              {/* oxlint-disable-next-line t3code/no-untranslated-copy -- Fixed lettering of the two-part NiloCode wordmark. */}
              <em>Code</em>
            </h1>
            <p className="text-(--soft)">
              <T>Sign in to your workspace</T>
            </p>
            <div className="mt-8 grid gap-3.25 [@media(max-width:550px),(max-height:760px)]:mt-6.25">
              {social.map((method) => (
                <button
                  type="button"
                  key={method}
                  disabled={disabled}
                  onClick={() => signInWith(method)}
                  className={cn(
                    control,
                    field,
                    method === "github" &&
                      "border-(--ink) bg-(--ink) text-(--paper) hover:opacity-90",
                  )}
                >
                  {method === "github" ? (
                    <>
                      <svg
                        width="23"
                        height="23"
                        viewBox="0 0 24 24"
                        fill="currentColor"
                        aria-hidden="true"
                      >
                        <path d="M12 .5a11.8 11.8 0 0 0-3.73 23c.6.1.82-.26.82-.58v-2.25c-3.32.72-4.02-1.4-4.02-1.4-.54-1.38-1.32-1.74-1.32-1.74-1.08-.74.08-.72.08-.72 1.2.09 1.83 1.23 1.83 1.23 1.06 1.83 2.79 1.3 3.47.99.11-.77.42-1.3.76-1.6-2.65-.3-5.43-1.32-5.43-5.9 0-1.3.46-2.37 1.23-3.2-.12-.3-.53-1.52.12-3.16 0 0 1-.32 3.28 1.22a11.4 11.4 0 0 1 5.97 0c2.28-1.54 3.28-1.22 3.28-1.22.65 1.64.24 2.86.12 3.16.77.83 1.23 1.9 1.23 3.2 0 4.59-2.79 5.6-5.45 5.9.43.37.81 1.1.81 2.22v3.27c0 .32.22.69.82.58A11.8 11.8 0 0 0 12 .5Z" />
                      </svg>
                      <T>Continue with GitHub</T>
                    </>
                  ) : (
                    <>
                      <img width="22" height="22" alt="" src={google} />
                      <T>Continue with Google</T>
                    </>
                  )}
                </button>
              ))}
            </div>
            {email && (
              <>
                {social.length > 0 && (
                  <div className="my-5.5 flex items-center gap-4.25 text-sm leading-[normal] text-(--soft) before:h-px before:flex-1 before:bg-(--edge) after:h-px after:flex-1 after:bg-(--edge)">
                    <T>or</T>
                  </div>
                )}
                <form
                  className={cn(
                    field,
                    "group pr-2 pl-4.25 text-(--soft) focus-within:border-(--ink)",
                  )}
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (!disabled)
                      signInWithEmail(String(new FormData(event.currentTarget).get("email")));
                  }}
                >
                  <svg
                    width="21"
                    height="21"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    aria-hidden="true"
                  >
                    <rect x="2" y="4.5" width="20" height="15" rx="3" />
                    <path d="m3 6 9 7 9-7" />
                  </svg>
                  <input
                    type="email"
                    name="email"
                    required
                    disabled={disabled}
                    autoComplete="email"
                    aria-label={gt`Email address`}
                    placeholder={gt`Email address`}
                    className="min-w-0 flex-1 bg-transparent text-(--ink) outline-none placeholder:text-(--soft)"
                  />
                  <button
                    type="submit"
                    disabled={disabled}
                    aria-label={gt`Continue with email`}
                    className={cn(
                      control,
                      "size-[38px] rounded-thread bg-(--ink) text-(--paper) group-invalid:bg-(--edge) group-invalid:text-(--soft)",
                    )}
                  >
                    <svg
                      width="22"
                      height="22"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M5 12h14m-6-6 6 6-6 6" />
                    </svg>
                  </button>
                </form>
              </>
            )}
            <div className="mt-5.25 flex items-center justify-between gap-3 text-sm leading-[normal] text-(--soft) [&_button:hover]:underline">
              {visible.includes("passkey") && (
                <button
                  type="button"
                  disabled={disabled}
                  className={control}
                  onClick={() => signInWith("passkey")}
                >
                  <T>Use a passkey</T>
                </button>
              )}
              <button
                type="button"
                className={cn(control, "ml-auto")}
                onClick={() => {
                  attemptRef.current += 1;
                  onSkip();
                }}
              >{gt`Skip for now`}</button>
            </div>
          </div>
          <footer className="px-4.75 pt-5.5 text-center text-(--soft) [&_a]:inline-block [&_a]:text-(--ink) [&_a]:underline">
            <T>
              {"By continuing, you agree to our "}
              <a href="https://t3.codes/terms-of-service" target="_blank" rel="noreferrer noopener">
                Terms
              </a>
              {" and "}
              <a href={PRIVACY_POLICY_URL} target="_blank" rel="noreferrer noopener">
                Privacy Policy
              </a>
              .
            </T>
          </footer>
        </div>
      </div>
    </SidebarInset>
  );
}
