// Builds the bike's slowest shapes once, during `npm run build`, and writes
// them to dist/prebuilt/frame.bin. The page loads that file instead of
// building the shapes in the browser. Without the file, or when a shape's
// inputs no longer match, the page builds the shape itself as before.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { gzipSync } from "node:zlib";
import { createServer } from "vite";
import { MeshoptEncoder } from "meshoptimizer/encoder";

const target = resolve(process.argv[2] ?? "dist/prebuilt/frame.bin");
const started = performance.now();
// Vite loads the TypeScript scene code in Node. No config file: the app's
// plugins (Strava) are not needed here.
const server = await createServer({
  configFile: false, logLevel: "error", appType: "custom",
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] },
});
try {
  await MeshoptEncoder.ready;
  const { prebuildFrame } = await server.ssrLoadModule("/src/scene/prebuild.ts");
  const { file, summary } = prebuildFrame(MeshoptEncoder);
  const packed = gzipSync(file, { level: 9 });
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, packed);
  for (const line of summary) console.log(`  ${line}`);
  console.log(`Prebuilt frame: ${(packed.length / 1024).toFixed(0)} kB in ${((performance.now() - started) / 1000).toFixed(1)} s -> ${target}`);
} finally {
  await server.close();
}
