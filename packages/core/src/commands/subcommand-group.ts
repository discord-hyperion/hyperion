import {
    ApplicationCommandOptionType,
    type ApplicationCommandSubGroupData,
} from "discord.js";
import { freezeGuards } from "../guards/guard.ts";
import type { GuardProvider } from "../guards/index.ts";
import { assertPlainDeclaration } from "../util/declaration.ts";
import type { CommandContext } from "./command.ts";
import type { Subcommand } from "./subcommand.ts";

/** Subcommand group metadata; the `{group}` folder supplies `name` and children. */
export type SubcommandGroupData = Omit<
    ApplicationCommandSubGroupData,
    "name" | "options" | "type"
> & {
    name?: string;
    options?: never;
    type?: never;
};

export type SubcommandGroupOptions = {
    command: SubcommandGroupData;
    guards?: readonly GuardProvider<CommandContext>[];
};

export class SubcommandGroup {
    readonly command: SubcommandGroupData;
    readonly guards: readonly GuardProvider<CommandContext>[];

    constructor(options: SubcommandGroupOptions) {
        assertPlainDeclaration(options.command, "Subcommand group data");

        const raw = options.command as Record<string, unknown>;

        if (raw.type !== undefined) {
            throw new TypeError(
                "Subcommand group data omits type; Hyperion sets ApplicationCommandOptionType.SubcommandGroup.",
            );
        }

        if (raw.options !== undefined) {
            throw new TypeError(
                "Subcommand groups cannot define children directly. Define subcommands in files under the group folder.",
            );
        }

        this.command = options.command;
        this.guards = freezeGuards("Command", options.guards);
    }

    compose(
        name: string,
        subcommands: readonly Subcommand[],
    ): ApplicationCommandSubGroupData {
        const raw = this.command as Record<string, unknown>;

        if (raw.options !== undefined) {
            throw new TypeError(
                "Subcommand groups cannot define children directly. Define subcommands in files under the group folder.",
            );
        }

        if (this.command.name !== undefined && this.command.name !== name) {
            throw new TypeError(
                `Group command name "${this.command.name}" must match folder name "${name}".`,
            );
        }

        if (subcommands.length === 0) {
            throw new TypeError(
                `Subcommand group "${name}" must contain at least one subcommand.`,
            );
        }

        return {
            ...this.command,
            name,
            type: ApplicationCommandOptionType.SubcommandGroup,
            options: subcommands.map(subcommand => ({
                ...subcommand.command,
                type: ApplicationCommandOptionType.Subcommand,
            })),
        };
    }
}

/** Defines a subcommand group: its description and the guards its subcommands share. */
export const defineSubcommandGroup = (options: SubcommandGroupOptions) => {
    const definition = new SubcommandGroup(options);

    Object.freeze(definition);

    return definition;
};
