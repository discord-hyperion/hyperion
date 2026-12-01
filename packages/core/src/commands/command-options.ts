import {
    type ApplicationCommandOptionData,
    ApplicationCommandOptionType,
    type ApplicationCommandSubCommandData,
    type ApplicationCommandSubGroupData,
    type ApplicationCommandType,
    type Attachment,
    type AutocompleteFocusedOption,
    type AutocompleteInteraction,
    type ChannelType,
    type ChatInputApplicationCommandData,
    type ChatInputCommandInteraction,
    type CommandInteractionOption,
    type MessageApplicationCommandData,
    type User,
    type UserApplicationCommandData,
} from "discord.js";

/** Leaf option data allowed on chat-input commands and subcommands. */
export type ChatInputOptionData = Exclude<
    ApplicationCommandOptionData,
    ApplicationCommandSubCommandData | ApplicationCommandSubGroupData
>;

/** Standalone chat-input command data without inline subcommands or groups. */
export type ChatInputCommandData = Omit<
    ChatInputApplicationCommandData,
    "options"
> & {
    options?: readonly ChatInputOptionData[];
};

/** Any top-level command data accepted by `defineCommand()`. */
export type CommandDeclaration =
    | ChatInputCommandData
    | UserApplicationCommandData
    | MessageApplicationCommandData;

/** Command type inferred from a declaration; defaults to ChatInput when omitted. */
export type DeclarationCommandType<Data> = Data extends {
    readonly type: ApplicationCommandType.User;
}
    ? ApplicationCommandType.User
    : Data extends { readonly type: ApplicationCommandType.Message }
      ? ApplicationCommandType.Message
      : ApplicationCommandType.ChatInput;

/** Non-empty tuple/array of options inferred from a chat-input declaration, or `undefined`. */
export type DeclarationOptions<Data> = Data extends {
    readonly options: readonly (infer Option extends ChatInputOptionData)[];
}
    ? [Option] extends [never]
        ? undefined
        : string extends Option["name"]
          ? undefined
          : readonly Option[]
    : undefined;

type ResolvedChannel<Type extends ChannelType = ChannelType> = Extract<
    NonNullable<CommandInteractionOption["channel"]>,
    {
        type: Type extends
            | ChannelType.AnnouncementThread
            | ChannelType.PublicThread
            ? ChannelType.AnnouncementThread | ChannelType.PublicThread
            : Type;
    }
>;

type OptionBaseValue<Option extends ChatInputOptionData> = Option extends {
    readonly type: ApplicationCommandOptionType.String;
}
    ? Option extends {
          readonly choices: readonly (infer Choice extends {
              readonly value: string;
          })[];
      }
        ? [Choice] extends [never]
            ? string
            : Choice["value"]
        : string
    : Option extends {
            readonly type:
                | ApplicationCommandOptionType.Integer
                | ApplicationCommandOptionType.Number;
        }
      ? Option extends {
            readonly choices: readonly (infer Choice extends {
                readonly value: number;
            })[];
        }
          ? [Choice] extends [never]
              ? number
              : Choice["value"]
          : number
      : Option extends { readonly type: ApplicationCommandOptionType.Boolean }
        ? boolean
        : Option extends { readonly type: ApplicationCommandOptionType.User }
          ? User
          : Option extends {
                  readonly type: ApplicationCommandOptionType.Channel;
              }
            ? Option extends {
                  readonly channelTypes: readonly (infer Type extends
                      ChannelType)[];
              }
                ? [Type] extends [never]
                    ? ResolvedChannel
                    : ResolvedChannel<Type>
                : ResolvedChannel
            : Option extends {
                    readonly type: ApplicationCommandOptionType.Role;
                }
              ? NonNullable<CommandInteractionOption["role"]>
              : Option extends {
                      readonly type: ApplicationCommandOptionType.Mentionable;
                  }
                ? NonNullable<
                      CommandInteractionOption["member" | "role" | "user"]
                  >
                : Option extends {
                        readonly type: ApplicationCommandOptionType.Attachment;
                    }
                  ? Attachment
                  : never;

type OptionValue<Option extends ChatInputOptionData> = Option extends {
    readonly required: true;
}
    ? OptionBaseValue<Option>
    : OptionBaseValue<Option> | undefined;

/** Typed `ctx.options` map inferred from a command or subcommand's `options`. */
export type CommandOptionsMap<Options extends readonly ChatInputOptionData[]> =
    {
        readonly [Option in Options[number] as Option["name"]]: OptionValue<Option>;
    };

type AutocompleteOptionBaseValue<Option extends ChatInputOptionData> =
    Option extends { readonly type: ApplicationCommandOptionType.String }
        ? Option extends {
              readonly choices: readonly (infer Choice extends {
                  readonly value: string;
              })[];
          }
            ? [Choice] extends [never]
                ? string
                : Choice["value"]
            : string
        : Option extends {
                readonly type:
                    | ApplicationCommandOptionType.Integer
                    | ApplicationCommandOptionType.Number;
            }
          ? Option extends {
                readonly choices: readonly (infer Choice extends {
                    readonly value: number;
                })[];
            }
              ? [Choice] extends [never]
                  ? number
                  : Choice["value"]
              : number
          : Option extends {
                  readonly type: ApplicationCommandOptionType.Boolean;
              }
            ? boolean
            : string;

/** Partial `ctx.options` map available during autocomplete (entities are raw IDs). */
export type AutocompleteOptionsMap<
    Options extends readonly ChatInputOptionData[],
