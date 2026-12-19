import mascot from "../assets/nilo-welcome.png";
import { cn } from "../lib/utils";

/** The hand-drawn hills with the Nilo mascot standing on them; tinted by `currentColor`. */
export function NiloLandscape({ className }: { className?: string }) {
  return (
    <div className={cn("relative mx-auto w-[min(96%,388px)]", className)}>
      <svg
        viewBox="0 0 420 162"
        aria-hidden="true"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="block w-full text-foreground"
      >
        <path d="M15 139Q77 127 136 139M65 147Q129 129 209 130T354 147M306 138Q347 127 407 138M25 146l15-1m321 3 20 1M96 153l13-1m165-4 40 4" />
        <path d="M118 138q-6-13-12-11 1 6 6 10m5-2q3-13 8-12 1 5-3 10m175 4-2-7m6 6 4-8m-225 6-1-6m4 6 3-4m259 2 4-7" />
        <path d="M56 134q0-14-3-20m2 11q-18-1-13-15 2-5 5-6-2-16 7-17 8-2 10 16 14 19-8 20M331 133l-1-24m0 14-6-7m6 1 5-6m-4 14q-21 1-11-24-1-15 10-22 9 0 11 22 9 23-10 24" />
        <g strokeWidth="2.4">
          <path d="M113 55q7-4 12 4 3-10 12-10m-47 23q5-3 9 3 2-7 8-8" />
          <path d="M304 52q1 8 7 9-7 1-8 9-1-9-8-9 8-2 9-9zm-25 34v8m-4-4h8M144 95v8m-4-4h8" />
        </g>
        <path d="M207 137q-33 5 1 11t-1 11" strokeDasharray="3 6" />
      </svg>
      <img
        src={mascot}
        alt=""
        draggable={false}
        className="absolute top-[7%] left-[34%] h-auto w-[32%] mix-blend-multiply grayscale contrast-125 dark:mix-blend-screen dark:invert"
      />
    </div>
  );
}
