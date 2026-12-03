// Bundles the card, with Lit, into the one file the Marketplace installs.
import { build, context } from "esbuild";
import { readFileSync } from "node:fs";

const { version } = JSON.parse(readFileSync("package.json", "utf8"));
const watch = process.argv.includes("--watch");

const options = {
  entryPoints: ["src/camera-views-card.ts"],
  outfile: "dist/camera-views-card.js",
  bundle: true,
  format: "esm",
  target: "es2021",
  minify: !watch,
  sourcemap: watch ? "inline" : false,
  legalComments: "none",
  define: { __VERSION__: JSON.stringify(process.env.VERSION || version) },
  logLevel: "info",
};

if (watch) {
  await (await context(options)).watch();
} else {
  await build(options);
}
