#!/usr/bin/env bun
/**
 * Public API gate: prints every export of each published entry, with the
 * members of every exported interface, and compares it to the committed
 * snapshot. A removed export or a narrowed prop then shows up as a diff in
 * review instead of in a consumer's build. Reads the built declarations, so it
 * runs after `bun run build`. `--update` rewrites the snapshot.
 */
import { fileURLToPath } from "node:url";
import ts from "typescript";

const ENTRIES = ["index", "auto/index", "motion/index"];
const root = fileURLToPath(new URL("../packages/scrollsheet/", import.meta.url));
const snapshotPath = `${root}api.snapshot.txt`;

const files = ENTRIES.map((entry) => `${root}dist/types/${entry}.d.ts`);
const program = ts.createProgram(files, {
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  jsx: ts.JsxEmit.ReactJSX,
  strict: true,
  skipLibCheck: true,
  noEmit: true,
});
const checker = program.getTypeChecker();
const FORMAT =
  ts.TypeFormatFlags.NoTruncation |
  ts.TypeFormatFlags.UseAliasDefinedOutsideCurrentScope |
  ts.TypeFormatFlags.WriteArrayAsGenericType;

function describe(symbol: ts.Symbol): string[] {
  const target = symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;
  const declaration = target.declarations?.[0];
  if (!declaration) return [`${symbol.name}: unresolved`];
  if (target.flags & ts.SymbolFlags.Interface) {
    const type = checker.getDeclaredTypeOfSymbol(target);
    // Own and inherited members that this package declares; the hundreds of
    // inherited DOM attributes would bury the props that matter.
    const members = checker
      .getPropertiesOfType(type)
      .filter((member) =>
        member.declarations?.some((d) => d.getSourceFile().fileName.startsWith(root)),
      )
      .map((member) => {
        const optional = member.flags & ts.SymbolFlags.Optional ? "?" : "";
        const memberType = checker.typeToString(
          checker.getTypeOfSymbolAtLocation(member, declaration),
          declaration,
          FORMAT,
        );
        return `  ${member.name}${optional}: ${memberType}`;
      })
      .sort();
    return [`interface ${symbol.name}`, ...members];
  }
  if (target.flags & ts.SymbolFlags.TypeAlias) {
    const type = checker.getDeclaredTypeOfSymbol(target);
    return [`type ${symbol.name} = ${checker.typeToString(type, declaration, FORMAT | ts.TypeFormatFlags.InTypeAlias)}`];
  }
  const type = checker.getTypeOfSymbolAtLocation(target, declaration);
  return [`value ${symbol.name}: ${checker.typeToString(type, declaration, FORMAT)}`];
}

const lines: string[] = [];
for (const [i, file] of files.entries()) {
  const source = program.getSourceFile(file);
  const moduleSymbol = source && checker.getSymbolAtLocation(source);
  if (!moduleSymbol) {
    console.error(`check-api: ${file} is missing or has no exports. Run \`bun run build\` first.`);
    process.exit(1);
  }
  lines.push(`# scrollsheet${ENTRIES[i] === "index" ? "" : `/${ENTRIES[i]!.replace("/index", "")}`}`);
  const exports = checker.getExportsOfModule(moduleSymbol).sort((a, b) => (a.name < b.name ? -1 : 1));
  for (const symbol of exports) lines.push(...describe(symbol));
  lines.push("");
}
const current = lines.join("\n");

if (process.argv.includes("--update")) {
  await Bun.write(snapshotPath, current);
  console.log("check-api: wrote packages/scrollsheet/api.snapshot.txt");
  process.exit(0);
}

const snapshot = (await Bun.file(snapshotPath).exists()) ? await Bun.file(snapshotPath).text() : "";
if (snapshot === current) {
  console.log(`check-api: ${lines.length} lines of public API match the snapshot`);
  process.exit(0);
}
const before = new Set(snapshot.split("\n"));
const after = new Set(lines);
for (const line of before) if (!after.has(line)) console.error(`- ${line}`);
for (const line of after) if (!before.has(line)) console.error(`+ ${line}`);
console.error(
  "\ncheck-api: the public API changed. A removed or narrowed line is a breaking change." +
    "\nIf the change is intended, run `bun run check:api --update` and note it in CHANGELOG.md.",
);
process.exit(1);
