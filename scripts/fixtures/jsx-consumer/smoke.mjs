import assert from "node:assert/strict";
import {
    ActionRow,
    Bold,
    Button,
    Embed,
    Modal,
    renderButton,
    renderComponents,
    renderEmbed,
    renderModal,
    renderStringSelect,
    StringSelect,
} from "@hyperion-js/jsx";
import { jsxDEV } from "@hyperion-js/jsx/jsx-dev-runtime";
import { Fragment, jsx, jsxs } from "@hyperion-js/jsx/jsx-runtime";

const view = jsxs(Embed, {
    children: [
        jsx(Embed.Title, { children: "Standalone" }),
        jsx(Embed.Description, { children: jsx(Bold, { children: "Hello" }) }),
    ],
});
const result = renderEmbed(view);
assert.equal(result.description, "**Hello**");
assert.equal(
    renderEmbed(jsxDEV(Fragment, { children: view })).title,
    "Standalone",
);
assert.throws(() => import.meta.resolve("@hyperion-js/core"), {
    code: "ERR_MODULE_NOT_FOUND",
});
console.log(
    "PASS standalone JSX production/development runtimes, API data and no core dependency",
);

const modalView = jsx(Modal, {
    customId: "standalone.modal",
    title: "Standalone modal",
    children: jsx(Modal.Label, {
        text: "Name",
        children: jsx(Modal.TextInput, { customId: "name" }),
    }),
});
const modal = renderModal(modalView);
assert.equal(modal.custom_id, "standalone.modal");
const secondModal = renderModal(jsxDEV(Fragment, { children: modalView }));
assert.notEqual(secondModal, modal);
assert.notEqual(secondModal.components[0], modal.components[0]);
console.log("PASS standalone modal renderer and fresh nested API data");

const buttonView = jsx(Button, {
    customId: "standalone.refresh",
    style: "primary",
    children: "Refresh",
});
const button = renderButton(buttonView);
assert.equal(button.custom_id, "standalone.refresh");
const rowsView = jsx(ActionRow, { children: buttonView });
const rows = renderComponents(rowsView);
assert.equal(rows[0].type, 1);
assert.equal(rows[0].components[0].custom_id, "standalone.refresh");
const devRows = renderComponents(jsxDEV(Fragment, { children: rowsView }));
assert.notEqual(rows[0], devRows[0]);
assert.notEqual(rows[0].components[0], devRows[0].components[0]);
assert.deepEqual(renderComponents(null), []);
console.log(
    "PASS standalone button/row renderers, runtime exports and API data",
);

const selectView = jsx(StringSelect, {
    customId: "standalone.priority",
    minValues: 0,
    disabled: false,
    children: jsx(StringSelect.Option, {
        label: "Low",
        value: "low",
        default: false,
    }),
});
const select = renderStringSelect(selectView);
assert.equal(select.options[0].default, false);
const selectRows = renderComponents(jsx(ActionRow, { children: selectView }));
assert.equal(selectRows[0].components[0].custom_id, "standalone.priority");
const devSelect = renderStringSelect(
    jsxDEV(Fragment, { children: selectView }),
);
assert.notEqual(select, devSelect);
assert.notEqual(select.options[0], devSelect.options[0]);
console.log("PASS standalone string selects, API data and automatic runtimes");
