// Zod for code that also runs in the browser: import this module for its side effect,
// before the module's own `import { z } from "zod"`. Zod 4 probes `Function("")` once to
// decide whether it may compile fast parsers; under the CSP (no 'unsafe-eval', Task 23)
// that probe is blocked and reported as a violation. Jitless mode skips the probe and
// parses the same way, a little slower: fine for the small schemas used in the browser.
//
// Only the named `config` is imported, and nothing is re-exported: re-exporting the `z`
// namespace from here made the bundler keep all of Zod (31 KB → 90 KB on the landing).
import { config } from "zod";

config({ jitless: true });
