import { readFileSync } from "node:fs";
import { defineConfig } from "rolldown";
import {
  getBabelInputPlugin,
  getBabelOutputPlugin,
} from "@rollup/plugin-babel";
import serve from "rollup-plugin-serve";

const { version } = JSON.parse(readFileSync("package.json", "utf8"));

const serveOptions = {
  contentBase: ["./dist"],
  host: "0.0.0.0",
  port: 4000,
  allowCrossOrigin: true,
  headers: {
    "Access-Control-Allow-Origin": "*",
  },
};

export default defineConfig(({ watch }) => ({
  input: "src/camera-views-card.ts",
  tsconfig: "./tsconfig.json",
  transform: {
    define: { __VERSION__: JSON.stringify(watch ? "dev" : version) },
  },
  output: {
    dir: "dist",
    format: "es",
    codeSplitting: false,
    minify: !watch,
  },
  plugins: [
    getBabelInputPlugin({
      babelHelpers: "bundled",
    }),
    getBabelOutputPlugin({
      presets: [
        [
          "@babel/preset-env",
          {
            modules: false,
            targets: { esmodules: true },
          },
        ],
      ],
      compact: true,
    }),
    ...(watch ? [serve(serveOptions)] : []),
  ],
}));
