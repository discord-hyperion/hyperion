import type {
    AutocompleteInteraction,
    ButtonInteraction,
    ChatInputCommandInteraction,
    MessageContextMenuCommandInteraction,
    ModalSubmitInteraction,
    SelectMenuInteraction,
    UserContextMenuCommandInteraction,
} from "discord.js";
import type { Logger } from "pino";
import type { HyperionClient } from "../client/index.ts";
import type { Reply } from "./reply.ts";

export type AnyInteraction =
    | AutocompleteInteraction
    | ChatInputCommandInteraction
    | UserContextMenuCommandInteraction
    | MessageContextMenuCommandInteraction
    | ButtonInteraction
    | SelectMenuInteraction
    | ModalSubmitInteraction;

export type RepliableInteraction = Exclude<
    AnyInteraction,
    AutocompleteInteraction
>;

export type InteractionContext<
    InteractionType extends RepliableInteraction = RepliableInteraction,
> = {
    readonly client: HyperionClient;
    readonly interaction: InteractionType;
    readonly logger: Logger;
    readonly reply: Reply;
};

export type AutocompleteContext = {
    readonly client: HyperionClient;
    readonly interaction: AutocompleteInteraction;
    readonly logger: Logger;
};
