import {
    ApplicationCommandOptionType,
    type ApplicationCommandSubGroupData,
    ApplicationCommandType,
    type ChatInputApplicationCommandData,
    type RESTPostAPIChatInputApplicationCommandsJSONBody,
} from "discord.js";
import { freezeGuards } from "../guards/guard.ts";
import type { GuardProvider } from "../guards/index.ts";
import {
    assertPlainDeclaration,
    serializeCommandData,
    validateCommandPayload,
} from "../util/declaration.ts";
import type { CommandContext } from "./command.ts";
import type { Subcommand } from "./subcommand.ts";

/** Parent command metadata; the `[parent]` folder supplies `name` and children. */
export type ParentCommandData = Omit<
    ChatInputApplicationCommandData,
    "name" | "options" | "type"
> & {
    name?: string;
    options?: never;
    type?: ApplicationCommandType.ChatInput;
};

export type ParentCommandOptions = {
    command: ParentCommandData;
    guards?: readonly GuardProvider<CommandContext>[];
};

export class ParentCommand {
    readonly command: ParentCommandData;
    readonly guards: readonly GuardProvider<CommandContext>[];

    constructor(options: ParentCommandOptions) {
        assertPlainDeclaration(options.command, "Parent command data");

        const raw = options.command as Record<string, unknown>;

        if (
            raw.type !== undefined &&
            raw.type !== ApplicationCommandType.ChatInput
        ) {
            throw new TypeError("Parent commands must be chat-input commands.");
        }

        if (raw.options !== undefined) {
            throw new TypeError(
                "Parent commands cannot define options or subcommands directly. Define subcommands in files under the parent folder.",
            );
        }

        this.command = options.command;
        this.guards = freezeGuards("Command", options.guards);
    }

    serialize(
        name: string,
        subcommands: readonly Subcommand[],
        validate = true,
        groups: readonly ApplicationCommandSubGroupData[] = [],
    ): RESTPostAPIChatInputApplicationCommandsJSONBody {
        const raw = this.command as Record<string, unknown>;

        if (raw.options !== undefined) {
            throw new TypeError(
                "Parent commands cannot define options or subcommands directly. Define subcommands in files under the parent folder.",
            );
        }

        const configuredName = this.command.name;

        if (configuredName !== undefined && configuredName !== name) {
            throw new TypeError(
                `Parent command name "${configuredName}" must match folder name "${name}".`,
            );
        }

        if (subcommands.length === 0 && groups.length === 0) {
            throw new TypeError(
                `Parent command "${name}" must contain at least one subcommand.`,
            );
        }

        const payload = serializeCommandData({
            ...this.command,
            name,
            type: ApplicationCommandType.ChatInput,
            options: [
                ...subcommands.map(subcommand => ({
                    ...subcommand.command,
                    type: ApplicationCommandOptionType.Subcommand,
                })),
                ...groups,
            ],
        });

        if (validate) {
            validateCommandPayload(payload);
        }

        return payload as unknown as RESTPostAPIChatInputApplicationCommandsJSONBody;
    }
}

/** Defines a parent command: its description and the guards its subcommands share. */
export const defineParentCommand = (options: ParentCommandOptions) => {
    const definition = new ParentCommand(options);

    Object.freeze(definition);

    return definition;
};
