# Changelog

All notable changes to this project are documented here.

## 1.4.0 - 2026-12-21

- **Content that grows during a mouse drag no longer takes the sheet away from the pointer.** The height change used to start its own animation and turn scroll snapping back on mid-drag. The drag now keeps the sheet and lands it on the new height at release.
- **A press whose release never arrives no longer leaves the sheet at a partial height.** If the browser drops the pointer release during a content height change, the next mouse move finishes the change.
- **A quick small mouse flick as the sheet is opening or changing height no longer dismisses it.** A grab that catches the sheet short of its detent now needs a pull of at least 24px toward closed before it can dismiss.
- **Selects, popovers, and tooltips can be used inside a sheet.** A popup portaled to `<body>` is covered by a modal sheet. The new [popups in a sheet](https://scrollsheet.dev/docs/advanced/popups-in-a-sheet/) guide shows how to portal it into the sheet host, with specs covering modal and `modal={false}` sheets.
- **The lightbox is an installable component.** `bunx shadcn@latest add https://scrollsheet.dev/r/lightbox.json` adds a photo viewer with swipe paging, zoom, pull to dismiss, and a thumbnail morph. It adds no bytes to the core package.
- **The picker wheel ticks as rows pass.** Android vibrates. iOS 17.4 to 26.4 plays the system tick; newer iOS versions stay silent. Pass `haptics={false}` to turn it off.
- **Releases are published from CI with provenance.** A version tag runs the release workflow, which publishes through npm trusted publishing, so every version from this one links to the commit that built it.
- **The public API is checked against a snapshot.** A removed export or a changed prop type now fails CI until the snapshot is updated on purpose.
- **CI names every test that passed only on a retry.**
- **The Sheet import is 14.5 kB compressed, up from 14.4.** The drag fix above is the whole difference; the stylesheet is unchanged.

## 1.3.0 - 2026-11-05

- **`Sheet.Footer` stays on the sheet's visible bottom edge at every detent and above the keyboard.** It absorbs the bottom safe-area inset and is also available as `Drawer.Footer`.
- **`flick="step"` lands on the next detent past the release point.** It never moves against the flick. A slow release settles on the nearest detent, as it does without `flick`. Speed alone can dismiss only from the first detent. The default stays velocity projection.
- **`autoFocus` now works inside a sheet.** The field keeps focus through `showModal()` without firing blur, and arms the keyboard engine with a toolbar baseline taken before focus.
- **`onActiveDetentChange` now reports the detent a mouse drag lands on.** It could previously miss the final detent after a mouse or scripted drag.
- **Selecting text or dragging off a button no longer dismisses the sheet.** Outside dismissal now needs the press to start outside the panel too.
- **A press during a content height change no longer dismisses the sheet.** The change holds while pressed, the press lands on its target, and the change resumes on release.
- **`Drawer.Root` and `Dialog.Root` accept `nonce`.** Strict-CSP apps can style the no-`<dialog>` fallback through them.
- **Lazy features retry a failed chunk on their next mount.** A failed fetch still degrades that one feature as before.
- **Toasts stay above modal sheets.** A page-level `Toaster` no longer sits dimmed behind an open modal, and its actions work there. A third-party `<dialog>` with a `transform`, `filter`, `backdrop-filter`, `perspective`, or `contain` would clip them, so toasts stay in `document.body` behind that dialog; the Sonner migration guide notes this.
- **Promoted toasts no longer show blank before their content appears.** Hidden content now fades in as a toast moves to the front.
- **Four new registry components.** Mobile select, command palette, picker wheel, and action sheet install through the shadcn CLI and add no bytes to the core package. `/r/registry.json` now indexes every item.
- **`scrollsheet-codemod` moves a project off vaul.** `npx scrollsheet-codemod vaul src` rewrites the imports and reports each prop to check, with file and line.
- **The site has a new homepage and comparison pages.** Pages for vaul, Base UI, react-modal-sheet, and Radix Dialog include what scrollsheet does worse, alongside a React bottom sheet guide.
- **Docs accessibility is fixed.** Faint text meets contrast in both themes, and the example tabs no longer carry an invalid role.
- **The Sheet import shrank from 14.7 to 14.4 kB compressed, with the features above included.** Optional code moved behind lazy chunks, and the core stylesheet is 3.4 kB. Sizes are now reported using brotli, with whole-kB budgets. Many libraries quote gzip, which runs larger, so compare like with like.
- **`content.tsx` is split to stay under the repository's file size limit.** Detent measurement moved to its own hook, with no public API change.

## 1.2.3 - 2026-11-04

- **Held pointer releases respect the dismissal threshold.** Read the actual released position before restoring native scroll snapping, so a paused drag below `closeThreshold` closes as documented.
- **Package checks validate both embedded stylesheets in both auto builds.** Missing core or toast CSS, an unstyled development graph, and CSS leaking into the external-CSS entry now fail verification.
- **Verification supports checkout paths containing spaces.** Build probes, packing, and declaration-consumer tests decode filesystem URLs correctly.
- **Dependency and workflow maintenance are hardened.** Audit dependencies in local and CI checks, pin action commits, update Bun and Actions dependencies through Dependabot, and use the patched minimatch release for CSS compatibility tooling.
- **README badges and navigation are current.** Add version, CI, dependency, and license badges with links to demos, documentation, and migration guides.

## 1.2.2 - 2026-11-04

- **The README demo uses an absolute URL and a separate block.** GitHub and npm can load the refreshed browser recording without wrapping body text around it. The GIF is under 2 MB.
- **Documentation matches the implementation.** Guides, API defaults, migration notes, examples, and plain-text references describe styling, body scroll locking, JavaScript fallbacks, and compatibility limits accurately.
- **Contributor instructions share one maintained source.** Stale scratch-test configuration is removed and release steps use the current Bun toolchain.

## 1.2.1 - 2026-11-04

- **Lazy keyboard loading preserves the pre-focus toolbar baseline.** A keyboard animation that starts before the optional engine loads no longer reduces the reported keyboard inset.
- **Canceled toast swipes keep the toast visible and resume auto-dismiss timers.** `pointercancel` and lost pointer capture reset the gesture instead of treating it as a completed swipe, including fast swipes, gestures past the dismissal threshold, and reduced motion.
- **Toast type classes follow Sonner's corrected behavior.** `toastOptions.classNames.default` applies only to default toasts; success, error, and loading toasts receive their own type classes while shared toast classes remain intact.
- **Vaul's `data-vaul-no-drag` marker works after migration.** Descendants of marked custom controls stay interactive without capturing the pointer or moving the drawer, alongside the existing `data-scrollsheet-no-drag` marker.
- **Bun builds JavaScript, measures bundles, and packs the release artifact.** `bun-plugin-dts` generates declarations in `dist/types/`, with strict NodeNext consumer coverage. Runtime imports and React 18+ support remain compatible; the package keeps zero runtime dependencies and its existing gzip budgets.
- **Dependencies and verification are current.** Library source, tests, fixtures, and build configuration are typechecked with `bun check`; CI runs CSS compatibility and registry checks. TypeScript 6 supplies declaration generation and Astro's checker. The docs use Astro 7.4, and current browser-support copy reflects the conservative ~3% without native `<dialog>`.

## 1.2.0 - 2026-10-11

- **`animationSpeed` on `Sheet.Root` makes every sheet animation faster or slower** ([#1](https://github.com/ansumanshah/scrollsheet/issues/1)). `2` halves every duration and `0.5` doubles it: the open/close spring, programmatic detent travel, the content-height morph, and the backdrop, recede, and `backgroundEffect` transitions. The spring keeps its shape (same damping ratio, no added overshoot), and an interrupted leg still hands its velocity to the next one. Finger-driven travel is unaffected and `prefers-reduced-motion` still wins. `Drawer.Root` and `Dialog.Root` forward it.
- **Fixed: `backgroundEffect` snapped instead of easing with the sheet.** The page wrapper sits outside the dialog, so the `--scrollsheet-dur` and `--scrollsheet-ease` variables its transition referenced had no value there, which voided the whole declaration. It now carries literal spring timing.
- **Fixed: changing `detents` (or vaul `snapPoints`) while a sheet was open had no effect.** The snap stops kept the old list and a new `activeDetent` resolved against it. The sheet now re-measures and moves to the new stop.
- **Fixed: the second Android back gesture navigated away** when a Toaster still had toasts left, or when a controlled non-modal sheet refused the first close. A close watcher only fires once; it now re-arms.
- **Toast fixes for Sonner parity.** Escape in the toast region no longer dismisses a `dismissible: false` toast. `toast.promise` shows no loading toast when `loading` is omitted, and dismisses instead of showing a made-up "Success" or "Error" toast when the settled branch has no handler. `toastOptions.className` on the Toaster now reaches every toast.
- Fixed: `Sheet.Handle` announced a numeric pixel detent such as `320` as "32000%".
- **The `Sheet` entry dropped from 16.9 to 16.4 kB gzip, with all of the above included.** Nested-scroll support (the `data-scrollsheet-nested-scroll` handoff and its overlay thumbs) now loads only when a sheet contains such a region, and the iOS body freeze loads only on iOS. Every entry shrinks by about 1 kB: Drawer 17.2, Dialog 15.9, the zero-config `auto` entry 20.8. Each system behaves as before once loaded, and a failed chunk fetch degrades that one system the same way the keyboard engine already does.

## 1.1.0 - 2026-08-17

- **The default import dropped from 18.0 to 16.9 kB gzip.** A pay-for-what-you-use pass moved three optional systems out of the initial graph: the keyboard engine loads on the first editable focus, so a sheet with no inputs never fetches it; the `desktopSide` re-present system ships only to Roots that configure it; and the content-height morph defers off the critical path. No API changed, and each system behaves as it always did once loaded. If one of those chunk fetches fails, that single system stays off (no keyboard inset tracking, no morph spring) and the sheet keeps working, the same degradation `themeColorDimming` and the no-`<dialog>` fallback already use.
- **`keyboardExpands` promotes once per keyboard session.** Two state-machine holes closed while making the engine lazy: a stray visualViewport tick after the user dragged away from the promoted detent could re-promote the sheet, and an internal effect re-run could misread a still-open keyboard as a fresh rising edge.
- **Fixed: three narrow phantom-guard edges found by the 1.0.1 review.** Held gestures stay credited past the attribution window: `touchmove` and buttons-held `pointermove` now stamp the input latch, and a hover move never does. The keyboard resync's jump carries a one-shot mark so the classifier skips its frame. A detent change landing while a wind-back tween passes near its target retargets the tween instead of skipping, closing a state/position divergence.

## 1.0.1 - 2026-08-17

- **Fixed: a scroll nobody performed could silently dismiss an open sheet.** `settle()` trusted any settling track position, so a single-step programmatic displacement that landed the mandatory-snap track on its closed stop read as the user dismissing. Browser find-in-page, a focus scroll, an extension, and test tooling's `scrollIntoViewIfNeeded` all produce one; the live reproduction was a consumer app's sheet closing itself mid-session under Playwright device emulation. Settling positions are now origin-attributed with a two-factor classifier: only a scroll event that both teleports farther than any finger step (120px) and arrives with no recent input on the dialog (1.5s) is treated as phantom and wound back to the resting detent. Trains of ordinary steps stay trusted no matter how input-stale, so gestures that produce no DOM input events (a screen reader's own scroll, a long native momentum coast) keep dismissing exactly as before. The input stamp resets per presentation, so a tap in one session never vouches for a jump in the next. The no-input-yet state counts as stale by definition, which closes a startup blind window where a `defaultOpen` sheet on a page younger than 1.5s was unguarded. Scope: the guard covers sheets whose resting detent stands taller than the 120px jump floor. A compact sheet below it stays exempt by design, because its closed-stop hop is geometrically identical to a screen reader's own single-jump dismiss and winding that back would trap assistive-tech users. Opt out per sheet with `phantomScrollGuard={false}` on `Sheet.Root` if your integration legitimately jump-scrolls the track outside the sheet's own APIs.

## 1.0.0 - 2026-08-15

First stable release. If you're coming from the betas, the one behavior change is below; everything else shipped in the beta entries that follow.

- **Changed: sheets default to the light palette everywhere.** OS dark scheme no longer flips an unthemed app dark on its own. Set `data-scrollsheet-theme="dark"` on an ancestor (typically `<html>`) to force dark, or `"system"` to restore the old OS-scheme tracking. Token overrides (`--scrollsheet-bg`, `--scrollsheet-fg`, and the rest) are unaffected: they keep winning in every mode.

## 1.0.0-beta.5 - 2026-08-14

Responsive presentation profiles, and a real fix for how centered dialogs degrade.

- **`desktopSide` and `desktopBreakpoint` on `Sheet.Root`.** A mobile bottom sheet that opens as a centered dialog, drawer, or side panel at the breakpoint (default 768px, the same line the desktop presentation uses): `side="bottom" desktopSide="center"`, two props instead of a matchMedia hook. Resolved SSR-safe after mount; crossing the breakpoint while open re-presents instantly, both directions. Unset, nothing changes. Costs 0.42 kB gzip on the Sheet entry.
- **Fixed: `side="center"` (and therefore every `Dialog` consumer) degraded to a bottom-sheet-shaped fallback on the ~4% of browsers without `<dialog>`.** The no-dialog fallback now has a real centered variant sharing the same width guard variables. Found while measuring CSS reachability for this release.
- Fixed: a centered sheet with `themeColorDimming` treated the bottom browser bar as sheet-attached and mounted bottom-edge overlays it can never use.
- The full test matrix now includes an iPhone SE class small-viewport project (375x667), which promptly caught a spec bug of ours; the docs gained a [trigger-morph recipe](https://scrollsheet.dev/docs/presentation/trigger-morph) (View Transitions, zero library bytes) and a [responsive profiles guide](https://scrollsheet.dev/docs/presentation/responsive-profiles).

## 1.0.0-beta.4 - 2026-08-13

A bundle-size pass driven by a real design-system migration, a first-class centered dialog, and a Radix Dialog adapter.

**Smaller.** Every entry point, gzip, beta.3 to beta.4:

| Import | beta.3 | beta.4 |
| --- | --- | --- |
| `Sheet` | 18.6 kB | 17.2 kB |
| `Drawer` (vaul compat) | 19.8 kB | 18.0 kB |
| `Toaster, toast` | 6.8 kB | 6.6 kB |
| all four | 25.6 kB | 23.6 kB |
| `Sheet` from `/auto` | 22.6 kB | 21.3 kB |

- Dev-only warning messages no longer ship in production bundles. The package now has `development` and `production` export conditions; every modern bundler picks the right tree automatically, and a bundler that knows neither simply gets the production build.
- `themeColorDimming`'s engine loads from its own chunk only when the prop is set. Non-users stop shipping it.
- The no-`<dialog>` fallback modal loads from its own chunk only on the ~4% of browsers that need it, preloaded at mount there so the first open shows no gap.

**Centered dialog.** `side="center"` is a real presentation now, not a CSS trick: content-sized panel centered on both axes, zoom+fade on the same spring the sheets use, keyboard-aware, drag-free. Your CSS owns the width; core only guards the maximum (`--scrollsheet-center-max-inline`, default `min(560px, 100%)`).

**Radix Dialog adapter.** `import { Dialog } from 'scrollsheet'` keeps @radix-ui/react-dialog JSX working against the centered presentation: Root/Trigger/Portal/Overlay/Content/Title/Description/Close, `data-state` stamping for existing animation CSS, and one-time dev warnings that name the scrollsheet recipe for each stripped radix prop. Dismissal is click-based on purpose: iOS Safari can deliver a backdrop tap as a bare click with no pointerdown, which the outside-pointerdown model misses. Sheet-only consumers ship none of this.

**Toasts.** `sonnerCompat={false}` on the Toaster renders neutral `.scrollsheet-toast` names only, for fresh integrations with no Sonner legacy. The default stays dual-stamped; migrated CSS keeps matching.

## 1.0.0-beta.3 - 2026-08-10

Gaps a design-system migration hit in the compat layers, closed same day.

- `Drawer.Root` now forwards the scrollsheet-native props that have no vaul counterpart: `backdropDismissible`, `escapeDismissible`, `keyboardExpands`, `onTravel`, `scrollbar`, `actionsRef`. The Radix `onPointerDownOutside`-preventDefault idiom becomes `backdropDismissible={false}`, and the dev warning for the stripped Content props now says so.
- Per-toast `style` (and `toastOptions.style`), matching Sonner's `ExternalToast.style`: inline styles land on the toast row over the stack's own variables, so `top` or `zIndex` overrides stick. Per-toast wins over the Toaster's base.
- Docs: side sheets size from detents, not CSS width (a vaul-era `width: 360px` maps to `snapPoints={['360px']}`). Design systems whose CSS pipeline compiles custom properties away (postcss-css-variables and similar) should import from `scrollsheet/auto`.

## 1.0.0-beta.2 - 2026-08-10

First real-device findings, same day.

- Fixed: closing a sheet on iOS visibly scrolled the whole page when the host page sets `scroll-behavior: smooth` (a common global style). The body-freeze restore now jumps back instantly.
- Fixed: collapsed toast stacks recede properly: back cards scale down behind the front one. The ported formula was mirrored and growing instead.
- Toast card radius is now `--scrollsheet-toast-radius`, default 14px (was a hard-coded 8px).

## 1.0.0-beta.1 - 2026-08-10

First public release, on npm's `beta` dist-tag while the real-device pass finishes.

**Core**

- Native `<dialog>` in the top layer. A CSS `scroll-snap` track does the moving; there is no pointer-physics simulation. Desktop mouse drags suspend snap so the sheet tracks the pointer exactly.
- Four sides: bottom, top, left, right. Side sheets block the browser's own edge back-swipe while dragging.
- Multi-detent snap points, non-modal mode, `asChild` on `Trigger`/`Close`/`Handle`/`Title`/`Description`.
- Spring physics compiled to CSS `linear()`, with interruptible WAAPI enter/exit.
- `actionsRef`: `open()`, `close()`, `snapTo(detent)` without a controlled prop.
- `--scrollsheet-stack-progress` (0-1) on a receded parent panel, for your own depth effect.
- Desktop (768px and up): bottom sheets become a floating card, side sheets square their lead edge. Tune with `--scrollsheet-desktop-margin`, `--scrollsheet-max-inline`, `--scrollsheet-radius`.
- Safe areas handled per side: status bar, home indicator, landscape notch.
- Keyboard engine reads the visual viewport and survives iOS Safari's focus scroll.
- `keyboardExpands`: a sheet at a short peek detent grows to its tallest detent when the keyboard actually appears (a measured inset, never bare focus), and restores after. Off by default.
- Keyboard clearance on every side, not just bottom; a focused field scrolls clear of the keyboard.
- `--scrollsheet-travel: none` turns off the enter/exit travel, for sheets whose entrance something else carries (a View Transition, say). Callbacks still fire.
- Scroll-driven animations on Chrome 115+ / Safari 26+: backdrop dim and `--scrollsheet-progress` run off the main thread. Every other engine keeps the JS path, unchanged.
- `fill` on `Sheet.Content` stretches the body to the panel instead of natural height.
- `onTravel` gets `TravelInfo`: the travel `range` plus per-detent progress. The object is reused every frame; read it, don't store it.
- `backgroundRef` picks the exact element `backgroundEffect` scales or parallaxes.
- `data-scrollsheet-nested-scroll`: an inner scroller that hits its top hands the same swipe over to the sheet. Gated per finger; elements added or removed mid-session are handled.
- Marked nested scrollers get the panel's `scrollbar` treatment: `overlay`, `hidden`, or `native`.
- `closeThreshold` also governs wheel-dismiss on single-detent sheets, not just drags.
- `injectStylesInto(shadowRoot, nonce?)` for Shadow DOM setups, with a `<style>` fallback.
- Closed-form spring solver, O(1), no integration error. `spring()` throws on a curve that never converges.
- `scrollsheet/motion` (experimental): the spring/WAAPI/scroll-tween core with no React.
- Modal sheets set `dialog.closedby` where supported (Chrome 134+, Firefox 141+): `closerequest` or `none`, never `any`.
- Non-modal dismissible sheets create a `CloseWatcher` (Chrome 126+, Firefox 149+, touch-primary devices only) so Android back closes the sheet instead of navigating. Real-device check pending.
- `Sheet.Handle` variants: `floating` overlays full-bleed content; `outside` floats the pill above the sheet (bottom sheets only).
- Self-closing `<Sheet.Close />` renders a styled ✕: top-right, 44px hit area, labeled.
- Two style entries: the default is css-external (`import 'scrollsheet/styles.css'`), vaul's convention. `scrollsheet/auto` embeds the stylesheet and injects it on first open; it is also the entry for Shadow DOM and CSP-nonce setups.
- Fixed: content-morph respects `prefers-reduced-motion` (instant, no tween).
- Fixed: `Trigger` records itself as opener on click, so `backgroundEffect` ownership works on Safari too.
- Fixed: `sideEffects` exempts CSS, so bundlers keep the stylesheet import.
- Fixed: the `"use client"` banner lands on every dist chunk.
- shadcn/ui registry item (`sheet`) served from the docs site.
- Considered and dropped: `command`/`commandfor` on `Trigger`. The dialog is portaled and doesn't exist before first open, so there is nothing to point `commandfor` at.

**Vaul compat**

- `import { Drawer } from 'scrollsheet'` maps vaul's props (`direction`, `modal`, `shouldScaleBackground`, `snapPoints`, `fadeFromIndex`, `closeThreshold`, `onAnimationEnd`, `onClose`) onto scrollsheet.
- `closeThreshold` is converted between conventions, so vaul's 0.25 default keeps the same quarter-height dismiss it always had.
- `Drawer.Handle` accepts `preventCycle`; emits `data-vaul-handle`.
- `Drawer.Content` emits `data-vaul-snap-points` and warns once (dev-only) on vaul/Radix-only props instead of leaking them onto the DOM.
- `asChild` on `Drawer.Content` merges onto a single element child; a Fragment degrades to the default panel with a dev warning.

**Toasts**

- `Toaster`, `toast()` and its variants, `toast.promise()`, `useToasts`: own primitives, no `Sheet.Root` involved. Neutral-first styling with `.scrollsheet-toast` classes and `--scrollsheet-toast-*` custom properties.
- Same architecture as Sonner: a persistent DOM node per toast, all six positions with per-toast override, 2-axis swipe-to-dismiss with a velocity flick.
- `visibleToasts` (default 3) hides overflow instead of evicting it. Timers keep running; a hidden toast fades in when a slot frees.
- Sonner drop-in kept: `useSonner` alias, `.sonner-toast`/`data-sonner-*` stamps beside the neutral ones, `scrollsheet/toast.css` (renamed from `sonner.css` before publish).
- `toast.promise()` matches Sonner: a resolved `Response` with `!ok` or a resolved `Error` routes to the error branch; extended-result objects; `.unwrap()` on the returned id.
- `classNames` slot styling, per toast and per Toaster.
- `icons` on `<Toaster>` overrides per-type glyphs; a per-toast `icon` wins.
- `<Toaster id>` routes toasts to an instance; `toasterId` still works, deprecated.
- `injectToastStylesInto(shadowRoot, nonce?)` for a Toaster in a shadow root.
- Reduced motion collapses every duration to zero.
- Not yet implemented: `dir`/RTL, `theme`, `richColors`, `mobileOffset`, object-form `offset`.

**Accessibility**

- Focus lands inside the panel on open; `Title`/`Description` wire the aria attributes.
- A multi-detent `Handle` is a slider: arrow keys, Home, End.

**Size**

- 18.5 kB gzipped, 16.4 kB brotli, zero dependencies, React 18+.
