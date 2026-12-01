import {
    type APISelectMenuComponent,
    Collection,
    type ComponentType,
} from "discord.js";
import type { Logger } from "pino";
import type {
    CustomIdParams,
    ParamValues,
} from "../components/custom-id-params.ts";
import {
    type AnySelectMenuHandler,
    SelectMenuHandler,
} from "../components/select-menu.ts";
import { validateSelectTemplate } from "../util/declaration.ts";
import { buildTemplate } from "./build-template.ts";
import { loadComponentHandlers } from "./load-modules.ts";
import { resolveRoute } from "./resolve-route.ts";

export class SelectMenuRegistry extends Collection<
    string,
    AnySelectMenuHandler
> {
    /** Params handlers by route, shared by every select type. */
    readonly routes = new Collection<string, AnySelectMenuHandler>();

    constructor(private readonly logger?: Logger) {
        super();
    }

    /**
     * Exact custom ID first, then a params route. A handler of another select
     * type is unmatched, and is rejected before its params are decoded.
     */
    resolve(customId: string, componentType: ComponentType) {
        const match = resolveRoute(this, this.routes, customId, {
            accepts: selectMenu => selectMenu.componentType === componentType,
            logger: this.logger,
            kind: "select-menu",
        });

        return match && { selectMenu: match.handler, raw: match.raw };
    }

    /** A fresh Discord API copy of a handler's template with its custom ID set. */
    build(customId: string): APISelectMenuComponent;
    build<Keys extends readonly string[]>(
        definition: CustomIdParams<Keys>,
        values: ParamValues<Keys>,
    ): APISelectMenuComponent;
    build(
        target: string | CustomIdParams,
        values?: ParamValues<readonly string[]>,
    ) {
        return buildTemplate<APISelectMenuComponent, AnySelectMenuHandler>(
            "select menu",
            this,
            this.routes,
            target,
            values,
        );
    }

    async load(root: string | URL = process.cwd()) {
        await loadComponentHandlers<AnySelectMenuHandler>(
            this,
            root,
            "select-menus",
            SelectMenuHandler,
            "defineSelectMenu",
            (selectMenu, data) => {
                validateSelectTemplate(data, selectMenu.componentType);
            },
            this.logger,
            this.routes,
        );
    }
}
