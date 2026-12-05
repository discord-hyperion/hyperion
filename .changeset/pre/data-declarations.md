---
"@hyperion-js/core": major
"@hyperion-js/jsx": major
---

Declare commands and component templates as discord.js data instead of `@discordjs/builders` instances, in a `data` field that replaces `command` and `template`. Hyperion now infers `ctx.options`, autocomplete's `ctx.focused`, string-select `ctx.values`, and modal `ctx.values` from the declaration. Params templates omit their custom ID, and a select-menu handler with a template takes its kind from `data.type`. `client.*.build()` and the JSX renderers return Discord API data.
