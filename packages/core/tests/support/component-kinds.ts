import { ButtonStyle, ComponentType, TextInputStyle } from "discord.js";
import type { HyperionClient } from "../../src/client/index.ts";
import {
    ButtonRegistry,
    ModalRegistry,
    SelectMenuRegistry,
} from "../../src/registries/index.ts";

const componentModule = (file: string) =>
    new URL(`../../src/components/${file}.ts`, import.meta.url).href;

export type ComponentKind = {
    /** Noun used in framework error messages, e.g. "select menu". */
    noun: string;
    /** Folder under `<root>/src`, which is also the `client` property's source. */
    folder: string;
    property: keyof Pick<HyperionClient, "buttons" | "modals" | "selectMenus">;
    Registry: new () => ButtonRegistry | ModalRegistry | SelectMenuRegistry;
    /** Source of a valid handler module with the given custom ID. */
    source: (id: string, extra?: string) => string;
    /** Invalid modules that only make sense for this kind. */
    brokenModules: Record<string, string>;
};

export const buttonKind: ComponentKind = {
    noun: "button",
    folder: "buttons",
    property: "buttons",
    Registry: ButtonRegistry,
    source: (id, extra = "") => `
    import { defineButton } from ${JSON.stringify(componentModule("button"))};
    export default defineButton({
        template: {
            type: ${ComponentType.Button},
            customId: ${JSON.stringify(id)},
            style: ${ButtonStyle.Primary},
            label: "Click",
        },
        ...{ ${extra} },
        async run() {},
    })
`,
    get brokenModules() {
        return {
            "link button": `
    import { defineButton } from ${JSON.stringify(componentModule("button"))};
    export default defineButton({
        template: {
            type: ${ComponentType.Button},
            customId: "link",
            style: ${ButtonStyle.Link},
            url: "https://example.com",
            label: "Click",
        },
        async run() {},
    })
`,
        };
    },
};

export const modalKind: ComponentKind = {
    noun: "modal",
    folder: "modals",
    property: "modals",
    Registry: ModalRegistry,
    source: (id, extra = "") => `
    import { defineModal } from ${JSON.stringify(componentModule("modal"))};
    export default defineModal({
        template: {
            customId: ${JSON.stringify(id)},
            title: "Feedback",
            components: [
                {
                    type: ${ComponentType.Label},
                    label: "Message",
                    component: {
                        type: ${ComponentType.TextInput},
                        customId: "message",
                        style: ${TextInputStyle.Short},
                    },
                },
            ],
        },
        ...{ ${extra} },
        async run() {},
    })
`,
    get brokenModules() {
        return {
            "wrong template": `
    import { defineModal } from ${JSON.stringify(componentModule("modal"))};
    export default defineModal({
        template: {
            type: ${ComponentType.Button},
            customId: "wrong",
            style: ${ButtonStyle.Primary},
            label: "Click",
        },
        async run() {},
    })
`,
            "missing title": `
    import { defineModal } from ${JSON.stringify(componentModule("modal"))};
    export default defineModal({
        template: {
            customId: "title",
            components: [
                {
                    type: ${ComponentType.Label},
                    label: "Message",
                    component: {
                        type: ${ComponentType.TextInput},
                        customId: "message",
                        style: ${TextInputStyle.Short},
                    },
                },
            ],
        },
        async run() {},
    })
`,
            "empty components": `
    import { defineModal } from ${JSON.stringify(componentModule("modal"))};
    export default defineModal({
        template: {
            customId: "empty",
            title: "Empty",
            components: [],
        },
        async run() {},
    })
`,
        };
    },
};

export const selectMenuKind: ComponentKind = {
    noun: "select menu",
    folder: "select-menus",
    property: "selectMenus",
    Registry: SelectMenuRegistry,
    source: (id, extra = "") => `
    import { defineSelectMenu } from ${JSON.stringify(componentModule("select-menu"))};
    export default defineSelectMenu({
        template: {
            type: ${ComponentType.StringSelect},
            customId: ${JSON.stringify(id)},
            options: [{ label: "Blue", value: "blue" }],
        },
        ...{ ${extra} },
        async run() {},
    })
`,
    get brokenModules() {
        return {
            "wrong component type": `
    import { defineSelectMenu } from ${JSON.stringify(componentModule("select-menu"))};
    export default defineSelectMenu({
        template: {
            type: ${ComponentType.Button},
            customId: "wrong",
            style: ${ButtonStyle.Primary},
            label: "Click",
        },
        async run() {},
    })
`,
        };
    },
};

export const componentKinds: readonly ComponentKind[] = [
    buttonKind,
    modalKind,
    selectMenuKind,
];
