import { type PointerEvent as ReactPointerEvent } from "react";
import { flushSync } from "react-dom";
import { type SensorProps } from "@dnd-kit/core";
import { getOwnerDocument, getWindow } from "@dnd-kit/utilities";
import { isPressMove } from "../lib/pressPointer";

type Options = {
  distance: number;
  onAttach: (sensor: SidebarPointerSensor) => void;
  onFinish: (started: boolean) => void;
  /** Return true to claim the move and hide this position from sorting. */
  onMove?: (point: { x: number; y: number }) => boolean;
  /** Return true to consume the release and cancel sorting. */
  onDrop?: (point: { x: number; y: number }) => boolean;
  commitReleasePosition?: boolean;
};

export class SidebarPointerSensor {
  static activators = [
    {
      eventName: "onPointerDown" as const,
      handler: ({ nativeEvent }: ReactPointerEvent) =>
        nativeEvent.isPrimary && nativeEvent.button === 0,
    },
  ];
  autoScrollEnabled = true;
  private phase: "pending" | "dragging" | "finished" = "pending";
  private readonly pointer: PointerEvent;
  private readonly document: Document;
  private readonly window: Window;

  constructor(private readonly props: Omit<SensorProps<Options>, "activeNode" | "context">) {
    this.pointer = props.event as PointerEvent;
    this.document = getOwnerDocument(this.pointer.target);
    this.window = getWindow(this.pointer.target);
    this.document.addEventListener("pointermove", this.move, { passive: false, capture: true });
    this.document.addEventListener("pointerup", this.end, { capture: true });
    this.document.addEventListener("pointercancel", this.pointerCancel, { capture: true });
    this.document.addEventListener("keydown", this.keydown, { capture: true });
    this.document.addEventListener("visibilitychange", this.visibilityChange);
    this.window.addEventListener("blur", this.cancel);
    this.window.addEventListener("pagehide", this.cancel);
    this.window.addEventListener("resize", this.cancel);
    this.document.addEventListener("dragstart", this.preventDefault);
    this.document.addEventListener("contextmenu", this.preventDefault);
    props.options.onAttach(this);
    props.onPending(props.active, { distance: props.options.distance }, this.coordinates());
  }

  private coordinates = () => ({ x: this.pointer.clientX, y: this.pointer.clientY });
  private preventDefault = (event: Event) => event.preventDefault();
  private clearClickSuppression = () => {
    this.document.removeEventListener("click", this.suppressClick, { capture: true });
    this.document.removeEventListener("pointerdown", this.clearClickSuppression, { capture: true });
  };
  private suppressClick = (event: Event) => {
    event.stopPropagation();
    this.clearClickSuppression();
  };
  private clearSelection = () => this.document.getSelection()?.removeAllRanges();

  private move = (event: PointerEvent) => {
    if (this.phase === "finished" || !isPressMove(this.pointer, event)) return;
    const coordinates = { x: event.clientX, y: event.clientY };
    // Desktop can report release on the final move. A missed release must not apply a sweep.
    if ((event.buttons & 1) === 0) {
      if (this.phase === "pending" || this.props.options.commitReleasePosition)
        return this.end(event);
      this.props.options.onDrop?.(coordinates);
      return this.cancel();
    }
    if (this.phase === "pending") {
      const offset = {
        x: event.clientX - this.pointer.clientX,
        y: event.clientY - this.pointer.clientY,
      };
      if (Math.hypot(offset.x, offset.y) <= this.props.options.distance) {
        this.props.onPending(
          this.props.active,
          { distance: this.props.options.distance },
          this.coordinates(),
          offset,
        );
        return;
      }
      this.phase = "dragging";
      this.document.addEventListener("click", this.suppressClick, { capture: true });
      this.document.addEventListener("selectionchange", this.clearSelection);
      this.clearSelection();
      this.props.onStart(this.coordinates());
    }
    if (this.phase === "dragging") {
      if (event.cancelable) event.preventDefault();
      if (this.props.options.onMove?.(coordinates) === true) return;
      this.props.onMove(coordinates);
    }
  };

