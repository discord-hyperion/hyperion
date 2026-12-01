# Declarations are discord.js data, not builders

Status: accepted

Commands, subcommands, parent and group definitions, and component handler
templates are declared as discord.js's camelCase data objects, such as
`ChatInputApplicationCommandData` and `ButtonComponentData`, instead of
`@discordjs/builders` instances. Builder chains erase literal types, so nothing
tied a declaration to how its handler read it: option names were strings, select
values were repeated in a schema to be typed, and modal controls were read by
custom ID one at a time. Data declarations type a command's options, a select
menu's values, a modal's control values, and autocomplete's focused option.

Reusing discord.js's own data types means Hyperion defines no shape and converts
no case of its own, so it has nothing to keep in step with Discord. Shorthand,
such as string styles or rows as arrays, was rejected for the same reason: it
would be a dialect only Hyperion speaks. JSX is the concise form.

## Considered options

- **Keep builders.** Familiar across the discord.js ecosystem, but they cannot
  carry literal types.
- **Accept builders and data.** Two code paths, and builder users would get none
  of the typing.
- **Raw Discord API data for declarations.** Library-independent, but snake_case
  and unlike everything else a discord.js user writes. Templates still accept it,
  so JSX output can be a template, without typed reads.

## Consequences

- Commands and component handlers both declare their discord.js data in a `data`
  field, the name other discord.js frameworks use. A component handler's `data`
  is its template.
- JSX renders Discord API data rather than builders, so its output works with
  discord.js, any framework built on it, and other libraries.
- A params handler's template omits its custom ID, since the params route
  supplies it. This revises
  [ADR 0006](0006-a-template-supplies-its-handlers-custom-id.md), which required
  the template to carry the route only because builder validation demanded a
  custom ID.
- A select-menu handler with a template takes its kind from the template's
  `type`; only a handler without one declares `componentType`.
- Declarations are still validated when discovered, not first at deployment or
  when sent.
