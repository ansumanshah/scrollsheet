import * as React from "react";

import type { SheetContextValue } from "../context";
import type { geometryFor as geometryForFn, mapScroll as mapScrollFn } from "../motion/geometry";
import type { ScrollAnimation } from "../motion/scroll-animator";
import type { DetentSpec, ResolvedDetent } from "./detents";
import type { jumpScroll as jumpScrollFn, Phase } from "./content-helpers";

export interface UseContentMorphInput {
  phase: Phase;
  phaseRef: React.RefObject<Phase>;
  bodyRef: React.RefObject<HTMLDivElement | null>;
  trackRef: React.RefObject<HTMLDivElement | null>;
  ctxRef: React.RefObject<SheetContextValue>;
  /** fill stretches body itself, so its box stops reflecting content — observe its children instead. */
  fill: boolean;
  maxDetentRef: React.RefObject<number>;
  animRef: React.RefObject<ScrollAnimation | null>;
  measure: (rebuildSnapStops?: boolean) => void;
  resolveSpec: (spec: DetentSpec) => ResolvedDetent | undefined;
  syncSnapStops: () => void;
  startTween: (
    track: HTMLElement,
    target: number,
    axis: "x" | "y",
    suspendSnap?: boolean | (() => void),
  ) => ScrollAnimation;
  /** Core helpers arrive as props: a static value edge would chain this
   *  lazy chunk back to the core (lazy-chunk-imports.test.ts). */
  geometryFor: typeof geometryForFn;
  mapScroll: typeof mapScrollFn;
  jumpScroll: typeof jumpScrollFn;
}

/**
 * Animates detent travel when the panel's content height changes: switching
 * views inside the sheet springs to the new height instead of jumping.
 *
 * Not a CSS height transition, so `calc-size()`/`interpolate-size` (see
 * env.ts's `calcSize`) has no purchase here: the panel's box height is
 * `--scrollsheet-max-detent`, an explicit measured px written by measure()
 * every call, never the `auto` keyword — the visible "grow/shrink" is
 * `track.scrollTop` translating the panel within the oversized canvas (core
 * .css), and that scroll offset also has to stay the single source of truth
 * for drag/snap/nested-scroll-boundary state throughout the transition, not
 * just at its end. A native keyword-interpolated height transition would run
 * independently of that scroll position, desyncing the visual size from the
 * actual scrollable/snap geometry for the whole animation.
 */
