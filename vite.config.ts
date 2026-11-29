import { defineConfig as viteDefineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tsconfigPaths from "vite-tsconfig-paths";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import { nitro } from "nitro/vite";

export default viteDefineConfig(({ command, mode }) => {
  const plugins = [];

  // TanStack devtools in development only
  if (mode === "development") {
    import("@tanstack/devtools-vite").then(({ devtools }) => {
      // devtools is added dynamically during dev
    });
  }

  // Core plugins
  plugins.push(tailwindcss());
  plugins.push(tsconfigPaths({ projects: ["./tsconfig.json"] }));

  // TanStack Start with server import protection
  plugins.push(
    tanstackStart({
      importProtection: {
        behavior: "error",
        client: {
          files: ["**/server/**"],
          specifiers: ["server-only"],
        },
      },
      server: { entry: "server" },
    }),
  );

  // Evidence, signing keys and the registry require a persistent Node host.
  if (command === "build") {
    plugins.push(
      nitro({
        preset: "node-server",
      }),
    );
  }

  // React plugin
  plugins.push(react());

  return {
    envPrefix: ["VITE_ETH_NETWORK", "VITE_CHAIN_ID", "VITE_CONTRACT_ADDRESS"],
    css: { transformer: "lightningcss" },
    resolve: {
      alias: { "@": `${process.cwd()}/src` },
      dedupe: [
        "react",
        "react-dom",
        "react/jsx-runtime",
        "react/jsx-dev-runtime",
        "@tanstack/react-query",
        "@tanstack/query-core",
      ],
    },
    optimizeDeps: {
      include: [
        "react",
        "react-dom",
        "react-dom/client",
        "react/jsx-runtime",
        "react/jsx-dev-runtime",
      ],
    },
    server: {
      host: "localhost",
      port: 8080,
    },
    plugins,
  };
});
