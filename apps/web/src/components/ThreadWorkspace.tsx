import { useThreadPaneSlots } from "./chat/threadPaneSlots";
import { toastManager } from "./ui/toast";
import type { ComposerHandleRef } from "../composerHandleContext";
import { parseScopedThreadKey, scopedThreadKey } from "@t3tools/client-runtime/environment";
import { filterSearchableThreads } from "@t3tools/client-runtime/state/thread-search";
import { useNavigate } from "@tanstack/react-router";
import { useGT } from "gt-react";
import {
  useEffect,
  useLayoutEffect,
  useState,
  useRef,
  type CSSProperties,
  type ReactNode,
  type PointerEvent,
} from "react";
import { ComposerHandleContext, useComposerHandleContext } from "../composerHandleContext";
import { useStableCallback } from "../hooks/useStableCallback";
import { observeResize } from "../lib/observeResize";
import { cn } from "../lib/utils";
import { readThreadShell } from "../state/entities";
import { isThreadPoppedOut } from "../threadPopoutStore";
import { buildThreadRouteParams, type ThreadRouteTarget } from "../threadRoutes";
import { SidebarInset } from "./ui/sidebar";
import { Button } from "./ui/button";
import { XIcon } from "lucide-react";
import { ThreadPaneContext } from "./chat/ThreadPaneControls";
import {
  addThread,
  paneBounds,
  removeThread,
  restoreLayout,
  saveLayout,
  singleThread,
  type Side,
  type ThreadLayout,
} from "./chat/threadLayout";
import { registerThreadPaneDrop, type ThreadPaneDrop } from "./chat/threadContextDrag";
import { savePanePositions } from "./chat/timelineScrollAnchoring";
import { ESCAPE_LAYER_SELECTOR } from "./chat/composerFocusRedirect";

function bounds(layout: ThreadLayout, index: number) {
  const { left, top, right, bottom } = paneBounds(layout, index);
  return {
    left: left ? "calc(var(--pane-x) + 3px)" : 0,
    right: right ? "calc(100% - var(--pane-x) + 3px)" : 0,
    top: top ? "calc(var(--pane-y) + 3px)" : 0,
    bottom: bottom ? "calc(100% - var(--pane-y) + 3px)" : 0,
  };
}

function ratios(layout: ThreadLayout) {
  return { "--pane-x": layout.x * 100 + "%", "--pane-y": layout.y * 100 + "%" } as CSSProperties;
}

function hit(drop: ThreadPaneDrop, layout: ThreadLayout) {
  const target = document
    .elementFromPoint(drop.x, drop.y)
    ?.closest<HTMLElement>("[data-thread-pane]");
  if (!target?.dataset.threadPane) return null;
  const rect = target.getBoundingClientRect();
  const x = (drop.x - rect.left) / rect.width;
  const y = (drop.y - rect.top) / rect.height;
  const side: Side =
    Math.min(y, 1 - y) < Math.min(x, 1 - x) && (y < 0.3 || y > 0.7)
      ? y < 0.5
        ? "top"
        : "bottom"
      : x < 0.3
        ? "left"
        : "right";
  const workspace = target.parentElement!.getBoundingClientRect();
  return {
    key: target.dataset.threadPane,
    side,
    quadrant:
      (drop.x < workspace.left + workspace.width * layout.x ? 0 : 1) +
      (drop.y < workspace.top + workspace.height * layout.y ? 0 : 2),
  };
}

function clampRatio(value: number, extent: number, vertical: boolean) {
  const min = Math.min(0.5, ((vertical ? 300 : 240) + 3) / extent);
  return Math.min(1 - min, Math.max(min, value));
}

