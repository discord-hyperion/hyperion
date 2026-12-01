import {
    type AutocompleteInteraction,
    type ChatInputCommandInteraction,
    Events,
    type Interaction,
    type MessageContextMenuCommandInteraction,
    type UserContextMenuCommandInteraction,
} from "discord.js";
import type { Logger } from "pino";
import type { HyperionClient } from "../client/index.ts";
import { Command, type CommandType } from "../commands/command.ts";
import {
    extractAutocompleteOptions,
    extractCommandOptions,
} from "../commands/command-options.ts";
import { Subcommand } from "../commands/subcommand.ts";
import type { ParamsDefinition } from "../components/custom-id-params.ts";
import { ModalHandler } from "../components/modal.ts";
import {
    SelectMenuHandler,
    type SelectMenuType,
} from "../components/select-menu.ts";
import type {
    AnyInteraction,
    InteractionContext,
    RepliableInteraction,
} from "../contexts/index.ts";
import type { GuardProvider } from "../guards/index.ts";
import type { HandlerDefer } from "../util/handler-response.ts";
import { resolveCommandInput } from "./resolve-command-input.ts";
import {
    extractModalValues,
    resolveModalInput,
} from "./resolve-modal-input.ts";
import { resolveParams } from "./resolve-params.ts";
import { resolveSelectMenuInput } from "./resolve-select-menu-input.ts";
import {
    createResponder,
    deferInteraction,
    type ErrorFailure,
    type ExecutionStage,
    type HandlerKind,
    type Responder,
} from "./responder.ts";
import { runGuards } from "./run-guards.ts";

export type { AnyInteraction } from "../contexts/index.ts";

const builtInErrorText = (kind: HandlerKind, failure: ErrorFailure) => {
    switch (failure.kind) {
        case "unavailable":
            return "This command is no longer available. Please try again later.";
        case "rejected":
            return failure.guard.description;
        case "failed":
            return `Something went wrong while running this ${kind === "select-menu" ? "select menu" : kind}.`;
    }
};

export class InteractionDispatcher {
    private listener: ((interaction: Interaction) => Promise<void>) | undefined;

    constructor(private readonly client: HyperionClient) {}

    /** Listen for interactions; calling it again keeps the one listener. */
    attach() {
        if (this.listener) return;

        this.listener = interaction => this.dispatch(interaction);
        this.client.on(Events.InteractionCreate, this.listener);
    }

    /** Remove the listener `attach()` added, leaving every other listener. */
    detach() {
        if (!this.listener) return;

        this.client.off(Events.InteractionCreate, this.listener);
        this.listener = undefined;
    }

    async dispatch(interaction: Interaction) {
        if (interaction.isChatInputCommand()) {
            await this.dispatchCommand(interaction);
        } else if (interaction.isButton()) {
            const match = this.client.buttons.resolve(interaction.customId);
            // Unmatched IDs may belong to application-owned collectors/listeners.
            if (!match) return;

            const { button, raw } = match;

            const logger = this.createLogger(interaction, {
                button: button.customId,
            });

            await this.execute(button, interaction, logger, "button", [], raw);
        } else if (interaction.isSelectMenu()) {
            const match = this.client.selectMenus.resolve(
                interaction.customId,
                interaction.componentType,
            );
            // Unknown IDs and other select types stay unmatched.
            if (!match) return;

            const { selectMenu, raw } = match;

            const logger = this.createLogger(interaction, {
                selectMenu: selectMenu.customId,
            });

            await this.execute(
                selectMenu as SelectMenuHandler<{
                    componentType: SelectMenuType;
                }>,
                interaction,
                logger,
                "select-menu",
                [],
                raw,
            );
        } else if (interaction.isModalSubmit()) {
            const match = this.client.modals.resolve(interaction.customId);
            // Unmatched IDs may belong to application-owned collectors/listeners.
            if (!match) return;

            const { modal, raw } = match;

            const logger = this.createLogger(interaction, {
                modal: modal.customId,
            });

            await this.execute(modal, interaction, logger, "modal", [], raw);
        } else if (interaction.isAutocomplete()) {
            await this.dispatchAutocomplete(interaction);
        } else if (interaction.isContextMenuCommand()) {
            await this.dispatchCommand(interaction);
        }
    }

