"use client"

import * as React from "react"
import { flushSync } from "react-dom"
import { Sheet, spring } from "scrollsheet"

interface LightboxItem {
  id: string
  /** Full-size image shown in the viewer. */
  src: string
  alt: string
  /** Intrinsic size of `src`; the stage fits the photo at this aspect ratio. */
  width: number
  height: number
  /** Smaller image for grids and the thumbnail strip. Falls back to `src`. */
  thumb?: string
  title?: string
  description?: string
}

interface LightboxLabels {
  viewer: string
  photos: string
  choose: string
  zoom: string
  zoomIn: string
  zoomOut: string
  close: string
  previous: string
  next: string
  /** Accessible name of a grid thumbnail. */
  open: (item: LightboxItem) => string
}

interface LightboxApi {
  /**
   * Opens the viewer on `index`. Pass the pressed thumbnail so the photo
   * morphs out of it; without one, the element registered through
   * `thumbnail(index)` is used.
   */
  open: (index: number, thumbnail?: HTMLElement | null) => void
  /**
   * Props for a thumbnail element. Registering every thumbnail lets the
   * close morph and focus return land on the slide that is active at close,
   * and warms the full photo when the pointer or focus reaches it.
   */
  thumbnail: (index: number) => {
    ref: (element: HTMLElement | null) => void
    "aria-haspopup": "dialog"
  }
}

interface LightboxProps {
  items: readonly LightboxItem[]
  /** Render your own grid or triggers; call `api.open` from them. */
  children: (api: LightboxApi) => React.ReactNode
  /** Open slide, or null when closed. Pass it to control the viewer. */
  index?: number | null
  onIndexChange?: (index: number | null) => void
  labels?: Partial<LightboxLabels>
}

interface LightboxGridProps extends Omit<LightboxProps, "children"> {
  className?: string
}

interface ZoomControls {
  zoom: (factor: number) => void
  pan: (x: number, y: number) => void
}

interface LightboxSlideProps {
  item: LightboxItem
  active: boolean
  onZoomChange: (zoomed: boolean) => void
  onDismiss: () => void
  canInteract: () => boolean
  controlsRef?: React.Ref<ZoomControls>
}

const DEFAULT_LABELS: LightboxLabels = {
  viewer: "Photo viewer",
  photos: "Photos",
  choose: "Choose a photo",
  zoom: "Photo zoom",
  zoomIn: "Zoom in",
  zoomOut: "Zoom out",
  close: "Close viewer",
  previous: "Previous photo",
  next: "Next photo",
  open: (item) => `Open ${item.title ?? item.alt}`,
}

const MORPH_NAME = "lightbox-photo"
const MAX_ZOOM = 3.5
const TAP_ZOOM = 2.4
const PULL_SLOP = 10
const PULL_DISMISS_DISTANCE = 112
// Cap on how long a tap waits for the full photo to decode before the morph
// starts anyway: an undecoded image would be captured as a blank frame.
const DECODE_BUDGET_MS = 500
const EXIT_DURATION_MS = 360
const FADE_DURATION_MS = 160
// The View Transition group runs a plain CSS timing function, so the sheet's
// own default spring is compiled to linear() once and handed over as a
// custom property (pseudo-elements take no inline style).
const MORPH_SPRING = spring({ stiffness: 380, damping: 38, mass: 1 })

const S = (slot: string) => `[data-slot=lightbox-${slot}]`
const CONTENT = S("content")
const OPEN_DIALOG = `.scrollsheet-dialog[data-scrollsheet-state=open]:has(.scrollsheet-panel${CONTENT})`
const BAR_IN = "calc(var(--lightbox-morph-dur,280ms)*.6) var(--lightbox-morph-ease,ease-out) calc(var(--lightbox-morph-dur,280ms)*.3) both"

