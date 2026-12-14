// Zod for code that also runs in the browser. Zod 4 probes `Function("")` once to
// decide whether it may compile fast parsers; under the CSP (no 'unsafe-eval', Task 23)
// that probe is blocked and reported as a violation. Jitless mode skips the probe and
// parses the same way, a little slower: fine for the small schemas used in the browser.
import { z } from "zod";

z.config({ jitless: true });

export { z };
