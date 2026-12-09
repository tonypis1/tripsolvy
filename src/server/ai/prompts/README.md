# AI prompts

One file per prompt version: `<name>.v<N>.md` (`check.v1.md`, later `now.v1.md`), loaded with
`loadPrompt(name, N)` from `../prompts.ts`. The loader returns the text and its label
(`check.v1`), which is stored with every result.

Rules:

- A released version is never edited. A change is a new file (`check.v2.md`) and a code change
  that points to it.
- Prompts hold trusted instructions only (they go in the `system` block). Text read from a
  photo is never put here or in `system`: it travels in the user turn inside
  `<untrusted_text>` tags.
- Do not name any business or brand in a prompt.
- The files are read from disk at request time (`process.cwd()`). A route that loads a prompt
  must list `./src/server/ai/prompts/*.md` in `outputFileTracingIncludes` in `next.config.ts`.