// Rules utility classes cannot express: view-transition pseudo-elements,
// :has() on the library's dialog, scroll-snap and container-query sizing the
// gestures depend on, and the pull state set on the dialog from script.
const LIGHTBOX_CSS = `
:root{--lightbox-morph-dur:${MORPH_SPRING.durationMs}ms;--lightbox-morph-ease:${MORPH_SPRING.easing};--lightbox-exit-dur:${EXIT_DURATION_MS}ms;--lightbox-fade-dur:${FADE_DURATION_MS}ms}
${CONTENT}{--scrollsheet-travel:none;--scrollsheet-desktop-margin:0px;--scrollsheet-max-inline:none;--scrollsheet-radius:0px;--scrollsheet-shadow:none;--scrollsheet-safe-area:0px;--scrollsheet-bg:transparent;display:flex;flex-direction:column;width:100%;margin-inline:0;padding:0;background:transparent}
.scrollsheet-dialog:has(${CONTENT}){--scrollsheet-backdrop:#000}
${OPEN_DIALOG} .scrollsheet-backdrop{animation:none;opacity:1;transition:opacity var(--lightbox-morph-dur) var(--lightbox-morph-ease)}
${OPEN_DIALOG}:not(:has(${S("track")})) .scrollsheet-backdrop{opacity:0;transition:none}
@starting-style{.scrollsheet-dialog[data-scrollsheet-state=open] ${CONTENT}:not([data-lightbox-morph]){opacity:0}}
@media (prefers-reduced-motion:no-preference){${CONTENT}:not([data-lightbox-morph]){transition:opacity var(--lightbox-fade-dur) ease-out}}
${CONTENT} [data-scrollsheet-body]{display:flex;flex-direction:column;flex:1;min-height:0}
${S("track")}{direction:ltr;flex:1;min-height:0;display:flex;overflow-x:auto;overscroll-behavior-x:contain;scroll-snap-type:x mandatory;scrollbar-width:none;margin-block:calc(64px + env(safe-area-inset-top,0px)) calc(80px + env(safe-area-inset-bottom,0px))}
@media (min-width:768px){${S("track")}{margin-bottom:calc(124px + env(safe-area-inset-bottom,0px))}}
${S("track")}[data-zoomed]{overflow-x:hidden}
${S("track")}::-webkit-scrollbar,${S("zoom")}::-webkit-scrollbar{display:none}
${S("slide")}{flex:0 0 100%;min-width:100%;display:flex;scroll-snap-align:center;scroll-snap-stop:always}
${S("zoom")}{flex:1;min-width:0;min-height:0;overflow:hidden;touch-action:pan-x;container-type:size;cursor:zoom-in;scrollbar-width:none}
${S("zoom")}[data-zoomed]{overflow:auto;touch-action:pan-x pan-y;cursor:zoom-out}
${S("sizer")}{display:grid;place-items:center;width:100%;height:100%}
${S("media")}{width:calc(min(100cqw,100cqh * var(--lightbox-ratio)) * var(--lightbox-scale,1));aspect-ratio:var(--lightbox-ratio);transition:transform var(--lightbox-morph-dur) var(--lightbox-morph-ease)}
${S("photo")}{display:block;width:100%;height:100%;object-fit:cover;user-select:none;-webkit-user-drag:none}
${OPEN_DIALOG}[data-lightbox-pulling] .scrollsheet-backdrop,[data-lightbox-pulling] ${S("media")}{transition:none}
@media (prefers-reduced-motion:reduce){${OPEN_DIALOG} .scrollsheet-backdrop,${S("media")}{transition:none}}
::view-transition-group(${MORPH_NAME}){animation-duration:var(--lightbox-morph-dur,280ms);animation-timing-function:var(--lightbox-morph-ease,cubic-bezier(.16,1,.3,1))}
:root[data-lightbox-exiting]::view-transition-group(${MORPH_NAME}){animation-duration:var(--lightbox-exit-dur);animation-timing-function:cubic-bezier(.44,.58,0,1)}
:root[data-lightbox-exiting]::view-transition-old(root),:root[data-lightbox-exiting]::view-transition-new(root){animation-duration:var(--lightbox-exit-dur);animation-timing-function:cubic-bezier(.16,1,.3,1)}
:root[data-lightbox-exiting]::view-transition-image-pair(${MORPH_NAME}){overflow:clip;border-radius:10px}
:root[data-lightbox-exiting]::view-transition-old(${MORPH_NAME}){animation:none;inline-size:100%;block-size:100%;object-fit:cover;mix-blend-mode:normal}
:root[data-lightbox-exiting]::view-transition-new(${MORPH_NAME}){display:none}
[data-lightbox-morph] ${S("topbar")}{view-transition-name:lightbox-topbar}
[data-lightbox-morph] ${S("caption")}{view-transition-name:lightbox-caption}
@keyframes lightbox-top{from{opacity:0;transform:translateY(-10px)}}
@keyframes lightbox-bottom{from{opacity:0;transform:translateY(10px)}}
::view-transition-new(lightbox-topbar){animation:lightbox-top ${BAR_IN}}
::view-transition-old(lightbox-topbar){animation:lightbox-top 120ms ease-out reverse both}
::view-transition-new(lightbox-caption){animation:lightbox-bottom ${BAR_IN}}
::view-transition-old(lightbox-caption){animation:lightbox-bottom 120ms ease-out reverse both}
${S("topbar")}{position:absolute;inset:0 0 auto;z-index:1;display:flex;align-items:center;justify-content:space-between;padding:calc(10px + env(safe-area-inset-top,0px)) 14px 0;pointer-events:none}
${S("topbar")}>*{pointer-events:auto}
${S("nav")}{position:absolute;top:50%;z-index:1;translate:0 -50%}
[data-lightbox-nav=previous]{left:12px}
[data-lightbox-nav=next]{right:12px}
@media (max-width:767px){${S("nav")}{top:auto;bottom:calc(10px + env(safe-area-inset-bottom,0px));translate:none}}
${S("caption")}{position:absolute;inset:auto 0 0;padding:0 20px calc(12px + env(safe-area-inset-bottom,0px));text-align:center}
${S("strip")}{display:none}
@media (min-width:768px){${S("strip")}{display:flex;justify-content:center;gap:8px;margin-top:8px}}
[data-lightbox-pulling] :is(${S("topbar")},${S("nav")},${S("caption")}){opacity:0;visibility:hidden}
`

