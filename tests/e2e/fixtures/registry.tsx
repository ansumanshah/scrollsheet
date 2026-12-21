import * as React from "react";
import { createRoot } from "react-dom/client";

import { ActionSheet } from "../../../registry/src/action-sheet/action-sheet";
import { CommandPalette } from "../../../registry/src/command-palette/command-palette";
import { LightboxGrid } from "../../../registry/src/lightbox/lightbox";
import { DatePickerSheet, PickerSheet } from "../../../registry/src/picker-wheel/picker-wheel";
import { MobileSelect } from "../../../registry/src/mobile-select/mobile-select";

const COUNTRIES = [
  { value: "br", label: "Brazil", group: "Americas" },
  { value: "ca", label: "Canada", group: "Americas" },
  { value: "cl", label: "Chile", group: "Americas", disabled: true },
  { value: "de", label: "Germany", group: "Europe", keywords: ["deutschland"] },
  { value: "es", label: "España", group: "Europe", description: "Spain" },
  { value: "fr", label: "France", group: "Europe" },
  { value: "in", label: "India", group: "Asia" },
  { value: "jp", label: "Japan", group: "Asia" },
  { value: "kr", label: "South Korea", group: "Asia" },
  ...Array.from({ length: 30 }, (_, i) => ({
    value: `x${i}`,
    label: `Filler ${i}`,
    group: "Filler",
  })),
];

// Module-level on purpose: stable option arrays mean no re-render ever re-runs
// the wheel's scroll sync, so the first mount has to land on the value.
const FRUIT_COLUMNS = [
  {
    id: "fruit",
    label: "Fruit",
    options: ["apple", "banana", "cherry", "date", "elderberry", "fig", "grape"].map((v) => ({
      value: v,
      label: v[0]!.toUpperCase() + v.slice(1),
    })),
  },
  {
    id: "size",
    label: "Size",
    options: [
      { value: "s", label: "Small" },
      { value: "m", label: "Medium" },
      { value: "l", label: "Large" },
    ],
  },
];

// Inline SVG photos: the fixture server serves no static files, and an SVG
// data URL decodes synchronously enough for the open morph's decode wait.
const PHOTOS = ["#d9480f", "#2b8a3e", "#1864ab", "#862e9c"].map((fill, i) => ({
  id: `photo-${i + 1}`,
  src: `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200" viewBox="0 0 300 200"><rect width="300" height="200" fill="${fill}"/><text x="150" y="110" font-size="40" text-anchor="middle" fill="white">${i + 1}</text></svg>`,
  )}`,
  alt: `Sample photo ${i + 1}`,
  width: 300,
  height: 200,
  title: `Photo ${i + 1}`,
  description: `Swatch ${fill}`,
}));

function Fixtures() {
  // Child effects (the palette's window hotkey) run before this one, so the
  // flag means every listener is attached.
  React.useEffect(() => {
    document.documentElement.dataset.ready = "";
  }, []);
  const [value, setValue] = React.useState<string | undefined>();
  const [ran, setRan] = React.useState("none");
  const [picked, setPicked] = React.useState("none");
  const [lightboxIndex, setLightboxIndex] = React.useState<number | null>(null);
  React.useEffect(() => {
    (window as unknown as { setLightbox: typeof setLightboxIndex }).setLightbox = setLightboxIndex;
  }, []);
  const [fruit, setFruit] = React.useState(["banana", "m"]);
  const [date, setDate] = React.useState<Date | null>(new Date(2024, 0, 31));
  const commands = React.useMemo(
    () => [
      { id: "new", label: "New file", group: "File", shortcut: "⌘N", onSelect: () => setRan("new") },
      { id: "open", label: "Open recent", group: "File", keywords: ["history"], onSelect: () => setRan("open") },
      { id: "save", label: "Save all", group: "File", disabled: true, onSelect: () => setRan("save") },
      { id: "theme", label: "Toggle theme", group: "View", onSelect: () => setRan("theme") },
      { id: "zoom", label: "Zoom in", group: "View", onSelect: () => setRan("zoom") },
      { id: "newtab", label: "Open new tab", group: "View", onSelect: () => setRan("newtab") },
      ...Array.from({ length: 20 }, (_, i) => ({
        id: `f${i}`,
        label: `Extra command ${i}`,
        group: "Extra",
        onSelect: () => setRan(`f${i}`),
      })),
    ],
    [],
  );
  return (
    <main className="page">
      <h1>registry fixtures</h1>
      <div className="stack">
        <MobileSelect
          title="Country"
          placeholder="Pick a country"
          options={COUNTRIES}
          value={value}
          onValueChange={setValue}
          name="country"
        />
        <output data-testid="select-value">{value ?? "none"}</output>
        <MobileSelect
          title="Plain"
          placeholder="Plain list"
          searchable={false}
          options={COUNTRIES.slice(0, 9)}
        />
        <CommandPalette
          items={commands}
          trigger={
            <button type="button" className="btn">
              Open palette
            </button>
          }
        />
        <output data-testid="palette-ran">{ran}</output>
        <PickerSheet
          title="Fruit"
          value={fruit}
          onValueChange={setFruit}
          columns={FRUIT_COLUMNS}
          trigger={
            <button type="button" className="btn">
              Pick fruit
            </button>
          }
        />
        <ActionSheet
          title="Photo"
          description="Choose what to do with this photo"
          trigger={
            <button type="button" className="btn">
              Photo actions
            </button>
          }
          actions={[
            { label: "Share", onSelect: () => setPicked("share") },
            { label: "Copy link", disabled: true, onSelect: () => setPicked("copy") },
            { label: "Delete", destructive: true, onSelect: () => setPicked("delete") },
          ]}
        />
        <output data-testid="action-picked">{picked}</output>
        <output data-testid="fruit-value">{fruit.join("/")}</output>
        <DatePickerSheet
          value={date}
          onValueChange={setDate}
          minYear={2020}
          maxYear={2030}
          locale="en-US"
          title="Birthday"
        />
        <LightboxGrid
          items={PHOTOS}
          // ?lightbox=controlled drives the viewer from this state; window.setLightbox is the parent's hand.
          index={controlledLightbox ? lightboxIndex : undefined}
          onIndexChange={(i) => setLightboxIndex(i)}
        />
        <output data-testid="lightbox-index">{lightboxIndex ?? "none"}</output>
        <output data-testid="date-value">{date ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}` : "none"}</output>
      </div>
    </main>
  );
}

const controlledLightbox = new URLSearchParams(location.search).get("lightbox") === "controlled";

const rootEl = document.getElementById("root");
if (!rootEl) throw new Error("scrollsheet registry fixtures: missing #root");
// ?strict=0 mounts without StrictMode: its double effect run hides bugs that
// only show when an effect runs once, on a freshly mounted dialog.
const strict = new URLSearchParams(location.search).get("strict") !== "0";
createRoot(rootEl).render(strict ? <React.StrictMode><Fixtures /></React.StrictMode> : <Fixtures />);