    private async dispatchCommand(
        interaction:
            | ChatInputCommandInteraction
            | UserContextMenuCommandInteraction
            | MessageContextMenuCommandInteraction,
    ) {
        const subcommand = interaction.isChatInputCommand()
            ? this.subcommandName(interaction)
            : undefined;

        const group =
            interaction.isChatInputCommand() &&
            this.client.commands.hasSubcommands(interaction.commandName)
                ? (interaction.options.getSubcommandGroup(false) ?? undefined)
                : undefined;

        const logger = this.createLogger(interaction, {
            command: interaction.commandName,
            commandType: interaction.commandType,
            ...(subcommand ? { subcommand } : {}),
            ...(group ? { group } : {}),
        });

        if (
            interaction.isChatInputCommand() &&
            this.client.commands.hasSubcommands(interaction.commandName)
        ) {
            const command = subcommand
                ? this.client.commands.resolveSubcommand(
                      interaction.commandName,
                      subcommand,
                      group,
                  )
                : undefined;
            const parent = this.client.commands.parents.get(
                interaction.commandName,
            );

            if (!command || !parent) {
                await this.unavailableCommand(interaction, logger);

                return;
            }

            await this.execute(command, interaction, logger, "command", [
                ...parent.guards,
                ...(group
                    ? (this.client.commands.resolveGroup(
                          interaction.commandName,
                          group,
                      )?.guards ?? [])
                    : []),
            ]);

            return;
        }

        const command = this.client.commands.resolve(
            interaction.commandName,
            interaction.commandType,
        );

        if (!command) {
            await this.unavailableCommand(interaction, logger);

            return;
        }

        await this.execute(command, interaction, logger, "command");
    }

    private async unavailableCommand(
        interaction:
            | ChatInputCommandInteraction
            | UserContextMenuCommandInteraction
            | MessageContextMenuCommandInteraction,
        logger: Logger,
    ) {
        logger.warn(
            { event: "command.unavailable" },
            "No handler found for command",
        );

        const responder = createResponder(interaction, true);

        await this.respondWithError(responder, interaction, logger, "command", {
            kind: "unavailable",
        });
    }

    private subcommandName(
        interaction: ChatInputCommandInteraction | AutocompleteInteraction,
    ) {
        if (!this.client.commands.hasSubcommands(interaction.commandName)) {
            return undefined;
        }

        return interaction.options.getSubcommand(false) ?? undefined;
    }

    private async dispatchAutocomplete(interaction: AutocompleteInteraction) {
        if (interaction.responded) return;

        const subcommand = this.subcommandName(interaction);

        const group = this.client.commands.hasSubcommands(
            interaction.commandName,
        )
            ? (interaction.options.getSubcommandGroup(false) ?? undefined)
            : undefined;

        const logger = this.createLogger(interaction, {
            command: interaction.commandName,
            ...(subcommand ? { subcommand } : {}),
            ...(group ? { group } : {}),
        });

        const command = subcommand
            ? this.client.commands.resolveSubcommand(
                  interaction.commandName,
                  subcommand,
                  group,
              )
            : this.client.commands.resolve(interaction.commandName);

        const started = performance.now();

        logger.debug({ event: "autocomplete.started" }, "Running autocomplete");

        if (typeof command?.autocomplete !== "function") {
            logger.debug(
                { event: "autocomplete.unavailable" },
                "No autocomplete handler found for command",
            );

            await this.respondWithEmptyAutocomplete(interaction, logger);

            return;
        }

        try {
            const focused =
                typeof interaction.options.getFocused === "function"
                    ? interaction.options.getFocused()
                    : undefined;
            const declaredOptions = command.command.options;

            await command.autocomplete({
                client: this.client,
                interaction,
                logger,
                focused,
                ...(declaredOptions?.length
                    ? {
                          options: extractAutocompleteOptions(
                              declaredOptions,
                              interaction,
                          ),
                      }
                    : {}),
            } as never);

            await this.respondWithEmptyAutocomplete(interaction, logger);

            logger.debug(
                {
                    event: "autocomplete.completed",
                    durationMs: Math.round(performance.now() - started),
                },
                "Autocomplete completed",
            );
        } catch (err) {
            logger.error(
                {
                    event: "autocomplete.failed",
                    durationMs: Math.round(performance.now() - started),
                    err,
                },
                "Autocomplete execution failed",
            );

            await this.respondWithEmptyAutocomplete(interaction, logger);
        }
    }

    private async respondWithEmptyAutocomplete(
        interaction: AutocompleteInteraction,
        logger: Logger,
    ) {
        if (interaction.responded) return;

        try {
            await interaction.respond([]);
        } catch (err) {
            logger.error(
                { event: "autocomplete.response.failed", err },
                "Failed to send empty autocomplete choices",
            );
        }
    }

    private createLogger(
        interaction: AnyInteraction,
        handler:
            | {
                  command: string;
                  commandType?: CommandType;
                  subcommand?: string;
                  group?: string;
              }
            | { button: string }
            | { selectMenu: string }
            | { modal: string },
    ) {
        return this.client.logger.child({
            component: "execution",
            ...handler,
            interactionId: interaction.id,
            guildId: interaction.guildId,
            userId: interaction.user?.id,
        });
    }