const TOOL =
  "grid size-11 place-items-center rounded-full border border-white/20 bg-neutral-900 p-0 text-neutral-100 hover:enabled:bg-neutral-800 disabled:text-neutral-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
const ZOOM_TOOL =
  "grid h-[42px] w-[43px] place-items-center border-0 bg-transparent p-0 text-neutral-100 hover:enabled:bg-neutral-800 disabled:text-neutral-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"

type DocumentWithVT = Document & {
  startViewTransition?: (update: () => void) => { finished: Promise<unknown> }
}

function reducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches
}

/** Never rejects: a broken image should still open. */
function decode(src: string): Promise<void> {
  const img = new Image()
  img.src = src
  return img.decode().catch(() => {})
}

function Icon({ d }: { d: string }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  )
}

const ZOOM_OUT_PATH = "M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0ZM16 16l4 4M8 10.5h5"
const ZOOM_IN_PATH = `${ZOOM_OUT_PATH}M10.5 8v5`

/**
 * Pinch, double-tap, ctrl+wheel and the zoom controls only set a zoom level;
 * the zoomed photo pans with the browser's own two-axis scroll. Live gestures
 * write styles directly so the gallery does not re-render at gesture rate.
 */
function LightboxSlide({ item, active, onZoomChange, onDismiss, canInteract, controlsRef }: LightboxSlideProps) {
  const scrollerRef = React.useRef<HTMLDivElement | null>(null)
  const sizerRef = React.useRef<HTMLDivElement | null>(null)
  const mediaRef = React.useRef<HTMLDivElement | null>(null)
  const scaleRef = React.useRef(1)
  const pointers = React.useRef(
    new Map<number, { x: number; y: number; startX: number; startY: number; moved: boolean }>(),
  )
  const pinchStart = React.useRef<{ dist: number; scale: number } | null>(null)
  const lastTap = React.useRef<{ t: number; x: number; y: number } | null>(null)
  const pull = React.useRef<{ id: number; x: number; y: number; dragging: boolean } | null>(null)
  const wheelPull = React.useRef({ distance: 0, timer: 0 })
  const [zoomed, setZoomed] = React.useState(false)

  const dialog = () => scrollerRef.current?.closest(".scrollsheet-dialog")

  const resetPull = () => {
    pull.current = null
    const host = dialog()
    host?.removeAttribute("data-lightbox-pulling")
    host?.querySelector<HTMLElement>("[data-scrollsheet-backdrop]")?.style.removeProperty("opacity")
    mediaRef.current?.style.removeProperty("transform")
  }

  const renderPull = (distance: number) => {
    const progress = Math.min(1, distance / PULL_DISMISS_DISTANCE)
    const host = dialog()
    const backdrop = host?.querySelector<HTMLElement>("[data-scrollsheet-backdrop]")
    host?.setAttribute("data-lightbox-pulling", "")
    if (backdrop) backdrop.style.opacity = String(1 - progress * 0.6)
    if (mediaRef.current) {
      mediaRef.current.style.transform = `translateY(${distance}px) scale(${1 - progress * 0.14})`
    }
  }

  const applyScale = (next: number, focus?: { x: number; y: number }) => {
    const scroller = scrollerRef.current
    const sizer = sizerRef.current
    if (!scroller || !sizer) return
    const prev = scaleRef.current
    scaleRef.current = next
    // Zooming in is instant so the focus-point scroll below lands on real
    // scroll range; only the release back toward 1 animates.
    sizer.style.transition =
      next < prev && !pinchStart.current
        ? "width 180ms cubic-bezier(0.16, 1, 0.3, 1), height 180ms cubic-bezier(0.16, 1, 0.3, 1)"
        : "none"
    sizer.style.width = `${next * 100}%`
    sizer.style.height = `${next * 100}%`
    sizer.style.setProperty("--lightbox-scale", String(next))
    if (focus) {
      // Keep the focus point under the finger or cursor.
      scroller.scrollLeft = ((scroller.scrollLeft + focus.x) * next) / prev - focus.x
      scroller.scrollTop = ((scroller.scrollTop + focus.y) * next) / prev - focus.y
    }
    const isZoomed = next > 1.001
    setZoomed(isZoomed)
    if (active) onZoomChange(isZoomed || pinchStart.current !== null)
  }

  // Paging away hands the zoom back.
  React.useEffect(() => {
    if (!active && scaleRef.current > 1) applyScale(1)
  })

  const toggleZoom = (x: number, y: number) => {
    if (canInteract()) applyScale(scaleRef.current > 1.001 ? 1 : TAP_ZOOM, { x, y })
  }

  React.useImperativeHandle(controlsRef, () => ({
    zoom(factor) {
      const scroller = scrollerRef.current
      if (!scroller || !canInteract()) return
      applyScale(Math.min(MAX_ZOOM, Math.max(1, scaleRef.current * factor)), {
        x: scroller.clientWidth / 2,
        y: scroller.clientHeight / 2,
      })
    },
    pan(x, y) {
      scrollerRef.current?.scrollBy({ left: x, top: y, behavior: "instant" })
    },
  }))

  // Trackpad pinch arrives as a cancelable ctrl+wheel; a non-passive listener
  // keeps the browser from zooming the page. A vertical pixel-mode wheel at
  // 1x is a trackpad pull-down.
  React.useEffect(() => {
    const scroller = scrollerRef.current
    if (!scroller || !active) return
    const wheel = wheelPull.current
    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey || event.metaKey) {
        event.preventDefault()
        if (!canInteract() || pull.current?.dragging || wheel.distance > 0) return
        const rect = scroller.getBoundingClientRect()
        applyScale(Math.min(MAX_ZOOM, Math.max(1, scaleRef.current * Math.exp(-event.deltaY * 0.012))), {
          x: event.clientX - rect.left,
          y: event.clientY - rect.top,
        })
        return
      }
      if (scaleRef.current > 1 || pinchStart.current || pointers.current.size || !canInteract()) return
      if (event.deltaMode !== WheelEvent.DOM_DELTA_PIXEL || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return
      if (event.deltaY < 0 && wheel.distance === 0) return
      event.preventDefault()
      wheel.distance = Math.max(0, wheel.distance + event.deltaY)
      renderPull(wheel.distance)
      window.clearTimeout(wheel.timer)
      wheel.timer = window.setTimeout(() => {
        const dismiss = wheel.distance >= PULL_DISMISS_DISTANCE
        wheel.distance = 0
        if (dismiss && canInteract()) onDismiss()
        else resetPull()
      }, 120)
    }
    scroller.addEventListener("wheel", onWheel, { passive: false })
    return () => scroller.removeEventListener("wheel", onWheel)
  })

  React.useEffect(() => () => window.clearTimeout(wheelPull.current.timer), [])

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!active || event.pointerType !== "touch" || !canInteract()) return
    const { clientX: x, clientY: y } = event
    pointers.current.set(event.pointerId, { x, y, startX: x, startY: y, moved: false })
    if (pointers.current.size === 1 && !zoomed && wheelPull.current.distance === 0) {
      pull.current = { id: event.pointerId, x, y, dragging: false }
    }
    if (pointers.current.size === 2) {
      resetPull()
      lastTap.current = null
      const [a, b] = [...pointers.current.values()]
      a!.moved = b!.moved = true
      pinchStart.current = { dist: Math.hypot(a!.x - b!.x, a!.y - b!.y), scale: scaleRef.current }
      // Freeze paging for the whole pinch, even before 1x is crossed.
      onZoomChange(true)
    }
  }

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const entry = pointers.current.get(event.pointerId)
    if (!entry) return
    entry.x = event.clientX
    entry.y = event.clientY
    entry.moved ||= Math.hypot(entry.x - entry.startX, entry.y - entry.startY) >= PULL_SLOP
    const gesture = pull.current
    if (gesture?.id === event.pointerId) {
      const dx = event.clientX - gesture.x
      const dy = event.clientY - gesture.y
      if (!gesture.dragging && Math.hypot(dx, dy) >= PULL_SLOP) {
        if (dy > Math.abs(dx)) gesture.dragging = true
        else {
          pull.current = null
          lastTap.current = null
        }
      }
      if (gesture.dragging) renderPull(Math.max(0, dy))
    }
    const start = pinchStart.current
    const scroller = scrollerRef.current
    if (!start || !scroller || pointers.current.size < 2) return
    const [a, b] = [...pointers.current.values()]
    const rect = scroller.getBoundingClientRect()
    const mid = { x: (a!.x + b!.x) / 2 - rect.left, y: (a!.y + b!.y) / 2 - rect.top }
    const dist = Math.hypot(a!.x - b!.x, a!.y - b!.y)
    // Live under-zoom to 0.7 gives the release something to settle back from.
    applyScale(Math.min(MAX_ZOOM, Math.max(0.7, (start.scale * dist) / Math.max(1, start.dist))), mid)
  }

  const endPointer = (event: React.PointerEvent<HTMLDivElement>) => {
    const wasPinch = pinchStart.current !== null
    const pointer = pointers.current.get(event.pointerId)
    pointers.current.delete(event.pointerId)
    const gesture = pull.current
    if (gesture?.id === event.pointerId) {
      if (gesture.dragging && event.type === "pointerup" && event.clientY - gesture.y >= PULL_DISMISS_DISTANCE) {
        pull.current = null
        lastTap.current = null
        onDismiss()
        return
      }
      resetPull()
    }
    if (wasPinch && pointers.current.size < 2) {
      pinchStart.current = null
      if (scaleRef.current < 1.15) applyScale(1)
      else onZoomChange(scaleRef.current > 1.001)
    }
    // Touch double-tap: two quick releases in nearly the same spot. Mouse and
    // trackpad use onDoubleClick.
    if (pointer?.moved || event.type !== "pointerup") lastTap.current = null
    if (pointer && !pointer.moved && !wasPinch && event.type === "pointerup" && event.pointerType === "touch") {
      const scroller = scrollerRef.current
      if (!scroller) return
      const rect = scroller.getBoundingClientRect()
      const tap = { t: performance.now(), x: event.clientX - rect.left, y: event.clientY - rect.top }
      const last = lastTap.current
      lastTap.current = tap
      if (last && tap.t - last.t < 300 && Math.hypot(tap.x - last.x, tap.y - last.y) < 30) {
        lastTap.current = null
        toggleZoom(tap.x, tap.y)
      }
    }
  }

  return (
    <div
      ref={scrollerRef}
      data-slot="lightbox-zoom"
      data-zoomed={zoomed || undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endPointer}
      onPointerCancel={endPointer}
      onDoubleClick={(event) => {
        const rect = event.currentTarget.getBoundingClientRect()
        toggleZoom(event.clientX - rect.left, event.clientY - rect.top)
      }}
    >
      <div ref={sizerRef} data-slot="lightbox-sizer">
        <div
          ref={mediaRef}
          data-slot="lightbox-media"
          style={{ "--lightbox-ratio": `${item.width} / ${item.height}` } as React.CSSProperties}
        >
          <img
            src={item.src}
            alt={item.alt}
            width={item.width}
            height={item.height}
            loading={active ? undefined : "lazy"}
            draggable={false}
            data-slot="lightbox-photo"
            className="rounded-lg"
            style={active ? { viewTransitionName: MORPH_NAME } : undefined}
          />
        </div>
      </div>
    </div>
  )
}

