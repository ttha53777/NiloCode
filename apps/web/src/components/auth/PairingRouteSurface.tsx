import type { AuthSessionState } from "@t3tools/contracts";
import { squashAtomCommandFailure } from "@t3tools/client-runtime/state/runtime";
import { errorDisplayMessage } from "@t3tools/client-runtime/errors";
import { type M, msg, T, useGT, useMessages, Var } from "gt-react";
import React, { startTransition, useEffect, useEffectEvent, useRef, useState } from "react";

import { connectPairing } from "../../connection/onboarding";
import {
  peekPairingTokenFromUrl,
  stripPairingTokenFromUrl,
  submitServerAuthCredential,
} from "../../environments/primary";
import { readHostedPairingRequest } from "../../hostedPairing";
import { resolveRemotePairingTarget } from "@t3tools/shared/remote";
import { cn } from "../../lib/utils";
import {
  brandControl,
  brandField,
  brandPrimaryButton,
  brandSecondaryButton,
  NiloBrandPage,
} from "../onboarding/NiloBrandPage";
import { useAtomCommand } from "../../state/use-atom-command";
import type { MessageResolver } from "../../i18n/messages";

export function PairingPendingSurface() {
  const gt = useGT();
  return (
    <NiloBrandPage
      busy
      title={gt`Pairing with this environment`}
      subtitle={gt`Validating the pairing link and preparing your session.`}
    />
  );
}