> = {
    readonly [Option in Options[number] as Option["name"]]:
        | AutocompleteOptionBaseValue<Option>
        | undefined;
};

type FocusedOptionEntry<Option extends ChatInputOptionData> = Option extends {
    readonly autocomplete: true;
    readonly name: infer Name extends string;
    readonly type: infer Type extends
        | ApplicationCommandOptionType.String
        | ApplicationCommandOptionType.Integer
        | ApplicationCommandOptionType.Number;
}
    ? {
          readonly focused: true;
          readonly name: Name;
          readonly type: Type;
          readonly value: string;
      }
    : never;

/** Focused autocomplete option narrowed to the command's `autocomplete: true` options. */
export type AutocompleteFocusedFor<
    Options extends readonly ChatInputOptionData[] | undefined = undefined,
> = Options extends readonly ChatInputOptionData[]
    ? [FocusedOptionEntry<Options[number]>] extends [never]
        ? AutocompleteFocusedOption
        : FocusedOptionEntry<Options[number]>
    : AutocompleteFocusedOption;

const readCommandOption = (
    option: ChatInputOptionData,
    interaction: ChatInputCommandInteraction,
): unknown => {
    const resolver = interaction.options as Partial<
        ChatInputCommandInteraction["options"]
    >;

    switch (option.type) {
        case ApplicationCommandOptionType.String:
            if (typeof resolver.getString === "function") {
                return resolver.getString(option.name) ?? undefined;
            }

            return resolver.get?.(option.name)?.value ?? undefined;

        case ApplicationCommandOptionType.Integer:
            if (typeof resolver.getInteger === "function") {
                return resolver.getInteger(option.name) ?? undefined;
            }

            return resolver.get?.(option.name)?.value ?? undefined;

        case ApplicationCommandOptionType.Number:
            if (typeof resolver.getNumber === "function") {
                return resolver.getNumber(option.name) ?? undefined;
            }

            return resolver.get?.(option.name)?.value ?? undefined;

        case ApplicationCommandOptionType.Boolean:
            if (typeof resolver.getBoolean === "function") {
                return resolver.getBoolean(option.name) ?? undefined;
            }

            return resolver.get?.(option.name)?.value ?? undefined;

        case ApplicationCommandOptionType.User:
            if (typeof resolver.getUser === "function") {
                return resolver.getUser(option.name) ?? undefined;
            }

            return resolver.get?.(option.name)?.user ?? undefined;

        case ApplicationCommandOptionType.Channel:
            if (typeof resolver.getChannel === "function") {
                return resolver.getChannel(option.name) ?? undefined;
            }

            return resolver.get?.(option.name)?.channel ?? undefined;

        case ApplicationCommandOptionType.Role:
            if (typeof resolver.getRole === "function") {
                return resolver.getRole(option.name) ?? undefined;
            }

            return resolver.get?.(option.name)?.role ?? undefined;

        case ApplicationCommandOptionType.Mentionable:
            if (typeof resolver.getMentionable === "function") {
                return resolver.getMentionable(option.name) ?? undefined;
            }

            {
                const supplied = resolver.get?.(option.name);

                return (
                    supplied?.member ??
                    supplied?.user ??
                    supplied?.role ??
                    undefined
                );
            }

        case ApplicationCommandOptionType.Attachment:
            if (typeof resolver.getAttachment === "function") {
                return resolver.getAttachment(option.name) ?? undefined;
            }

            return resolver.get?.(option.name)?.attachment ?? undefined;
    }
};

/** Extract typed option values for a chat-input command or subcommand invocation. */
export const extractCommandOptions = (
    declared: readonly ChatInputOptionData[],
    interaction: ChatInputCommandInteraction,
): Readonly<Record<string, unknown>> => {
    const values: Record<string, unknown> = {};

    for (const option of declared) {
        values[option.name] = readCommandOption(option, interaction);
    }

    return Object.freeze(values);
};

/** Extract partial option values for an autocomplete invocation. */
export const extractAutocompleteOptions = (
    declared: readonly ChatInputOptionData[],
    interaction: AutocompleteInteraction,
): Readonly<Record<string, unknown>> => {
    const resolver = interaction.options as Partial<
        AutocompleteInteraction["options"]
    >;
    const values: Record<string, unknown> = {};

    for (const option of declared) {
        switch (option.type) {
            case ApplicationCommandOptionType.String:
                values[option.name] =
                    typeof resolver.getString === "function"
                        ? (resolver.getString(option.name) ?? undefined)
                        : (resolver.get?.(option.name)?.value ?? undefined);
                break;

            case ApplicationCommandOptionType.Integer:
                values[option.name] =
                    typeof resolver.getInteger === "function"
                        ? (resolver.getInteger(option.name) ?? undefined)
                        : (resolver.get?.(option.name)?.value ?? undefined);
                break;

            case ApplicationCommandOptionType.Number:
                values[option.name] =
                    typeof resolver.getNumber === "function"
                        ? (resolver.getNumber(option.name) ?? undefined)
                        : (resolver.get?.(option.name)?.value ?? undefined);
                break;

            case ApplicationCommandOptionType.Boolean:
                values[option.name] =
                    typeof resolver.getBoolean === "function"
                        ? (resolver.getBoolean(option.name) ?? undefined)
                        : (resolver.get?.(option.name)?.value ?? undefined);
                break;

            default:
                values[option.name] =
                    resolver.get?.(option.name)?.value ?? undefined;
                break;
        }
    }

    return Object.freeze(values);
};
