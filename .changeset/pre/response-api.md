---
"@hyperion-js/core": major
"@hyperion-js/jsx": major
---

Add `ctx.reply()` on every repliable context, including guards and resolvers. It sends the initial response, fills a pending deferral, or sends a follow-up, detects layout messages automatically, and returns the sent message. Move `defer` and `ephemeral` from input onto executable handlers and remove `input.defer`. Responses are now ephemeral by default; set `ephemeral: false` on a handler or reply to make it public. Add the client `errorResponse` hook for unavailable, guard-rejected, and failed invocations. `renderMessage()` drops its `ephemeral` option and `EphemeralLayoutMessage` type; set visibility on the handler or reply instead.