export function useContentMorph({
  phase,
  phaseRef,
  bodyRef,
  trackRef,
  ctxRef,
  fill,
  maxDetentRef,
  animRef,
  measure,
  resolveSpec,
  syncSnapStops,
  startTween,
  geometryFor,
  mapScroll,
  jumpScroll,
}: UseContentMorphInput): void {
  React.useEffect(() => {
    if (phase !== "open" || typeof ResizeObserver === "undefined") return;
    const body = bodyRef.current;
    const track = trackRef.current;
    if (!body || !track) return;
    let raf = 0;
    let stretched: unknown;
    let endHold: (() => void) | undefined;

    const tween = (rawTarget: number, axis: "x" | "y") => {
      endHold?.();
      // A hold leaves snap off, and the animator restores what it finds.
      track.style.scrollSnapType = "";
      startTween(track, rawTarget, axis, hold).finished.finally(syncSnapStops);
    };

    // A press freezes the morph where it is, so the press lands on what it
    // aimed at, and the morph resumes on release. A pan cancels the pointer
    // and rides native snap, against stops already rebuilt by then.
    const hold = () => {
      const held = animRef.current;
      const end = (event: Event) => {
        // A move with no button down means the release was never delivered.
        // Mouse only: a touch has no hover moves, and a second pointer's say nothing.
        const move = event.type === "pointermove" && (event as PointerEvent);
        if (move && (move.pointerType !== "mouse" || move.buttons)) return;
        endHold?.();
        // A committed drag owns snap and the outcome.
        if (track.closest("[data-scrollsheet-dragging]")) return;
        const geometry = geometryFor(ctxRef.current.side);
        const target = resolveSpec(ctxRef.current.activeDetent);
        if (event.type !== "pointercancel" && target && animRef.current === held) {
          tween(mapScroll(target.height, maxDetentRef.current, geometry.sign), geometry.axis);
        } else {
          track.style.scrollSnapType = "";
        }
      };
      endHold = () => {
        endHold = undefined;
        removeEventListener("pointerup", end, true);
        removeEventListener("pointercancel", end, true);
        removeEventListener("pointermove", end, true);
      };
      addEventListener("pointermove", end, true);
      addEventListener("pointerup", end, true);
      addEventListener("pointercancel", end, true);
    };

    const scheduleMorph = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        if (phaseRef.current !== "open") return;
        // A footer mounting inside a display:contents wrapper fires no watched
        // childList, only this resize of the still-unstretched body.
        if (!stretched && body.querySelector("[data-scrollsheet-footer]")) {
          observer.disconnect();
          observeBody();
        }
        const geometry = geometryFor(ctxRef.current.side);
        const before = maxDetentRef.current;
        const dragging = track.closest("[data-scrollsheet-dragging]");
        const raw = track[geometry.scrollProp];
        // false: defer the snap-stop DOM rebuild to syncSnapStops() below,
        // once the new scroll position has actually landed — see that
        // function's doc comment for why rebuilding it inline here (measure's
        // default) can misfire settle() into dismissing the sheet.
        measure(false);
        // A committed drag holds snap off and lands the sheet itself: a tween
        // here would fight the pointer and turn snap back on under it.
        if (maxDetentRef.current === before || dragging) {
          // Sides that scroll from the far end keep the same px revealed.
          if (dragging) {
            jumpScroll(
              track,
              geometry.axis,
              mapScroll(mapScroll(raw, before, geometry.sign), maxDetentRef.current, geometry.sign),
            );
          }
          // Safe against a mid-transit tween only because the tween below
          // always suspends snap for its whole duration — a non-suspended
          // tween path would let this rebuild re-snap mid-mutation.
          syncSnapStops();
          return;
        }
        const target = resolveSpec(ctxRef.current.activeDetent);
        if (!target) {
          syncSnapStops();
          return;
        }
        const rawTarget = mapScroll(target.height, maxDetentRef.current, geometry.sign);
        if (Math.abs(track[geometry.scrollProp] - rawTarget) <= 2) {
          syncSnapStops();
          return;
        }
        animRef.current?.cancel();
        // Reduced motion: land on the new height in one frame instead of
        // tweening — same bookkeeping (syncSnapStops) as the animated path's
        // `finished.finally`, just not deferred behind a spring.
        const reduced =
          typeof matchMedia === "function" &&
          matchMedia("(prefers-reduced-motion: reduce)").matches;
        if (reduced) {
          jumpScroll(track, geometry.axis, rawTarget);
          syncSnapStops();
          return;
        }
        tween(rawTarget, geometry.axis);
      });
    };

    const observer = new ResizeObserver(scheduleMorph);
    // ResizeObserver never reports for elements that weren't observed when
    // they appeared (or that left the DOM) — childList changes both re-sync
    // the watch set and are themselves content-height changes.
    const mutation = new MutationObserver(() => {
      observer.disconnect();
      observeBody();
      scheduleMorph();
    });
    // Mirrors measure()'s own switch: once fill or a footer stretches body, its
    // box no longer changes with content, so the observer watches every direct
    // child — the same set the stretch-neutralized measurement reads. A
    // single-child watch missed changes in later children (a second view
    // mounting, a list growing) and left the panel at a stale height. A
    // display:contents wrapper has no box to observe, so its children stand in
    // and its childList is watched like body's.
    const observeChildren = (parent: Element) => {
      mutation.observe(parent, { childList: true });
      for (const child of parent.children) {
        if (getComputedStyle(child).display === "contents") observeChildren(child);
        else observer.observe(child);
      }
    };
    const observeBody = () => {
      stretched = fill || body.querySelector("[data-scrollsheet-footer]");
      if (stretched) observeChildren(body);
      else observer.observe(body);
    };
    mutation.observe(body, { childList: true });
    observeBody();
    // Reconcile: a resize landing before this chunk resolved left a stale
    // height; the scheduled morph no-ops when nothing changed.
    scheduleMorph();
    return () => {
      mutation.disconnect();
      observer.disconnect();
      if (raf) cancelAnimationFrame(raf);
      if (endHold) {
        endHold();
        track.style.scrollSnapType = "";
      }
    };
  }, [
    phase,
    fill,
    measure,
    resolveSpec,
    syncSnapStops,
    startTween,
    geometryFor,
    mapScroll,
    jumpScroll,
  ]);
}

/** Null-rendering mount surface for the lazy chunk. */
export function ContentMorphFeature(props: UseContentMorphInput): null {
  useContentMorph(props);
  return null;
}
