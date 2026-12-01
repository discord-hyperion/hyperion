import { defineSelectMenu } from "@hyperion-js/core";
import {
    RoleSelect,
    renderRoleSelect,
    renderUserSelect,
    UserSelect,
} from "@hyperion-js/jsx";
import { ComponentType } from "discord.js";

export default defineSelectMenu({
    template: renderUserSelect(
        <UserSelect customId="consumer.assignee" maxValues={1} />,
    ),
    run: async ctx => {
        await ctx.interaction.update({
            content: `Assignee: ${ctx.interaction.values.join(",")}`,
        });
    },
});

export const duplicateComponentType = () =>
    defineSelectMenu({
        // @ts-expect-error Templated select menus take their kind from template.type.
        componentType: ComponentType.UserSelect,
        template: renderRoleSelect(<RoleSelect customId="consumer.assignee" />),
        run: async () => {},
    });
