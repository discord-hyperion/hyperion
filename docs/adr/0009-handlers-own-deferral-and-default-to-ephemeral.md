# Handlers own deferral and default to ephemeral

Status: accepted

Deferral and visibility are options on executable handlers, not on input, and a
handler with no visibility setting responds ephemerally. Input deferral was
always ephemeral, so a public response with slow input had no supported path:
deferring in `run()` came after validation, which deferral exists to precede.
Visibility describes the handler's response, so it moved there with deferral, and
input kept only its schema and resolver.

Ephemeral is the default, although discord.js defaults to public, because most
responses are ephemeral and a forgotten setting then hides a response instead of
broadcasting it. One visibility setting governs the deferral and the initial
response, so the two cannot disagree; follow-ups may choose their own.

## Consequences

- Visibility has one source. Rendered messages carry no visibility of their
  own, and response payloads state it with `ephemeral` rather than message flags.
- Parent and group definitions don't set visibility, and subcommands don't
  inherit it, so a subcommand's visibility is always in its own file.
