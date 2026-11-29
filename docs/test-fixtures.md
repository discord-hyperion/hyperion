# Interaction test fixtures

Use the [shared factories](../tests/fixtures/interactions.ts) for ordinary
interaction doubles. They are test-only structural objects, with an explicit set
of native Discord predicates and no clients, webhooks, or REST requests.

```ts fragment
import { createButtonInteraction } from "./fixtures/interactions.ts";

const fixture = createButtonInteraction({ customId: "profile.refresh" });
await dispatcher.dispatch(fixture.interaction);
assert.equal(fixture.editReply.mock.callCount(), 1);
```

Factories cover chat-input, user-context, message-context, button, modal, and
autocomplete interactions. `createSelectInteraction(ComponentType.UserSelect, data)`
selects the matching typed interaction for any of the five supported select kinds.
Every call creates fresh acknowledgment state and mock histories.

Supply scenario data explicitly: options and focused-option resolvers, selected
values, resolved Collections, context-menu targets, modal component resolvers,
and `memberPermissions` / `appPermissions` bitfields (both `null` by default).
Missing methods are not silently stubbed. Native predicates use discriminants such
as `type`, `commandType`, and `componentType`; mismatched-routing tests can alter
the appropriate discriminant explicitly instead of rewriting predicate logic.

## Responses and state

Inspect and customize the exposed Node mock handles. The interaction's response
methods wrap those effects and update state only after successful completion:

```ts fragment
const fixture = createButtonInteraction({ customId: "profile.refresh" });
fixture.reply.mock.mockImplementation(async () => {
    throw new Error("Interaction expired");
});

await assert.rejects(fixture.interaction.reply("Test"));
assert.equal(fixture.interaction.replied, false);
```

Successful custom implementations still update acknowledgment state. Deferred
message updates retain `ephemeral === null`; deferred replies derive visibility
from their flags. Autocomplete tracks `responded` independently.

Response methods enforce the acknowledgment order discord.js does, throwing its
`DiscordjsError` before the mock handle runs, so a rejected call is not recorded:
- `reply()`, `deferReply()`, `deferUpdate()`, `update()`, and `showModal()` throw
  `InteractionAlreadyReplied` once the interaction is deferred or replied.
- `editReply()` and `followUp()` throw `InteractionNotReplied` before it is.
- `respond()` throws `InteractionAlreadyReplied` once autocomplete has responded.

The helpers do not validate response payloads.

Initial state can be supplied with `deferred`, `replied`, `ephemeral`, or
`responded` where appropriate. It must be a state discord.js can reach: an
acknowledged command fixture needs `ephemeral: true` or `false`, because every
command acknowledgment sets visibility. Only component and modal updates leave
`ephemeral` as `null`. Use a fresh fixture for each independent interaction.
Unsupported interaction methods remain absent; negative-call mock handles may
still be exposed so tests can assert that they were not used.

Keep intentionally malformed doubles local when their shape is the subject of
the test. Client setup, temporary filesystem helpers, and log capture remain
separate from interaction construction. The fixture contract tests verify shared
predicate/state behavior; framework tests retain their routing and guard assertions.

## Core test helpers

Framework tests in `packages/core/tests` share helpers from `tests/support/`.
Reuse them before writing a local setup:
- `test-client.ts`: `createTestClient(t, { level? })` creates a client on the
  empty-bot root, captures structured log `records`, returns a dispatcher, and
  destroys the client when the test ends.
- `temp-root.ts`: `createTempRoot(t, prefix)` and
  `createHandlerRoot(t, prefix, folder)` create temporary bot roots that are
  removed when the test ends. `writeHandler(directory, source, name?)` writes a
  handler module under a fresh filename; use it whenever a test changes a module
  between loads, because Node caches ES modules by path.
- `acknowledgment.ts`: `phases` lists the component acknowledgment states,
  including private and public deferred replies; `phaseState(phase)` gives the
  matching fixture flags; and `assertFailureResponse` checks the one failure
  response each state receives.
- `select-kinds.ts` and `component-kinds.ts`: tables describing the five select
  kinds and the button, modal, and select-menu registry kinds.

## Type tests

`*.types.ts` and `*.types.tsx` files are checked by `tsc` and never run. Assert a
type Hyperion infers with `exactType<Expected>()(value)` from
[type-assertions.ts](../tests/fixtures/type-assertions.ts): it compiles only
when `value` has exactly that type, so it fails when inference widens to `any`.
Keep `satisfies` for assignability contracts (definition options, supertypes
such as `AnyInteraction`, and discord.js types narrower than the assertion), and
pair inference checks with `@ts-expect-error` negatives.

Dev-bot tests in `apps/dev-bot/tests` load real example modules through
`support/dev-root.ts`: `createDevRoot(t, prefix, modules, { inPackage? })` writes
re-exports of `apps/dev-bot/src` modules into a temporary root, and
`createDevClient(t, root, options?)` creates a silent client on it. Pass
`inPackage: true` when re-exporting TSX handlers; they don't load from the OS
temporary directory.

When several handler kinds share a behaviour, add the case to the table-driven
suite (`select-menu-kinds.test.ts` for dispatch, `component-registry.test.ts`
for discovery) and keep kind-specific cases in the kind's own file. Extend a
kind's table entry instead of copying a test file.
