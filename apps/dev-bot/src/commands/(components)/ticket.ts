import { randomBytes } from "node:crypto";
import { defineCommand } from "@hyperion-js/core";
import {
    ApplicationCommandOptionType,
    ButtonStyle,
    ComponentType,
} from "discord.js";
import { closeTicket } from "../../buttons/close-ticket.ts";
import { renameTicket } from "../../buttons/rename-ticket.ts";
import { ticketsInServer } from "../../guards/tickets-in-server.ts";
import { assignTicket } from "../../select-menus/assign-ticket.ts";

export default defineCommand({
    command: {
        name: "ticket",
        description: "Open a ticket with Assign, Close, and Rename controls.",
        options: [
            {
                type: ApplicationCommandOptionType.String,
                name: "subject",
                description: "What the ticket is about",
                required: true,
                maxLength: 100,
            },
        ],
    },
    ephemeral: false,
    guards: [ticketsInServer],
    run: async ctx => {
        // Handlers stay stateless: the ticket's identity travels in each control.
        const ticket = {
            ticketId: randomBytes(4).toString("hex"),
            owner: ctx.interaction.user.id,
        };

        await ctx.reply({
            content: `Ticket ${ticket.ticketId}: ${ctx.options.subject}`,
            allowedMentions: { parse: [] },
            components: [
                {
                    type: ComponentType.ActionRow,
                    components: [
                        {
                            type: ComponentType.UserSelect,
                            custom_id: assignTicket(ticket),
                            placeholder: "Assign to…",
                        },
                    ],
                },
                {
                    type: ComponentType.ActionRow,
                    components: [
                        {
                            type: ComponentType.Button,
                            style: ButtonStyle.Danger,
                            label: "Close",
                            custom_id: closeTicket(ticket),
                        },
                        {
                            type: ComponentType.Button,
                            style: ButtonStyle.Secondary,
                            label: "Rename",
                            custom_id: renameTicket(ticket),
                        },
                    ],
                },
            ],
        });
    },
});
