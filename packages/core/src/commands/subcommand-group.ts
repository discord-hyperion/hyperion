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
    data: SubcommandGroupData;
    guards?: readonly GuardProvider<CommandContext>[];
};

export class SubcommandGroup {
    readonly data: SubcommandGroupData;
    readonly guards: readonly GuardProvider<CommandContext>[];

    constructor(options: SubcommandGroupOptions) {
        assertPlainDeclaration(options.data, "Subcommand group data");

        const raw = options.data as Record<string, unknown>;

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

        this.data = options.data;
        this.guards = freezeGuards("Command", options.guards);
    }

    compose(
        name: string,
        subcommands: readonly Subcommand[],
    ): ApplicationCommandSubGroupData {
        const raw = this.data as Record<string, unknown>;

        if (raw.options !== undefined) {
            throw new TypeError(
                "Subcommand groups cannot define children directly. Define subcommands in files under the group folder.",
            );
        }

        if (this.data.name !== undefined && this.data.name !== name) {
            throw new TypeError(
                `Group command name "${this.data.name}" must match folder name "${name}".`,
            );
        }

        if (subcommands.length === 0) {
            throw new TypeError(
                `Subcommand group "${name}" must contain at least one subcommand.`,
            );
        }

        return {
            ...this.data,
            name,
            type: ApplicationCommandOptionType.SubcommandGroup,
            options: subcommands.map(subcommand => ({
                ...subcommand.data,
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