export function PairingRouteSurface({
  auth,
  initialErrorMessage,
  onAuthenticated,
}: {
  auth: AuthSessionState["auth"];
  initialErrorMessage?: string;
  onAuthenticated: () => void;
}) {
  const gt = useGT();
  const messages = useMessages();
  const [autoPairToken] = useState(peekPairingTokenFromUrl);
  const [credential, setCredential] = useState(autoPairToken ?? "");
  const [errorMessage, setErrorMessage] = useState(initialErrorMessage ?? "");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const autoSubmitAttemptedRef = useRef(false);

  const submitCredential = async (nextCredential: string) => {
    setIsSubmitting(true);
    setErrorMessage("");

    const submitError = await submitServerAuthCredential(nextCredential).then(
      () => null,
      (error) => errorMessageFromUnknown(error, messages),
    );

    setIsSubmitting(false);

    if (submitError) {
      setErrorMessage(submitError);
      return;
    }

    startTransition(() => {
      onAuthenticated();
    });
  };

  const handleSubmit = async (event?: React.SubmitEvent<HTMLFormElement>) => {
    event?.preventDefault();
    await submitCredential(credential);
  };

  const autoSubmit = useEffectEvent((token: string) => {
    void submitCredential(token);
  });

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- strips the pairing token from the URL and submits it once when the route carries one
  useEffect(() => {
    if (!autoPairToken || autoSubmitAttemptedRef.current) {
      return;
    }

    autoSubmitAttemptedRef.current = true;
    stripPairingTokenFromUrl();
    autoSubmit(autoPairToken);
  }, [autoPairToken]);

  return (
    <NiloBrandPage
      busy={isSubmitting}
      title={gt`Pair with this environment`}
      subtitle={describeAuthGate(auth.bootstrapMethods, messages)}
      footer={describeSupportedMethods(auth.bootstrapMethods, messages)}
    >
      <form
        className={cn(
          brandField,
          "group mt-8 pr-2 pl-4.25 text-(--soft) focus-within:border-(--ink) [@media(max-width:550px),(max-height:760px)]:mt-6.25",
        )}
        onSubmit={(event) => void handleSubmit(event)}
      >
        <svg
          width="21"
          height="21"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className="shrink-0"
        >
          <circle cx="8" cy="15" r="4.5" />
          <path d="m11.2 11.8 8.3-8.3m-3 3 2.5 2.5m-5-0.5 2 2" />
        </svg>
        <input
          id="pairing-token"
          required
          aria-label={gt`Pairing token`}
          autoCapitalize="none"
          autoComplete="off"
          autoCorrect="off"
          disabled={isSubmitting}
          onChange={(event) => setCredential(event.currentTarget.value)}
          placeholder={gt`Pairing token`}
          spellCheck={false}
          data-broadcast-field
          value={credential}
          className="min-w-0 flex-1 truncate bg-transparent text-(--ink) outline-none placeholder:text-(--soft)"
        />
        <button
          type="submit"
          disabled={isSubmitting}
          aria-label={isSubmitting ? gt`Pairing...` : gt`Continue`}
          className={cn(
            brandControl,
            "size-[38px] shrink-0 rounded-thread bg-(--ink) text-(--paper) group-invalid:bg-(--edge) group-invalid:text-(--soft)",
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
            aria-hidden="true"
          >
            <path d="M5 12h14m-6-6 6 6-6 6" />
          </svg>
        </button>
      </form>

      {errorMessage ? (
        <p role="alert" className="mt-3.5 text-left text-sm text-destructive-foreground">
          {errorMessage}
        </p>
      ) : null}

      <div className="mt-5.25 flex items-center justify-end text-sm leading-[normal] text-(--soft) [&_button:hover]:underline">
        <button
          type="button"
          disabled={isSubmitting}
          className={brandControl}
          onClick={() => window.location.reload()}
        >
          <T>Reload app</T>
        </button>
      </div>
    </NiloBrandPage>
  );
}

export function HostedPairingRouteSurface() {
  const m = useMessages();
  const connectPairingEnvironment = useAtomCommand(connectPairing, {
    reportFailure: false,
  });
  const [request] = useState(readHostedPairingRequest);
  // The origin shows the scheme along with the host.
  const [origin] = useState(() => {
    if (!request) return null;
    try {
      return new URL(
        resolveRemotePairingTarget({ host: request.host, pairingCode: request.token }).httpBaseUrl,
      ).origin;
    } catch {
      return null;
    }
  });
  const gt = useGT();
  const [status, setStatus] = useState<"confirm" | "pairing" | "paired" | "error">(
    origin ? "confirm" : "error",
  );
  const [message, setMessage] = useState(() =>
    origin
      ? m(msg("This link adds a backend to this browser. Continue only if you trust it."))
      : request
        ? m(msg("This pairing link has an invalid backend host."))
        : m(msg("This pairing link is missing its backend host or token.")),
  );
  const [canRetry, setCanRetry] = useState(false);
  // Nothing is sent to the link's host until the user confirms.
  // The token stays in the URL until then: the root route picks this page from it.
  const tokenSubmittedRef = useRef(false);

  const submitHostedPairingRequest = async () => {
    if (!request) {
      setStatus("error");
      setMessage(gt`This pairing link is missing its backend host or token.`);
      setCanRetry(false);
      return;
    }

    if (tokenSubmittedRef.current) {
      setStatus("error");
      setMessage(
        gt`This one-time pairing token was already submitted. Request a new pairing link.`,
      );
      setCanRetry(false);
      return;
    }

    setStatus("pairing");
    setMessage(gt`Connecting to this backend.`);
    setCanRetry(false);
    tokenSubmittedRef.current = true;
    stripPairingTokenFromUrl();

    const result = await connectPairingEnvironment({
      host: request.host,
      pairingCode: request.token,
    });
    if (result._tag === "Success") {
      setStatus("paired");
      setMessage(
        request.label
          ? gt`${{ environment: request.label }} is saved in this browser.`
          : gt`The environment is saved in this browser.`,
      );
      return;
    }

    tokenSubmittedRef.current = false;
    setStatus("error");
    setCanRetry(true);
    setMessage(
      gt`${{ error: errorMessageFromUnknown(squashAtomCommandFailure(result), m) }} If the backend accepted this one-time token, request a new pairing link before retrying.`,
    );
  };

  return (
    <NiloBrandPage
      busy={status === "pairing"}
      title={
        status === "paired"
          ? gt`Backend paired`
          : status === "error"
            ? gt`Pairing failed`
            : status === "confirm"
              ? gt`Add this backend?`
              : gt`Pairing backend`
      }
      subtitle={message}
      footer={
        status === "error" ? (
          <T>
            Verify the backend is reachable from this browser, supports CORS for hosted clients, and
            is served over HTTPS when opening this page from HTTPS.
          </T>
        ) : undefined
      }
    >
      {request ? (
        <p className="mt-6 truncate rounded-2xl border border-(--edge) px-4.25 py-3 text-sm text-(--soft)">
          <T>
            Host:{" "}
            <span className="font-mono text-(--ink)">
              <Var>{origin ?? request.host}</Var>
            </span>
          </T>
        </p>
      ) : null}

      <div className="mt-6 grid gap-3.25">
        {status === "confirm" ? (
          <>
            <button
              type="button"
              className={brandPrimaryButton}
              onClick={() => void submitHostedPairingRequest()}
            >
              <T>Add backend</T>
            </button>
            <button
              type="button"
              className={brandSecondaryButton}
              onClick={() => {
                stripPairingTokenFromUrl();
                window.location.href = "/";
              }}
            >
              <T>Cancel</T>
            </button>
          </>
        ) : status === "pairing" ? (
          <button type="button" disabled className={brandPrimaryButton}>
            <T>Pairing...</T>
          </button>
        ) : canRetry ? (
          <button
            type="button"
            className={brandPrimaryButton}
            onClick={() => void submitHostedPairingRequest()}
          >
            <T>Try again</T>
          </button>
        ) : null}
        {status === "paired" ? (
          <button
            type="button"
            className={brandPrimaryButton}
            onClick={() => (window.location.href = "/")}
          >
            <T>Open app</T>
          </button>
        ) : null}
      </div>
    </NiloBrandPage>
  );
}

function errorMessageFromUnknown(error: unknown, m: M): string {
  const detail = errorDisplayMessage(error, m);
  if (detail !== null) return detail;

  if (typeof error === "string" && error.trim().length > 0) {
    return error;
  }

  return m(msg("Authentication failed."));
}

function describeAuthGate(
  bootstrapMethods: ReadonlyArray<string>,
  resolve: MessageResolver,
): string {
  if (bootstrapMethods.includes("desktop-bootstrap")) {
    return resolve(
      msg("This environment expects a trusted pairing credential before the app can connect."),
    );
  }

  return resolve(msg("Enter a pairing token to start a session with this environment."));
}

function describeSupportedMethods(
  bootstrapMethods: ReadonlyArray<string>,
  resolve: MessageResolver,
): string {
  if (
    bootstrapMethods.includes("desktop-bootstrap") &&
    bootstrapMethods.includes("one-time-token")
  ) {
    return resolve(
      msg(
        "Desktop-managed pairing and one-time pairing tokens are both accepted for this environment.",
      ),
    );
  }

  if (bootstrapMethods.includes("desktop-bootstrap")) {
    return resolve(
      msg(
        "This environment is desktop-managed. Open it from the desktop app or paste a bootstrap credential if one was issued explicitly.",
      ),
    );
  }

  return resolve(
    msg(
      "This environment accepts one-time pairing tokens. Pairing links can open this page directly, or you can paste the token here.",
    ),
  );
}