  private end = (event: PointerEvent) => {
    if (event.pointerId !== this.pointer.pointerId) return;
    if (this.phase === "dragging") {
      const point = { x: event.clientX, y: event.clientY };
      if (this.props.options.onDrop?.(point)) return this.cancel();
      // A fast release can beat React's last pointermove commit. Measure the release before dnd-kit ends.
      if (this.props.options.commitReleasePosition) flushSync(() => this.props.onMove(point));
    }
    this.finish(false);
  };
  private pointerCancel = (event: PointerEvent) => {
    if (event.pointerId === this.pointer.pointerId) this.cancel();
  };
  private keydown = (event: KeyboardEvent) => {
    if (event.key !== "Escape") return;
    // A cancelled drag claims the key so page-level Escape handlers leave it alone.
    if (this.phase === "dragging") event.preventDefault();
    this.cancel();
  };
  private visibilityChange = () => {
    if (this.document.hidden) this.cancel();
  };
  cancel = () => this.finish(true);

  private finish(cancelled: boolean) {
    if (this.phase === "finished") return;
    const aborted = this.phase === "pending";
    this.phase = "finished";
    this.document.removeEventListener("pointermove", this.move, { capture: true });
    this.document.removeEventListener("pointerup", this.end, { capture: true });
    this.document.removeEventListener("pointercancel", this.pointerCancel, { capture: true });
    this.document.removeEventListener("keydown", this.keydown, { capture: true });
    this.document.removeEventListener("visibilitychange", this.visibilityChange);
    this.window.removeEventListener("blur", this.cancel);
    this.window.removeEventListener("pagehide", this.cancel);
    this.window.removeEventListener("resize", this.cancel);
    this.document.removeEventListener("dragstart", this.preventDefault);
    this.document.removeEventListener("contextmenu", this.preventDefault);
    this.document.removeEventListener("selectionchange", this.clearSelection);
    // Suppress the eventual click after cancellation; a fresh pointerdown clears suppression after
    // out-of-document release.
    if (!aborted || cancelled) {
      this.document.addEventListener("click", this.suppressClick, { capture: true });
      this.document.addEventListener("pointerdown", this.clearClickSuppression, { capture: true });
    }
    try {
      // Release the preview before dnd-kit clears transforms; end/cancel events may be omitted before first
      // layout.
      this.props.options.onFinish(!aborted);
    } finally {
      if (aborted) this.props.onAbort(this.props.active);
      if (cancelled) this.props.onCancel();
      else this.props.onEnd();
    }
  }
}

const LONG_PRESS_MS = 450;
const LONG_PRESS_SLOP = 6;

/**
 * Calls `onLongPress` once a plain primary press rests in place. The press's own click and
 * context menu are swallowed, including the context menu touch browsers raise for a hold.
 */
export function startLongPress(event: ReactPointerEvent, onLongPress: () => void): void {
  if (
    !event.isPrimary ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  ) {
    return;
  }
  const doc = event.currentTarget.ownerDocument;
  const view = doc.defaultView;
  const { clientX: x, clientY: y, pointerId, pointerType } = event;
  const swallow = (next: Event) => {
    next.preventDefault();
    next.stopPropagation();
  };
  const release = () => {
    doc.removeEventListener("click", swallow, true);
    doc.removeEventListener("contextmenu", swallow, true);
    doc.removeEventListener("pointerdown", release, true);
    doc.removeEventListener("keydown", release, true);
  };
  const stop = () => {
    view?.clearTimeout(timer);
    doc.removeEventListener("pointermove", move, true);
    doc.removeEventListener("pointerup", stop, true);
    doc.removeEventListener("pointercancel", stop, true);
    doc.removeEventListener("contextmenu", early, true);
    doc.removeEventListener("scroll", stop, true);
    view?.removeEventListener("blur", stop);
  };
  const fire = () => {
    stop();
    doc.addEventListener("click", swallow, true);
    doc.addEventListener("contextmenu", swallow, true);
    doc.addEventListener("pointerdown", release, true);
    doc.addEventListener("keydown", release, true);
    navigator.vibrate?.(8);
    onLongPress();
  };
  const move = (next: PointerEvent) => {
    if (next.pointerId !== pointerId) return;
    if (Math.hypot(next.clientX - x, next.clientY - y) > LONG_PRESS_SLOP) stop();
  };
  // Some touch browsers raise their hold menu before our timer; the hold wins.
  const early = (next: Event) => {
    if (pointerType === "mouse") return stop();
    swallow(next);
    fire();
  };
  const timer = view?.setTimeout(fire, LONG_PRESS_MS);
  doc.addEventListener("pointermove", move, true);
  doc.addEventListener("pointerup", stop, true);
  doc.addEventListener("pointercancel", stop, true);
  doc.addEventListener("contextmenu", early, true);
  doc.addEventListener("scroll", stop, true);
  view?.addEventListener("blur", stop);
}