/**
 * A full-bleed photo viewer. Paging is a horizontal scroll-snap track and the
 * active slide is read back from its scroll position, so swipes, buttons,
 * keys and the strip all drive one source of truth. Open and close morph the
 * photo from and to its thumbnail with the View Transitions API, fall back to
 * an opacity fade without it, and skip motion under reduced motion.
 */
function Lightbox({ items, children, index: indexProp, onIndexChange, labels: labelsProp }: LightboxProps) {
  const labels = { ...DEFAULT_LABELS, ...labelsProp }
  const [index, setIndex] = React.useState<number | null>(null)
  // The sheet surface outlives `index` during a morphing close: it stays up
  // until the photo has traveled back, or the backdrop would drop out from
  // under it mid-flight.
  const [sheetOpen, setSheetOpen] = React.useState(false)
  const [zoomed, setZoomed] = React.useState(false)
  // Starts false so the server render and hydration agree.
  const [morphs, setMorphs] = React.useState(false)
  React.useEffect(() => {
    setMorphs(Boolean((document as DocumentWithVT).startViewTransition))
  }, [])
  const trackRef = React.useRef<HTMLDivElement | null>(null)
  const thumbs = React.useRef(new Map<number, HTMLElement>())
  const warmed = React.useRef(new WeakSet<HTMLElement>())
  const openedAt = React.useRef(0)
  const opener = React.useRef<HTMLElement | null>(null)
  const returnTo = React.useRef<HTMLElement | null>(null)
  const opening = React.useRef(false)
  const closing = React.useRef(false)
  const lastScroll = React.useRef(-Infinity)
  const zoomControls = React.useRef<ZoomControls>(null)
  const open = index !== null
  const item = index === null ? null : items[index]
  const last = items.length - 1

  // The dialog has no layout until the library shows it, so the first frame
  // is the earliest moment the track has a real width; it still runs before
  // paint.
  React.useEffect(() => {
    if (!open) return
    const track = trackRef.current
    if (!track) return
    const frame = requestAnimationFrame(() => {
      track.scrollLeft = track.clientWidth * openedAt.current
    })
    return () => cancelAnimationFrame(frame)
  }, [open])

  const thumbFor = (i: number) =>
    thumbs.current.get(i) ?? (i === openedAt.current ? opener.current : null) ?? undefined

  const openAt = (i: number, thumbnail?: HTMLElement | null) => {
    const target = items[i]
    if (!target || opening.current || sheetOpen) return
    opening.current = true
    const thumb = thumbnail ?? thumbs.current.get(i)
    opener.current = thumb ?? null
    // The dialog returns focus to whatever had it before opening.
    thumb?.focus({ preventScroll: true })
    const show = () => {
      openedAt.current = i
      opening.current = false
      lastScroll.current = -Infinity
      setIndex(i)
      setSheetOpen(true)
    }
    const doc = document as DocumentWithVT
    if (!doc.startViewTransition || reducedMotion() || !thumb) {
      show()
      return
    }
    void Promise.race([
      decode(target.src),
      new Promise((resolve) => setTimeout(resolve, DECODE_BUDGET_MS)),
    ]).then(() => {
      // The thumbnail is the old snapshot; its name has to be gone again when
      // the new state is captured, or two elements would share it.
      thumb.style.viewTransitionName = MORPH_NAME
      doc.startViewTransition!(() => {
        flushSync(show)
        thumb.style.viewTransitionName = ""
      })
    })
  }

  const closeViewer = () => {
    const i = index
    if (i === null || closing.current) return
    closing.current = true
    const track = trackRef.current
    const dialog = track?.closest(".scrollsheet-dialog")
    const panel = track?.closest<HTMLElement>(CONTENT)
    const backdrop = dialog?.querySelector<HTMLElement>("[data-scrollsheet-backdrop]")
    const thumb = thumbFor(i)
    returnTo.current = thumb ?? null
    const hideContent = () => {
      // The grid lands where the viewer left off.
      thumb?.scrollIntoView({ block: "nearest", behavior: "instant" })
      dialog?.removeAttribute("data-lightbox-pulling")
      backdrop?.style.removeProperty("opacity")
      setIndex(null)
      setZoomed(false)
    }
    const finish = () => {
      if (thumb) thumb.style.viewTransitionName = ""
      document.documentElement.removeAttribute("data-lightbox-exiting")
      closing.current = false
      setSheetOpen(false)
    }
    const closeWithoutMorph = () => {
      hideContent()
      finish()
    }
    const doc = document as DocumentWithVT
    if (reducedMotion()) {
      closeWithoutMorph()
      return
    }
    if (!doc.startViewTransition || !thumb) {
      const options = { duration: FADE_DURATION_MS, easing: "ease-out", fill: "forwards" } as const
      const fade = panel?.animate({ opacity: [1, 0] }, options)
      backdrop?.animate({ opacity: [getComputedStyle(backdrop).opacity, "0"] }, options)
      if (fade) void fade.finished.then(closeWithoutMorph, closeWithoutMorph)
      else closeWithoutMorph()
      return
    }
    doc.documentElement.setAttribute("data-lightbox-exiting", "")
    const transition = doc.startViewTransition(() => {
      flushSync(hideContent)
      thumb.style.viewTransitionName = MORPH_NAME
    })
    void transition.finished.then(finish, finish)
  }

  // Focus goes back to the thumbnail of the slide that was active at close,
  // which may not be the one that opened the viewer. WebKit restores the
  // dialog's own opener a couple of frames late, so this runs again after it.
  const onOpenChangeComplete = (next: boolean) => {
    const target = returnTo.current
    if (next || !target) return
    returnTo.current = null
    const restore = () => {
      if (target.isConnected && document.activeElement !== target) target.focus({ preventScroll: true })
    }
    restore()
    requestAnimationFrame(() => requestAnimationFrame(restore))
  }

  const onTrackScroll = (event: React.UIEvent<HTMLDivElement>) => {
    const track = event.currentTarget
    if (track.clientWidth === 0) return
    lastScroll.current = performance.now()
    const nearest = Math.min(last, Math.max(0, Math.round(track.scrollLeft / track.clientWidth)))
    setIndex((current) => (current === null || nearest === current ? current : nearest))
  }

  const canInteract = () => {
    const track = trackRef.current
    return Boolean(
      track &&
        index !== null &&
        !closing.current &&
        performance.now() - lastScroll.current > 80 &&
        Math.abs(track.scrollLeft - track.clientWidth * index) < 2,
    )
  }

  const goTo = (next: number) => {
    const track = trackRef.current
    if (!track || index === null || zoomed || !canInteract() || track.closest("[data-lightbox-pulling]")) return
    track.scrollTo({ left: track.clientWidth * next, behavior: reducedMotion() ? "instant" : "smooth" })
  }
  const step = (delta: number) => goTo(Math.min(last, Math.max(0, (index ?? 0) + delta)))

  const onKeyDown = (event: KeyboardEvent) => {
    // A field or control inside the viewer that handles the key keeps it.
    const target = event.target instanceof Element ? event.target : null
    if (event.defaultPrevented || target?.closest("input, textarea, select, [contenteditable]")) return
    if (event.ctrlKey || event.metaKey || event.altKey || trackRef.current?.closest("[data-lightbox-pulling]")) return
    const controls = zoomControls.current
    const key = event.key
    if (key === "+" || key === "=") controls?.zoom(1.5)
    else if (key === "-") controls?.zoom(1 / 1.5)
    else if (key === "0") controls?.zoom(0)
    else if (zoomed && key === "ArrowRight") controls?.pan(60, 0)
    else if (zoomed && key === "ArrowLeft") controls?.pan(-60, 0)
    else if (zoomed && key === "ArrowDown") controls?.pan(0, 60)
    else if (zoomed && key === "ArrowUp") controls?.pan(0, -60)
    else if (key === "ArrowRight") step(1)
    else if (key === "ArrowLeft") step(-1)
    else if (key === "Home") goTo(0)
    else if (key === "End") goTo(last)
    else return
    event.preventDefault()
  }
  const keyHandler = React.useRef(onKeyDown)
  keyHandler.current = onKeyDown

  // Bound on the document while open: focus starts on the sheet's own
  // scroller (an ancestor of the panel) and drops to <body> when a focused
  // control turns disabled, and both would miss a panel listener.
  React.useEffect(() => {
    if (!open) return
    const listener = (event: KeyboardEvent) => keyHandler.current(event)
    document.addEventListener("keydown", listener)
    return () => document.removeEventListener("keydown", listener)
  }, [open])

  // Photos removed while open: stay on the last one left, or close.
  React.useEffect(() => {
    if (index === null || index <= last) return
    if (last < 0) closeViewer()
    else setIndex(last)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, last])

  // Controlled mode: follow the parent's index. Only a change from the parent
  // drives this, plus one retry when the close it arrived during has finished.
  // NaN never equals a prop, so the first run counts as a change.
  const seenProp = React.useRef<number | null | undefined>(NaN)
  const retryOpen = React.useRef(false)
  React.useEffect(() => {
    const changed = seenProp.current !== indexProp
    seenProp.current = indexProp
    const retry = retryOpen.current && !changed
    retryOpen.current = false
    if (indexProp === undefined || indexProp === index || !(changed || retry)) return
    if (indexProp === null) closeViewer()
    else if (index !== null) goTo(indexProp)
    else if (sheetOpen) retryOpen.current = true
    else openAt(indexProp)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [indexProp, sheetOpen])

  const reported = React.useRef<number | null>(null)
  React.useEffect(() => {
    if (reported.current === index) return
    reported.current = index
    onIndexChange?.(index)
  }, [index, onIndexChange])

  const api: LightboxApi = {
    open: openAt,
    thumbnail: (i) => ({
      "aria-haspopup": "dialog",
      ref: (element) => {
        if (!element) {
          thumbs.current.delete(i)
          return
        }
        thumbs.current.set(i, element)
        if (warmed.current.has(element)) return
        warmed.current.add(element)
        // Start the full photo early so the open rarely waits on its decode.
        const warm = () => {
          const target = items[i]
          if (target) void decode(target.src)
        }
        for (const type of ["pointerenter", "pointerdown", "focus"]) {
          element.addEventListener(type, warm, { once: true })
        }
      },
    }),
  }

  return (
    <>
      <style>{LIGHTBOX_CSS}</style>
      {children(api)}
      <Sheet.Root
        open={sheetOpen}
        onOpenChange={(next) => !next && closeViewer()}
        onOpenChangeComplete={onOpenChangeComplete}
        detents={["full"]}
        disableDrag
        backgroundEffect="none"
      >
        <Sheet.Content
          data-slot="lightbox-content"
          data-lightbox-morph={morphs ? "" : undefined}
          aria-label={labels.viewer}
        >
          {item && index !== null ? (
            <>
              <div
                ref={trackRef}
                role="group"
                aria-label={labels.photos}
                aria-roledescription="carousel"
                data-slot="lightbox-track"
                data-zoomed={zoomed || undefined}
                onScroll={onTrackScroll}
              >
                {items.map((slide) => (
                  <div key={slide.id} data-slot="lightbox-slide" aria-hidden={slide.id !== item.id}>
                    <LightboxSlide
                      item={slide}
                      active={slide.id === item.id}
                      onZoomChange={setZoomed}
                      onDismiss={closeViewer}
                      canInteract={canInteract}
                      controlsRef={slide.id === item.id ? zoomControls : undefined}
                    />
                  </div>
                ))}
              </div>
              <div data-slot="lightbox-topbar">
                <div
                  aria-live="polite"
                  data-slot="lightbox-counter"
                  className="rounded-full bg-neutral-900 px-2.5 py-1 text-xs text-neutral-300 tabular-nums"
                >
                  {index + 1} / {items.length}
                </div>
                <div className="flex gap-2">
                  <div
                    role="group"
                    aria-label={labels.zoom}
                    className="flex overflow-hidden rounded-full border border-white/20 bg-neutral-900"
                  >
                    <button
                      type="button"
                      aria-label={labels.zoomOut}
                      disabled={!zoomed}
                      onClick={() => zoomControls.current?.zoom(1 / 1.5)}
                      className={`${ZOOM_TOOL} border-r border-white/15`}
                    >
                      <Icon d={ZOOM_OUT_PATH} />
                    </button>
                    <button
                      type="button"
                      aria-label={labels.zoomIn}
                      onClick={() => zoomControls.current?.zoom(1.5)}
                      className={ZOOM_TOOL}
                    >
                      <Icon d={ZOOM_IN_PATH} />
                    </button>
                  </div>
                  <Sheet.Close aria-label={labels.close} data-slot="lightbox-close" className={TOOL}>
                    <Icon d="M18 6 6 18M6 6l12 12" />
                  </Sheet.Close>
                </div>
              </div>
              <button
                type="button"
                aria-label={labels.previous}
                disabled={index === 0 || zoomed}
                onClick={() => step(-1)}
                data-slot="lightbox-nav"
                data-lightbox-nav="previous"
                className={TOOL}
              >
                <Icon d="m15 18-6-6 6-6" />
              </button>
              <button
                type="button"
                aria-label={labels.next}
                disabled={index === last || zoomed}
                onClick={() => step(1)}
                data-slot="lightbox-nav"
                data-lightbox-nav="next"
                className={TOOL}
              >
                <Icon d="m9 18 6-6-6-6" />
              </button>
              <div data-slot="lightbox-caption" className="text-white">
                {item.title ? <div className="text-sm font-semibold">{item.title}</div> : null}
                {item.description ? <div className="text-xs text-neutral-400">{item.description}</div> : null}
                <div role="group" aria-label={labels.choose} data-slot="lightbox-strip">
                  {items.map((slide, i) => (
                    <button
                      type="button"
                      key={slide.id}
                      aria-label={slide.title ?? slide.alt}
                      aria-current={i === index}
                      disabled={zoomed}
                      onClick={() => goTo(i)}
                      className="group rounded-lg border-2 border-transparent bg-transparent p-0.5 aria-[current=true]:border-white"
                    >
                      <img
                        src={slide.thumb ?? slide.src}
                        alt=""
                        loading="lazy"
                        className="block h-11 w-14 rounded object-cover opacity-65 group-aria-[current=true]:opacity-100"
                      />
                    </button>
                  ))}
                </div>
              </div>
            </>
          ) : null}
        </Sheet.Content>
      </Sheet.Root>
    </>
  )
}

/** The one-tag version: a three-column thumbnail grid that opens a Lightbox. */
function LightboxGrid({ className, ...props }: LightboxGridProps) {
  const labels = { ...DEFAULT_LABELS, ...props.labels }
  return (
    <Lightbox {...props}>
      {(api) => (
        <div data-slot="lightbox-grid" className={`grid grid-cols-3 gap-1.5 ${className ?? ""}`}>
          {props.items.map((item, i) => (
            <button
              type="button"
              key={item.id}
              aria-label={labels.open(item)}
              {...api.thumbnail(i)}
              onClick={(event) => api.open(i, event.currentTarget)}
              data-slot="lightbox-thumb"
              className="relative aspect-square cursor-pointer overflow-hidden rounded-[10px] border-0 bg-transparent p-0 transition-transform hover:scale-[1.04]"
            >
              <img
                src={item.thumb ?? item.src}
                alt=""
                loading="lazy"
                className="block size-full object-cover"
              />
            </button>
          ))}
        </div>
      )}
    </Lightbox>
  )
}

export {
  Lightbox,
  LightboxGrid,
  type LightboxApi,
  type LightboxGridProps,
  type LightboxItem,
  type LightboxLabels,
  type LightboxProps,
}
