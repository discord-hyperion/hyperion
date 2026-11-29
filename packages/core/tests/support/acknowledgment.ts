import assert from "node:assert/strict";
import { MessageFlags } from "discord.js";

export type Phase =
    | "new"
    | "defer-update"
    | "defer-reply"
    | "defer-reply-public"
    | "replied";

export const phases: readonly Phase[] = [
    "new",
    "defer-update",
    "defer-reply",
    "defer-reply-public",
    "replied",
];

/**
 * Fixture state for a component or modal interaction in each phase, matching
 * what discord.js leaves after deferUpdate(), deferReply(), and update().
 */
export const phaseState = (phase: Phase) => ({
    deferred: phase.startsWith("defer"),
    replied: phase === "replied",
    ephemeral:
        phase === "defer-reply"
            ? true
            : phase === "defer-reply-public"
              ? false
              : null,
});

type Spy = { mock: { calls: { arguments: unknown[] }[]; callCount(): number } };
type Fixture = { reply: Spy; editReply: Spy; followUp: Spy };

const deferredReply = (phase: Phase) =>
    phase === "defer-reply" || phase === "defer-reply-public";

/** Failures reply to the interaction differently depending on how it was acknowledged. */
export const failureResponse = (fixture: Fixture, phase: Phase) =>
    phase === "new"
        ? fixture.reply
        : deferredReply(phase)
          ? fixture.editReply
          : fixture.followUp;

/**
 * Asserts the one failure response for an acknowledgment phase: an edit that
 * keeps a deferred reply's visibility, otherwise an ephemeral message, and never
 * an edit that would overwrite the source message after a deferred update.
 */
export const assertFailureResponse = (
    fixture: Fixture,
    phase: Phase,
    content: string,
) => {
    const response = failureResponse(fixture, phase);

    assert.equal(response.mock.callCount(), 1, phase);
    assert.deepEqual(
        response.mock.calls[0]?.arguments[0],
        {
            content,
            ...(deferredReply(phase) ? {} : { flags: MessageFlags.Ephemeral }),
        },
        phase,
    );

    for (const other of [fixture.reply, fixture.editReply, fixture.followUp]) {
        if (other !== response) {
            assert.equal(other.mock.callCount(), 0, phase);
        }
    }
};
