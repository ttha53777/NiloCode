import { Collapsible, CollapsiblePanel } from "../ui/collapsible";
import { ChevronDownIcon } from "lucide-react";
import { CollapsibleSectionHeader } from "../ui/collapsible-section-header";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { type ReactNode, useLayoutEffect, useState } from "react";
import { cn } from "~/lib/utils";
import {
  animateSidebarLayoutChanges,
  sidebarMarkerId,
  type SidebarListMarker,
} from "../Sidebar.logic";
import { ProviderInstanceIcon } from "../chat/ProviderInstanceIcon";
import type { EnvironmentId } from "@t3tools/contracts";
import { T, Var } from "gt-react";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import {
  RunClock,
  SIDEBAR_SORTABLE_DRAG_DISABLED,
  type SidebarProviderEntry,
} from "./SidebarThreadRow";

function SortableSidebarMarker(props: {
  marker: SidebarListMarker;
  className?: string;
  children?: ReactNode;
  revealOverflow?: boolean;
  "data-testid"?: string;
}) {
  const { node, setNodeRef, transform, transition } = useSortable({
    id: sidebarMarkerId(props.marker),
    disabled: SIDEBAR_SORTABLE_DRAG_DISABLED,
    animateLayoutChanges: animateSidebarLayoutChanges,
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- keeps the projected drop box inside the scroll viewport as drag transforms move it
  useLayoutEffect(() => {
    if (props.revealOverflow && transform?.y !== undefined) {
      node.current?.firstElementChild?.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  }, [node, props.revealOverflow, transform?.y]);
  return (
    <li
      ref={setNodeRef}
      data-thread-selection-safe
      data-testid={props["data-testid"]}
      className={cn("list-none", props.className)}
      style={{
        transform: CSS.Translate.toString(transform),
        transition: props.marker.endsWith("-placeholder") ? "none" : transition,
        visibility: transform?.scaleY === 0 ? "hidden" : undefined,
      }}
    >
      {props.children}
    </li>
  );
}

export function SidebarSectionPlaceholder(props: {
  marker: "active-placeholder" | "settled-placeholder";
  label: string;
  showHint: boolean;
  isDropTarget: boolean;
}) {
  return (
    <SortableSidebarMarker
      marker={props.marker}
      data-testid={`sidebar-${props.marker}`}
      className="relative mx-0.5 -mb-px h-0"
      // Revealing on every drag scrolls the list out from under the pointer.
      revealOverflow={
        props.marker === "settled-placeholder" && props.showHint && props.isDropTarget
      }
    >
      {props.showHint ? (
        <div
          className={cn(
            "absolute inset-x-0 top-0 flex h-9 items-center justify-center rounded-md border border-dashed border-sidebar-foreground/25 text-xs text-sidebar-foreground/80",
            props.isDropTarget && "border-primary/40 bg-primary/5 text-primary",
          )}
        >
          {props.label}
        </div>
      ) : null}
    </SortableSidebarMarker>
  );
}

export function SidebarDragBoundary(props: {
  marker: "pinned-header" | "pinned-divider";
  label: string;
  visible: boolean;
  isDropTarget: boolean;
}) {
  return (
    <SortableSidebarMarker
      marker={props.marker}
      data-testid={`sidebar-${props.marker}`}
      className={cn("pointer-events-none relative -mb-px", props.visible ? "h-9 pt-3" : "h-0")}
    >
      {props.visible && (
        <div
          className={cn(
            "flex h-6 items-center rounded-lg px-2.5 text-2xs font-semibold tracking-thread-heading",
            props.isDropTarget ? "bg-info/12 text-info" : "text-sidebar-muted-foreground",
          )}
        >
          {props.label}
        </div>
      )}
    </SortableSidebarMarker>
  );
}

export function SidebarSectionHeader(props: {
  marker: "snoozed-header" | "settled-header";
  label: string;
  /** A muted trailing count. */
  count: number;
  className?: string;
  dragging?: boolean;
  isDropTarget?: boolean;
  toggle: { expanded: boolean; onToggle: () => void };
}) {
  const shelf = props.marker === "snoozed-header" ? "snoozed" : "settled";
  return (
    <SortableSidebarMarker
      marker={props.marker}
      data-testid={`sidebar-${props.marker}`}
      className={cn("relative mt-1 h-8 pt-2", props.className)}
    >
      <CollapsibleSectionHeader
        variant="shelf"
        data-sidebar-row={`shelf:${shelf}`}
        onClick={props.toggle.onToggle}
        expanded={props.toggle.expanded}
        tone={props.isDropTarget ? "accent" : props.dragging ? "emphasized" : "muted"}
        data-testid={`sidebar-${shelf}-shelf-toggle`}
        accessory={<span className="font-medium tabular-nums">{props.count}</span>}
      >
        {props.label}
      </CollapsibleSectionHeader>
    </SortableSidebarMarker>
  );
}

export function SidebarWorkingDock(props: {
  label: string;
  count: number;
  expanded: boolean;
  onToggle: () => void;
  agents: ReadonlyArray<SidebarProviderEntry>;
  /** The run that has gone longest, shown as its clock in the header. */
  longestRun: { environmentId: EnvironmentId; startedAt: string; title: string } | null;
  dragging: boolean;
  children: ReactNode;
}) {
  const [stuck, setStuck] = useState(false);
  // The following marker stays in the flow while the drawer is stuck above the scroll fade.
  const observeEnd = (end: HTMLLIElement) => {
    const viewport = end.closest("[data-slot=scroll-area-viewport]");
    if (!viewport) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.rootBounds) setStuck(entry.boundingClientRect.top >= entry.rootBounds.bottom);
      },
      { root: viewport },
    );
    observer.observe(end);
    return () => observer.disconnect();
  };
  const docked = stuck && !props.dragging;
  const pill = docked && !props.expanded;
  return (
    <>
      <li
        className={cn(
          "mt-auto list-none",
          !props.dragging && "sticky bottom-(--fade-size) z-[2] bg-sidebar",
          docked &&
            "before:pointer-events-none before:absolute before:inset-x-0 before:bottom-full before:h-8 before:bg-linear-to-t before:from-sidebar before:to-transparent after:absolute after:inset-x-0 after:top-full after:-z-10 after:h-(--fade-size) after:bg-sidebar",
        )}
      >
        <ul>
          <SortableSidebarMarker
            marker="working-header"
            data-testid="sidebar-working-header"
            className="pt-3"
          >
            <button
              type="button"
              data-sidebar-row="shelf:working"
              data-testid="sidebar-working-shelf-toggle"
              aria-expanded={props.expanded}
              onClick={props.onToggle}
              className={cn(
                "group/dock flex w-full cursor-pointer items-center gap-1.5 rounded-xl px-2.5 text-start text-2xs font-semibold tracking-thread-heading transition-[height,background-color,color,box-shadow] duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/70 motion-reduce:transition-none",
                pill
                  ? "h-9.5 gap-2 bg-sidebar-foreground/5 ps-2 text-thread-control tracking-normal text-sidebar-foreground shadow-working inset-ring inset-ring-sidebar-border hover:bg-sidebar-foreground/8"
                  : "h-7 text-sidebar-muted-foreground hover:text-(--sidebar-read)",
              )}
            >
              {pill && <WorkingDockAgents agents={props.agents} />}
              <span className="min-w-0 truncate">{props.label}</span>
              {props.longestRun && (
                <SharedTooltipTrigger
                  render={
                    <span
                      // The live clock stays out of the toggle's accessible name.
                      aria-hidden
                      className={cn(
                        "ms-auto inline-flex shrink-0 items-center gap-1.25 tabular-nums",
                        pill
                          ? "text-xs font-semibold text-sidebar-foreground/75"
                          : "order-last font-medium text-sidebar-muted-foreground",
                      )}
                    />
                  }
                  side="top"
                  label={
                    <T>
                      Longest run: <Var>{props.longestRun.title}</Var>
                    </T>
                  }
                >
                  <RunClock
                    environmentId={props.longestRun.environmentId}
                    startedAt={props.longestRun.startedAt}
                    sweepClassName="size-2.5 text-info"
                  />
                </SharedTooltipTrigger>
              )}
              <span
                className={cn(
                  "shrink-0 tabular-nums",
                  props.longestRun ? (pill ? "ms-1" : "ms-2") : "ms-auto",
                  pill
                    ? "rounded-full bg-info/14 px-1.75 py-px text-2xs leading-3.75 font-semibold text-info-foreground"
                    : "order-last font-medium",
                )}
              >
                {props.count}
              </span>
              <ChevronDownIcon
                aria-hidden
                className={cn(
                  "size-3 shrink-0 transition-transform motion-reduce:transition-none",
                  pill
                    ? "size-3.5 rotate-180 text-sidebar-muted-foreground group-hover/dock:-translate-y-px"
                    : !props.expanded && "-rotate-90",
                )}
              />
            </button>
          </SortableSidebarMarker>
        </ul>
        <Collapsible open={props.expanded}>
          <CollapsiblePanel inert={!props.expanded} motion="drawer">
            <ul className="flex max-h-[min(45dvh,18.75rem)] flex-col gap-px overflow-y-auto pb-0.5 [scrollbar-width:none]">
              {props.children}
            </ul>
          </CollapsiblePanel>
        </Collapsible>
      </li>
      <li ref={observeEnd} aria-hidden className="pointer-events-none -my-px h-px list-none" />
    </>
  );
}

function WorkingDockAgents(props: { agents: ReadonlyArray<SidebarProviderEntry> }) {
  if (props.agents.length === 0) return null;
  return (
    <span aria-hidden className="flex shrink-0 items-center">
      {props.agents.map((agent, index) => (
        <span
          key={agent.driverKind}
          className={cn(
            "grid size-5 place-items-center rounded-full bg-sidebar ring-2 ring-sidebar",
            index > 0 && "-ms-1.75",
          )}
        >
          <ProviderInstanceIcon
            driverKind={agent.driverKind}
            displayName={agent.displayName}
            accentColor={agent.accentColor}
            acpRegistryAgentId={agent.acpRegistryAgentId}
            acpRegistryIconUrl={agent.acpRegistryIconUrl}
            size="compact"
          />
        </span>
      ))}
    </span>
  );
}
