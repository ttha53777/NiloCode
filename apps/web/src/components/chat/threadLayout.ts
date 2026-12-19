import { parseScopedThreadKey } from "@t3tools/client-runtime/environment";
import * as Schema from "effect/Schema";

const storageKey = "nilocode.thread-layout.v1";
const Layout = Schema.Struct({
  keys: Schema.Array(Schema.String),
  stacked: Schema.Boolean,
  splitLeft: Schema.Boolean,
  focus: Schema.Boolean,
  x: Schema.Finite,
  y: Schema.Finite,
});
const decodeLayout = Schema.decodeSync(Schema.fromJsonString(Layout));
export type ThreadLayout = typeof Layout.Type;
export type Side = "left" | "right" | "top" | "bottom";

export function singleThread(key: string): ThreadLayout {
  return { keys: [key], stacked: false, splitLeft: false, focus: false, x: 0.5, y: 0.5 };
}

export function restoreLayout(key: string): ThreadLayout {
  try {
    const saved = sessionStorage.getItem(storageKey);
    if (!saved) return singleThread(key);
    const layout = decodeLayout(saved);
    if (
      layout &&
      layout.keys.includes(key) &&
      layout.keys.length <= 4 &&
      new Set(layout.keys).size === layout.keys.length &&
      layout.keys.every((k) => parseScopedThreadKey(k)) &&
      [layout.x, layout.y].every((n) => n > 0 && n < 1)
    )
      return layout;
  } catch {
    // A stale layout or unavailable browser storage must not block opening the route.
  }
  return singleThread(key);
}

export function saveLayout(layout: ThreadLayout) {
  try {
    if (layout.keys.length > 1) sessionStorage.setItem(storageKey, JSON.stringify(layout));
    else sessionStorage.removeItem(storageKey);
  } catch {
    // Private windows may disallow storage.
  }
}

export function addThread(
  layout: ThreadLayout,
  key: string,
  target: string,
  side: Side,
  quadrant?: number,
): ThreadLayout {
  const keys = [...layout.keys];
  const source = keys.indexOf(key);
  const at = keys.indexOf(target);
  if (at < 0 || source === at) return layout;
  if (source >= 0) {
    keys[source] = target;
    keys[at] = key;
    return { ...layout, keys };
  }
  if (keys.length >= 4) return layout;
  const before = side === "left" || side === "top";
  const stacked = side === "top" || side === "bottom";
  let splitLeft = false;
  if (keys.length === 1) keys.splice(before ? 0 : 1, 0, key);
  else if (keys.length === 2) {
    splitLeft = stacked ? at === 0 : side === "left";
    if (at === 0) keys.reverse();
    keys.splice(before ? 1 : 2, 0, key);
  } else {
    // Keep both short panes in place unless the pointer requests their quadrant.
    const [tall, upper, lower] = keys;
    const slot = quadrant ?? (before ? 0 : 2) + (layout.splitLeft ? 1 : 0);
    const free = (slot < 2 ? 0 : 2) + (layout.splitLeft ? 1 : 0);
    const grid = layout.splitLeft ? [upper!, tall!, lower!, tall!] : [tall!, upper!, tall!, lower!];
    grid[free] = grid[slot]!;
    grid[slot] = key;
    keys.splice(0, 3, ...grid);
  }
  return {
    ...layout,
    keys,
    splitLeft,
    stacked,
    focus: false,
    x: keys.length === 4 ? layout.x : 0.5,
    y: keys.length === 4 ? layout.y : 0.5,
  };
}

export function removeThread(layout: ThreadLayout, key: string): ThreadLayout {
  const keys = layout.keys.filter((k) => k !== key);
  if (keys.length === 1) return singleThread(keys[0]!);
  if (layout.keys.length === 4) {
    const index = layout.keys.indexOf(key);
    const tall = layout.keys[(index + 2) % 4]!;
    return {
      ...layout,
      splitLeft: index % 2 === 1,
      keys: [tall, ...keys.filter((k) => k !== tall)],
    };
  }
  if (layout.splitLeft && layout.keys[0] !== key) keys.reverse();
  return { ...layout, keys, stacked: layout.keys[0] === key, x: 0.5, y: 0.5 };
}

export function paneBounds(layout: ThreadLayout, index: number) {
  const n = layout.keys.length;
  const cols = n > 2 || (n === 2 && !layout.stacked);
  const rows = n > 2 || (n === 2 && layout.stacked);
  const right = n === 3 ? (layout.splitLeft ? index === 0 : index > 0) : index % 2 === 1;
  const bottom = n === 2 ? index === 1 : index >= 2;
  return {
    left: cols && right ? layout.x : 0,
    right: cols && !right ? 1 - layout.x : 0,
    top: rows && bottom ? layout.y : 0,
    bottom: rows && !bottom && !(n === 3 && index === 0) ? 1 - layout.y : 0,
  };
}
