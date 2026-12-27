import { defineConfig, loadEnv } from "vite";

// VITE_BASE: set to "/<repo>/" when building for GitHub Pages, which serves the
// site from a sub-path. Defaults to "/" for the classroom LAN / nginx deployment,
// matching Vite's own default so existing builds are unchanged.
// loadEnv reads both the shell environment (CI) and client/.env* files.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  const base = env.VITE_BASE || "/";
  return {
    base,
    define: {
      // The multiplayer route (?online) and the teacher admin page (?admin) need the classroom server.
      // A GitHub Pages build (served from a sub-path) has none, so it leaves both out and is the standalone
      // web version only. VITE_ENABLE_ONLINE=1 builds them in anyway, e.g. once Pages has a server again.
      __ONLINE_ENTRY__: JSON.stringify(base === "/" || env.VITE_ENABLE_ONLINE === "1")
    }
  };
});
