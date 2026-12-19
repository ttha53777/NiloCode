import { filterSearchableThreads } from "@t3tools/client-runtime/state/thread-search";
import { scopeThreadRef, scopedThreadKey } from "@t3tools/client-runtime/environment";
import { useGT } from "gt-react";
import {
  Columns2Icon,
  SquareSplitHorizontalIcon,
  Rows2Icon,
  LayoutGridIcon,
  Maximize2Icon,
  Minimize2Icon,
  XIcon,
} from "lucide-react";
import { createContext, use, useState } from "react";
import { useVisibleThreadShells } from "../../state/entities";
import { isThreadPoppedOut } from "../../threadPopoutStore";
import { Button } from "../ui/button";
import {
  Menu,
  MenuTrigger,
  MenuPopup,
  MenuItem,
  MenuItemLabel,
  MenuSeparator,
  MenuSearchInput,
} from "../ui/menu";
import type { ThreadLayout } from "./threadLayout";

export const ThreadPaneContext = createContext<{
  layout: ThreadLayout;
  canAdd: boolean;
  canArrange: boolean;
  compact: boolean;
  select: (key: string) => void;
  close: () => void;
  focus: () => void;
  arrange: (stacked: boolean) => void;
  add: (key: string) => void;
} | null>(null);

export function ThreadPaneControls() {
  const pane = use(ThreadPaneContext);
  const gt = useGT();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const shells = useVisibleThreadShells(open);
  if (!pane || (!pane.canAdd && pane.layout.keys.length === 1)) return null;
  const { layout, close, focus, arrange, add } = pane;
  const count = layout.keys.length;
  const Icon = count > 2 ? LayoutGridIcon : layout.stacked ? Rows2Icon : SquareSplitHorizontalIcon;
  const candidates = pane.compact
    ? shells.filter((thread) =>
        layout.keys.includes(scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id))),
      )
    : filterSearchableThreads(shells)
        .filter((thread) => {
          const ref = scopeThreadRef(thread.environmentId, thread.id);
          return (
            !thread.archivedAt &&
            !thread.deletedAt &&
            !layout.keys.includes(scopedThreadKey(ref)) &&
            !isThreadPoppedOut(ref) &&
            thread.title.toLowerCase().includes(search.trim().toLowerCase())
          );
        })
        .slice(0, 12);
  return (
    <>
      <Menu
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          setSearch("");
        }}
      >
        <MenuTrigger
          render={
            <Button
              size="icon-xs"
              variant="ghost"
              aria-label={gt`Thread layout`}
              title={gt`Thread layout`}
            />
          }
        >
          <Icon className="size-4" />
        </MenuTrigger>
        <MenuPopup align="end" finalFocus={false}>
          {count === 2 && pane.canArrange && (
            <>
              <MenuItem onClick={() => arrange(false)}>
                <Columns2Icon />
                {gt`Side by side`}
              </MenuItem>
              <MenuItem onClick={() => arrange(true)}>
                <Rows2Icon />
                {gt`Stacked`}
              </MenuItem>
              <MenuSeparator />
            </>
          )}
          {count > 1 && !pane.compact && (
            <MenuItem onClick={focus}>
              {layout.focus ? <Minimize2Icon /> : <Maximize2Icon />}
              {layout.focus ? gt`Show all views` : gt`Focus this view`}
            </MenuItem>
          )}
          {count === 4 && <MenuItem disabled>{gt`Close a view to add another thread`}</MenuItem>}
          {(pane.canAdd || pane.compact) && (
            <>
              {pane.canAdd && (
                <MenuSearchInput
                  placeholder={gt`Add a thread`}
                  aria-label={gt`Add a thread`}
                  value={search}
                  onChange={(e) => setSearch(e.currentTarget.value)}
                />
              )}
              {candidates.map((thread) => {
                const key = scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id));
                return (
                  <MenuItem key={key} onClick={() => (pane.compact ? pane.select(key) : add(key))}>
                    <MenuItemLabel>
                      <span className="block max-w-64 truncate">{thread.title || gt`Thread`}</span>
                    </MenuItemLabel>
                  </MenuItem>
                );
              })}
              {candidates.length === 0 && <MenuItem disabled>{gt`No other threads`}</MenuItem>}
            </>
          )}
        </MenuPopup>
      </Menu>
      {count > 1 && (
        <Button
          size="icon-xs"
          variant="ghost"
          data-close-pane=""
          aria-label={gt`Close view`}
          title={gt`Close view`}
          onClick={close}
        >
          <XIcon className="size-3.5" />
        </Button>
      )}
    </>
  );
}