function PaneComposer({ active, children }: { active: boolean; children: ReactNode }) {
  const global = useComposerHandleContext();
  // Async work retains this pane's handle even when another pane takes the global shortcuts.
  const [local] = useState(() => {
    let handle: ComposerHandleRef["current"] = null;
    let owner: ComposerHandleRef | null = null;
    return {
      ref: {
        get current() {
          return handle;
        },
        set current(value: ComposerHandleRef["current"]) {
          handle = value;
          if (owner) owner.current = value;
        },
      },
      connect(next: ComposerHandleRef | null) {
        if (owner && owner.current === handle) owner.current = null;
        owner = next;
        if (owner) owner.current = handle;
      },
    };
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- expose only the focused editor to window-level commands
  useLayoutEffect(() => {
    local.connect(active ? global : null);
    return () => local.connect(null);
  }, [active, global, local]);
  return <ComposerHandleContext value={local.ref}>{children}</ComposerHandleContext>;
}

function Divider({
  vertical,
  position,
  change,
  partial,
}: {
  vertical: boolean;
  position: number;
  change: (n: number) => void;
  partial?: "left" | "right";
}) {
  const gt = useGT();
  const variable = vertical ? "--pane-x" : "--pane-y";
  const resize = (e: PointerEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    if (!el.hasPointerCapture(e.pointerId)) return;
    const rect = el.parentElement!.getBoundingClientRect();
    const extent = vertical ? rect.width : rect.height;

    const value = (vertical ? e.clientX - rect.left : e.clientY - rect.top) / extent;
    const next = clampRatio(value, extent, vertical);
    // Keep pointer motion off React's render path while the editors reflow.
    el.parentElement!.style.setProperty(variable, next * 100 + "%");
    if (e.type === "pointerup") change(next);
  };
  return (
    <div
      role="separator"
      tabIndex={0}
      aria-label={gt`Resize views`}
      aria-orientation={vertical ? "vertical" : "horizontal"}
      aria-valuenow={Math.round(position * 100)}
      className={cn(
        "absolute z-10 touch-none rounded hover:bg-primary/20 focus-visible:bg-primary/30",
        vertical
          ? "inset-y-0 w-1.5 -translate-x-1/2 cursor-col-resize"
          : "right-0 h-1.5 -translate-y-1/2 cursor-row-resize",
      )}
      style={
        vertical
          ? { left: "var(--pane-x)" }
          : {
              top: "var(--pane-y)",
              left: partial === "right" ? "var(--pane-x)" : 0,
              right: partial === "left" ? "calc(100% - var(--pane-x))" : 0,
            }
      }
      onPointerDown={(e) => {
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={resize}
      onPointerUp={resize}
      onPointerCancel={(e) =>
        e.currentTarget.parentElement?.style.setProperty(variable, position * 100 + "%")
      }
      onDoubleClick={() => change(0.5)}
      onKeyDown={(e) => {
        const parent = e.currentTarget.parentElement!;
        const step = (delta: number) =>
          change(
            clampRatio(
              position + delta,
              vertical ? parent.clientWidth : parent.clientHeight,
              vertical,
            ),
          );
        if (e.key === "Enter") change(0.5);
        else if (e.key === (vertical ? "ArrowLeft" : "ArrowUp")) step(-0.05);
        else if (e.key === (vertical ? "ArrowRight" : "ArrowDown")) step(0.05);
        else return;
        e.preventDefault();
      }}
    />
  );
}

type Props = {
  target: ThreadRouteTarget;
  background: boolean;
  children: (target: ThreadRouteTarget, inactive: boolean, hidden: boolean) => ReactNode;
};

export function ThreadWorkspace({ target, background, children }: Props) {
  const route = target.kind === "server" ? scopedThreadKey(target.threadRef) : "";
  const navigate = useNavigate();
  const gt = useGT();

  const [state, setState] = useState(() => ({
    route,
    active: route,
    layout: route ? restoreLayout(route) : singleThread(""),
  }));
  const { active, layout } = state;
  if (state.route !== route) {
    let next = layout;
    if (!route) next = singleThread("");
    else if (!state.route) next = restoreLayout(route);
    else if (!layout.keys.includes(route))
      next = { ...layout, keys: layout.keys.map((k) => (k === active ? route : k)) };
    setState({ route, active: route, layout: next });
  }
  const [size, setSize] = useState({ narrow: false, short: false });
  const [limit, setLimit] = useState(false);
  const [preview, setPreview] = useState<{ layout: ThreadLayout; index: number } | null>(null);
  const frame = useRef<number | null>(null);
  const container = useRef<HTMLDivElement | null>(null);
  const count = layout.keys.length;
  const multi = count > 1;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- publish visible slot numbers to the independently mounted sidebar
  useEffect(() => {
    if (!multi) return;
    const keys = layout.keys;
    useThreadPaneSlots.setState(
      count === 3 && layout.splitLeft ? [keys[1]!, keys[0]!, keys[2]!] : keys,
      true,
    );
    return () => useThreadPaneSlots.setState([], true);
  }, [multi, count, layout.keys, layout.splitLeft]);
  const stacked = count === 2 && (size.narrow || (layout.stacked && !size.short));
  const visibleLayout = count === 2 && layout.stacked !== stacked ? { ...layout, stacked } : layout;
  const compact = count > 2 ? size.narrow || size.short : size.narrow && size.short;
  const split = multi && !layout.focus && !compact;
  // A route change reuses the editor in its slot, including across draft promotion.
  // Reordering moves the existing elements so selection and scroll stay with their thread.
  const [slots, setSlots] = useState<readonly (string | null)[]>(layout.keys);
  if (
    layout.keys.some((k) => !slots.includes(k)) ||
    slots.some((k) => k !== null && !layout.keys.includes(k))
  ) {
    const added = layout.keys.filter((k) => !slots.includes(k));
    const retained = slots.map((k) =>
      k !== null && layout.keys.includes(k) ? k : (added.shift() ?? null),
    );
    setSlots([...retained, ...added]);
  }
  const [entering, setEntering] = useState<string | null>(null);
  const update = (next: ThreadLayout, key = active) => {
    setState({ route, layout: next, active: key });
    if (key !== route) {
      const ref = parseScopedThreadKey(key);
      if (ref)
        void navigate({
          to: "/$environmentId/$threadId",
          params: buildThreadRouteParams(ref),
          replace: true,
        });
    }
  };
  const add = (key: string, to: string, side: Side) => {
    const next = addThread(layout, key, to, side);
    if (next === layout) return;
    if (!layout.keys.includes(key)) setEntering(key);
    update(next, key);
  };
  const focus = () => update({ ...layout, focus: !layout.focus });
  const close = (key: string) => {
    if (!multi) return;
    const next = removeThread(layout, key);
    if (next.keys.length === 1) {
      saveLayout(next);
      savePanePositions([]);
    }
    update(next, key === active ? next.keys[0]! : active);
  };
  const drop = useStableCallback((event: ThreadPaneDrop | null) => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
    if (!event) setLimit(false);
    if (
      !event ||
      background ||
      !route ||
      compact ||
      (multi && (size.short || size.narrow) && !layout.keys.includes(event.key))
    ) {
      setPreview(null);
      return;
    }
    const resolve = () => {
      const destination = hit(event, layout);
      const full = !!destination && count === 4 && !layout.keys.includes(event.key);
      setLimit(full && !event.commit);
      if (full) {
        if (event.commit)
          toastManager.add({ type: "info", title: gt`Close a view to add another thread` });
        setPreview(null);
        return;
      }
      const ref = parseScopedThreadKey(event.key);
      const shell = ref && readThreadShell(ref);
      if (
        !destination ||
        !ref ||
        isThreadPoppedOut(ref) ||
        (!layout.keys.includes(event.key) &&
          (!shell || filterSearchableThreads([shell]).length === 0))
      ) {
        setPreview(null);
        return;
      }
      const side =
        count === 1 && size.narrow
          ? "bottom"
          : count === 1 && size.short
            ? "right"
            : destination.side;
      const next = addThread(layout, event.key, destination.key, side, destination.quadrant);
      if (event.commit) {
        setPreview(null);
        if (next !== layout) {
          if (!layout.keys.includes(event.key)) setEntering(event.key);
          update(next, event.key);
        }
      } else {
        const index = next.keys.indexOf(event.key);
        setPreview((previous) =>
          next === layout
            ? null
            : previous?.index === index &&
                previous.layout.stacked === next.stacked &&
                previous.layout.splitLeft === next.splitLeft
              ? previous
              : { layout: next, index },
        );
      }
    };
    if (event.commit) resolve();
    else frame.current = requestAnimationFrame(resolve);
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- connect the sidebar pointer sensor to the mounted workspace
  useEffect(() => {
    const release = registerThreadPaneDrop(drop);
    return () => {
      release();
      if (frame.current !== null) cancelAnimationFrame(frame.current);
    };
  }, [drop]);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- the available width changes with the sidebar as well as the window
  useEffect(() => {
    const el = container.current;
    const parent = el?.parentElement;
    if (!parent) return;
    return observeResize(parent, () => {
      const narrow = parent.clientWidth < 612;
      const short = parent.clientHeight < 492;
      setSize((prev) =>
        prev.narrow === narrow && prev.short === short ? prev : { narrow, short },
      );
    });
  }, []);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- persist layout metadata separately from the existing thread drafts
  useEffect(() => {
    if (!route || !multi) return;
    saveLayout(layout);
    const flush = () => savePanePositions(layout.keys);
    window.addEventListener("pagehide", flush);
    return () => window.removeEventListener("pagehide", flush);
  }, [layout, route, multi]);
  const dragHeader = useRef<{
    id: number;
    key: string;
    x: number;
    y: number;
    moving: boolean;
  } | null>(null);
  const headerPointer = (e: PointerEvent<HTMLDivElement>, commit: boolean) => {
    const drag = dragHeader.current;
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.moving && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 5) drag.moving = true;
    if (drag.moving) drop({ x: e.clientX, y: e.clientY, key: drag.key, commit });
    if (commit) dragHeader.current = null;
  };
  const escape = useStableCallback((e: KeyboardEvent) => {
    if (
      e.key !== "Escape" ||
      e.defaultPrevented ||
      e.isComposing ||
      document.querySelector(ESCAPE_LAYER_SELECTOR)
    )
      return;
    if (dragHeader.current) {
      dragHeader.current = null;
      drop(null);
      e.preventDefault();
    } else if (layout.focus) {
      e.preventDefault();
      focus();
    }
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- restore the workspace on Escape after inner overlays have handled it
  useEffect(() => {
    if (!multi || background) return;
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [multi, background, escape]);
  return (
    <SidebarInset
      className="h-svh min-h-0 overflow-hidden overscroll-y-none md:h-dvh"
      inert={background}
    >
      <div
        ref={container}
        style={ratios(layout)}
        className={cn("relative min-h-0 flex-1", split && "m-1.5 bg-muted/30")}
      >
        {layout.keys.map((key, index) => {
          const inactive = key !== active;
          const hidden = inactive && !split;
          const ref = key ? parseScopedThreadKey(key) : null;
          const shown: ThreadRouteTarget = ref ? { kind: "server", threadRef: ref } : target;
          const activate = () => {
            if (inactive && !hidden && !background) update(layout, key);
          };
          return (
            <div
              key={slots.indexOf(key)}
              data-thread-pane={key}
              hidden={hidden}
              className={cn(
                "absolute min-h-0 min-w-0 flex-col overflow-hidden group/pane",
                hidden ? "hidden" : "flex",
                !split && "inset-0",
                split &&
                  "rounded-lg border [contain:layout_paint] [&_[data-chat-header]]:cursor-grab [&_[data-chat-header]]:select-none [&_[data-chat-header]]:[-webkit-app-region:no-drag]",
                split && !inactive && "border-foreground/25",
                entering === key &&
                  "motion-safe:transition-opacity motion-safe:duration-150 motion-safe:starting:opacity-0",
              )}
              style={split ? bounds(visibleLayout, index) : undefined}
              onTransitionEnd={(e) => {
                if (e.target === e.currentTarget) setEntering(null);
              }}
              onPointerDownCapture={(e) => {
                if (
                  e.target instanceof Element &&
                  e.currentTarget.contains(e.target) &&
                  !e.target.closest("[data-close-pane]")
                )
                  activate();
              }}
              onFocusCapture={(e) => {
                if (e.currentTarget.contains(e.target) && !e.target.closest("[data-close-pane]"))
                  activate();
              }}
              onPointerDown={(e) => {
                if (
                  !split ||
                  e.button !== 0 ||
                  !(e.target instanceof Element) ||
                  !e.target.closest("[data-chat-header]") ||
                  e.target.closest("button,input,a,[role=button]")
                )
                  return;
                dragHeader.current = {
                  id: e.pointerId,
                  key,
                  x: e.clientX,
                  y: e.clientY,
                  moving: false,
                };
                e.currentTarget.setPointerCapture(e.pointerId);
                e.preventDefault();
              }}
              onPointerMove={split ? (e) => headerPointer(e, false) : undefined}
              onPointerUp={split ? (e) => headerPointer(e, true) : undefined}
              onLostPointerCapture={(e) => {
                if (dragHeader.current?.id === e.pointerId) {
                  dragHeader.current = null;
                  drop(null);
                }
              }}
              onDoubleClickCapture={(e) => {
                if (
                  multi &&
                  e.target instanceof Element &&
                  (e.target.closest("[data-chat-header]") ||
                    e.target.matches("[data-thread-pane]")) &&
                  !e.target.closest("button,input,a,[role=button]")
                )
                  focus();
              }}
            >
              <ThreadPaneContext
                value={
                  route
                    ? {
                        layout: visibleLayout,
                        compact,
                        canArrange: !size.short && !size.narrow,
                        canAdd: count < 4 && !compact && (!multi || (!size.short && !size.narrow)),
                        focus,
                        select: (key) => update(layout, key),
                        close: () => close(key),
                        arrange: (stacked) =>
                          update({ ...layout, stacked, focus: false, x: 0.5, y: 0.5 }),
                        add: (incoming) =>
                          add(
                            incoming,
                            key,
                            container.current && container.current.clientWidth < 700
                              ? "bottom"
                              : "right",
                          ),
                      }
                    : null
                }
              >
                <PaneComposer active={!inactive}>{children(shown, inactive, hidden)}</PaneComposer>
              </ThreadPaneContext>
              {multi && (
                <div className="absolute right-2 top-2 z-10 group-has-[[data-chat-header]]/pane:hidden">
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    data-close-pane=""
                    aria-label={gt`Close view`}
                    onClick={() => close(key)}
                  >
                    <XIcon />
                  </Button>
                </div>
              )}
            </div>
          );
        })}
        {split && (count > 2 || !stacked) && (
          <Divider vertical position={layout.x} change={(x) => update({ ...layout, x })} />
        )}
        {split && (count > 2 || stacked) && (
          <Divider
            vertical={false}
            position={layout.y}
            change={(y) => update({ ...layout, y })}
            {...(count === 3
              ? { partial: layout.splitLeft ? ("left" as const) : ("right" as const) }
              : {})}
          />
        )}
        {limit && (
          <div
            role="status"
            className="pointer-events-none absolute left-1/2 top-4 z-50 -translate-x-1/2 rounded-full border bg-popover px-4 py-2 text-sm text-popover-foreground shadow-md"
          >{gt`Close a view to add another thread`}</div>
        )}
        {preview && (
          <div
            data-thread-split-preview=""
            className="pointer-events-none absolute z-50 rounded-lg border border-primary/50 bg-primary/10"
            style={{ ...ratios(preview.layout), ...bounds(preview.layout, preview.index) }}
          />
        )}
      </div>
    </SidebarInset>
  );
}