    private async execute<InteractionType extends RepliableInteraction>(
        handler: {
            readonly defer: HandlerDefer;
            readonly ephemeral: boolean;
            readonly guards: readonly GuardProvider<
                InteractionContext<InteractionType>
            >[];
            readonly params?: ParamsDefinition | undefined;
            run: (
                ctx: InteractionContext<InteractionType>,
            ) => void | Promise<void>;
        },
        interaction: InteractionType,
        logger: Logger,
        kind: HandlerKind,
        parentGuards: readonly GuardProvider<
            InteractionContext<InteractionType>
        >[] = [],
        rawParams?: Readonly<Record<string, string>>,
    ) {
        const responder = createResponder(interaction, handler.ephemeral);
        const ctx: InteractionContext<InteractionType> = {
            client: this.client,
            interaction,
            logger,
            reply: responder.reply,
        };
        const started = performance.now();

        logger.debug({ event: `${kind}.started` }, `Running ${kind}`);

        let stage: ExecutionStage = "guards";

        try {
            // Params and declared options/values are extracted before guards so
            // guards, input resolvers, and run() all see the same typed context.
            let current: InteractionContext<InteractionType> = ctx;

            if (rawParams !== undefined && handler.params) {
                stage = "params";
                current = {
                    ...current,
                    params: await resolveParams(handler.params, rawParams),
                } as InteractionContext<InteractionType>;
                stage = "guards";
            }

            if (
                (handler instanceof Command || handler instanceof Subcommand) &&
                interaction.isChatInputCommand() &&
                "options" in handler.command &&
                handler.command.options?.length
            ) {
                current = {
                    ...current,
                    options: extractCommandOptions(
                        handler.command.options,
                        interaction,
                    ),
                } as InteractionContext<InteractionType>;
            } else if (
                handler instanceof SelectMenuHandler &&
                interaction.isSelectMenu() &&
                handler.hasTypedValues
            ) {
                current = {
                    ...current,
                    values: Object.freeze([...interaction.values]),
                } as InteractionContext<InteractionType>;
            } else if (
                handler instanceof ModalHandler &&
                interaction.isModalSubmit() &&
                handler.hasTypedValues
            ) {
                let cachedValues:
                    | ReturnType<typeof extractModalValues>
                    | undefined;

                current = Object.defineProperty({ ...current }, "values", {
                    enumerable: true,
                    get() {
                        cachedValues ??= extractModalValues(interaction);

                        return cachedValues;
                    },
                });
            }

            const result = await runGuards(
                [...parentGuards, ...handler.guards],
                current,
            );

            if (!result.passed) {
                logger.info(
                    {
                        event: `${kind}.rejected`,
                        guard: result.guard.name,
                        durationMs: Math.round(performance.now() - started),
                    },
                    `${kind} rejected by guard`,
                );

                if (result.guard.onFail) {
                    await result.guard.onFail(current);
                } else {
                    await this.respondWithError(
                        responder,
                        interaction,
                        logger,
                        kind,
                        { kind: "rejected", guard: result.guard },
                    );
                }

                return;
            }

            if (handler.defer) {
                stage = "defer";

                await deferInteraction(
                    interaction,
                    handler.defer,
                    handler.ephemeral,
                );
            }

            let handlerContext: InteractionContext<InteractionType> = current;

            if (
                (handler instanceof Command || handler instanceof Subcommand) &&
                interaction.isChatInputCommand() &&
                handler.input
            ) {
                stage = "input";

                const input = await resolveCommandInput(handler, {
                    ...current,
                    interaction,
                });

                handlerContext = {
                    ...current,
                    input,
                } as InteractionContext<InteractionType>;
            } else if (
                handler instanceof ModalHandler &&
                interaction.isModalSubmit() &&
                handler.input
            ) {
                stage = "input";

                // Input resolvers see params and values; guards never see input.
                const input = await resolveModalInput(handler, {
                    ...current,
                    interaction,
                });

                handlerContext = {
                    ...current,
                    input,
                } as InteractionContext<InteractionType>;
            } else if (
                handler instanceof SelectMenuHandler &&
                interaction.isSelectMenu() &&
                handler.input
            ) {
                stage = "input";

                const input = await resolveSelectMenuInput(handler, {
                    ...current,
                    interaction,
                });

                handlerContext = {
                    ...current,
                    input,
                } as InteractionContext<InteractionType>;
            }

            stage = "handler";
            await handler.run(handlerContext);

            logger.info(
                {
                    event: `${kind}.completed`,
                    durationMs: Math.round(performance.now() - started),
                },
                `${kind} completed`,
            );
        } catch (err) {
            logger.error(
                {
                    event: `${kind}.failed`,
                    stage,
                    durationMs: Math.round(performance.now() - started),
                    err,
                },
                `${kind} execution failed`,
            );

            await this.respondWithError(responder, interaction, logger, kind, {
                kind: "failed",
                stage,
                error: err,
            });
        }
    }

    private async respondWithError(
        responder: Responder,
        interaction: RepliableInteraction,
        logger: Logger,
        kind: HandlerKind,
        failure: ErrorFailure,
    ) {
        const hook = this.client.errorResponse;

        if (hook) {
            try {
                await hook(
                    {
                        client: this.client,
                        interaction,
                        logger,
                        reply: responder.replyWithDefault(true),
                    },
                    failure,
                );

                return;
            } catch (err) {
                logger.error(
                    { event: `${kind}.error-response.hook-failed`, err },
                    `Failed to run ${kind} error response hook`,
                );
            }
        }

        await responder.sendBuiltInError(
            builtInErrorText(kind, failure),
            logger,
            kind,
        );
    }
}
