// Loaded with `node --import` by the admin scripts that render emails (send-invites).
//
// Those scripts cannot use `--conditions=react-server` like the other admin scripts:
// under that condition react-email's renderer refuses to run ("react-dom/server is not
// supported in React Server Components"). Without it, the `server-only` package throws
// on import. This hook resolves `server-only` to an empty module, the same thing the
// Vitest config does with its alias (tests/stubs/server-only.ts).
import { registerHooks } from "node:module";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "server-only") {
      return {
        url: new URL("./server-only-empty.cjs", import.meta.url).href,
        shortCircuit: true,
      };
    }
    return nextResolve(specifier, context);
  },
});
