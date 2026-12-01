import assert from "node:assert/strict";
import { test } from "node:test";
import { ButtonStyle, ComponentType } from "discord-api-types/v10";
import {
    ActionRow,
    Bold,
    Button,
    type Child,
    JSXRenderError,
    Modal,
    renderButton,
    renderComponents,
} from "../lib/index.ts";
import { jsx } from "../lib/jsx-runtime.ts";

for (const [style, numeric] of [
    ["primary", ButtonStyle.Primary],
    ["secondary", ButtonStyle.Secondary],
    ["success", ButtonStyle.Success],
    ["danger", ButtonStyle.Danger],
] as const) {
    test(`renders ${style} buttons from string and enum styles`, () => {
        for (const value of [style, numeric]) {
            const result = renderButton(
                <Button customId="refresh" style={value}>
                    Refresh *literal*
                </Button>,
            );
            assert.deepEqual(result, {
                type: ComponentType.Button,
                style: numeric,
                custom_id: "refresh",
                label: "Refresh *literal*",
            });
        }
    });
}

test("renderButton allows omitting customId for params templates, while ActionRow requires it", () => {
    const template = renderButton(<Button style="primary">Close</Button>);

    assert.deepEqual(template, {
        type: ComponentType.Button,
        style: ButtonStyle.Primary,
        label: "Close",
    });
    assert.equal(Object.hasOwn(template, "custom_id"), false);
    assert.throws(
        () =>
            renderComponents(
                <ActionRow>
                    <Button style="primary">Close</Button>
                </ActionRow>,
            ),
        JSXRenderError,
    );
});

test("rows combine interactive, link, and premium buttons with literal URLs and native emoji objects", () => {
    const rows = renderComponents(
        <ActionRow>
            <Button customId="done" style="success" emoji={{ name: "✅" }} />
            <Button
                url="discord://example"
                disabled={false}
                emoji={{ id: "123456789012345678", animated: true }}
            >
                Open
            </Button>
            <Button skuId="987654321098765432" disabled />
        </ActionRow>,
    );
    assert.deepEqual(rows, [
        {
            type: ComponentType.ActionRow,
            components: [
                {
                    type: ComponentType.Button,
                    style: ButtonStyle.Success,
                    custom_id: "done",
                    emoji: { name: "✅" },
                },
                {
                    type: ComponentType.Button,
                    style: ButtonStyle.Link,
                    url: "discord://example",
                    disabled: false,
                    emoji: { id: "123456789012345678", animated: true },
                    label: "Open",
                },
                {
                    type: ComponentType.Button,
                    style: ButtonStyle.Premium,
                    sku_id: "987654321098765432",
                    disabled: true,
                },
            ],
        },
    ]);
});

test("reusable components, fragments, arrays, labels and keys evaluate once per render", () => {
    let evaluations = 0;
    const Label = () => {
        evaluations++;

        return (
            <>
                Todo {0}
                {false}
                {null}
            </>
        );
    };
    const Rows = () => (
        <>
            {["a", "b"].map(id => (
                <ActionRow key={id}>
                    <Button customId={id} style="primary">
                        <Label />
                    </Button>
                </ActionRow>
            ))}
        </>
    );
    const tree = <Rows />;
    assert.equal(evaluations, 0);
    const first = renderComponents(tree);
    const second = renderComponents(tree);
    assert.equal(evaluations, 4);
    const firstData = first[0]?.components[0];
    assert.ok(firstData && "label" in firstData);
    assert.equal(firstData.label, "Todo 0");
    assert.notEqual(first[0], second[0]);
    assert.notEqual(first[0]?.components[0], second[0]?.components[0]);
    firstData.label = "Changed";
    const secondData = second[0]?.components[0];
    assert.ok(secondData && "label" in secondData);
    assert.equal(secondData.label, "Todo 0");
});

test("empty roots support clearing controls, but empty rows fail validation", () => {
    assert.deepEqual(
        renderComponents(
            <>
                {null}
                {false}
                {[]}
            </>,
        ),
        [],
    );
    assert.throws(() => renderComponents(<ActionRow />), JSXRenderError);
    assert.throws(() => renderButton(null), JSXRenderError);
    assert.throws(
        () =>
            renderButton([
                <Button customId="a" style="primary">
                    A
                </Button>,
                <Button customId="b" style="primary">
                    B
                </Button>,
            ]),
        JSXRenderError,
    );
});

test("only undefined disabled values omit the property; explicit false and true survive", () => {
    for (const disabled of [undefined, false, true]) {
        const result = renderButton(
            <Button customId="a" style="primary" disabled={disabled}>
                A
            </Button>,
        );
        assert.equal(result.disabled, disabled);
    }
    assert.throws(
        () =>
            renderButton(
                jsx(Button, {
                    customId: "a",
                    style: "primary",
                    disabled: null,
                    children: "A",
                }),
            ),
        JSXRenderError,
    );
});

test("duplicate IDs identify both paths without echoing the ID, and separate renders can reuse IDs", () => {
    const tree = (
        <ActionRow>
            <Button customId="private-route" style="primary">
                A
            </Button>
        </ActionRow>
    );
    assert.throws(
        () => renderComponents([tree, tree]),
        error => {
            assert.ok(error instanceof JSXRenderError);
            assert.match(error.message, /components\[0\].children\[0\]/);
            assert.match(error.message, /components\[1\].children\[0\]/);
            assert.ok(!error.message.includes("private-route"));

            return true;
        },
    );
    assert.deepEqual(renderComponents(tree)[0], renderComponents(tree)[0]);
});

for (const [name, view] of [
    [
        "bare button",
        <Button customId="a" style="primary">
            A
        </Button>,
    ],
    ["bare text", "private text"],
    [
        "nested row",
        <ActionRow>
            <ActionRow />
        </ActionRow>,
    ],
    ["row text", <ActionRow>private text</ActionRow>],
    [
        "modal control",
        <ActionRow>
            <Modal.TextInput customId="a" />
        </ActionRow>,
    ],
    [
        "formatted label",
        <ActionRow>
            <Button customId="a" style="primary">
                <Bold>Private</Bold>
            </Button>
        </ActionRow>,
    ],
    ["raw object", { type: ComponentType.ActionRow, components: [] }],
    ["promise", Promise.resolve(null)],
] as const) {
    test(`rejects ${name} without leaking supplied text`, () => {
        assert.throws(
            () => renderComponents(view as Child),
            error => {
                assert.ok(error instanceof JSXRenderError);
                assert.ok(!error.message.includes("private text"));

                return true;
            },
        );
    });
}

for (const props of [
    { url: "https://example.com", customId: "a" },
    { url: "https://example.com", style: "primary" },
    { url: "https://example.com", skuId: "123456789012345678" },
    { skuId: "123456789012345678", customId: "a" },
    { skuId: "123456789012345678", style: "primary" },
    { skuId: "123456789012345678", emoji: { name: "💎" } },
    { skuId: 123 },
    { customId: "a" },
    { style: "primary" },
    { customId: "a", style: 6 },
    { customId: "a", style: "primary", id: 1 },
    { customId: "a", style: "primary", onClick: () => {} },
    { customId: "a", style: "primary", label: "A" },
]) {
    test(`rejects invalid button props ${Object.keys(props).join(",")}`, () => {
        assert.throws(
            () =>
                renderComponents(
                    <ActionRow>
                        {jsx(Button, { ...props, children: "A" })}
                    </ActionRow>,
                ),
            JSXRenderError,
        );
    });
}

test("premium buttons reject labels and non-string or invalid SKU IDs", () => {
    assert.throws(
        () =>
            renderComponents(
                <ActionRow>
                    {jsx(Button, {
                        skuId: "123456789012345678",
                        children: "Buy",
                    })}
                </ActionRow>,
            ),
        /cannot have a label/,
    );
    assert.throws(
        () =>
            renderComponents(
                <ActionRow>{jsx(Button, { skuId: 123 })}</ActionRow>,
            ),
        /string skuId/,
    );
    assert.throws(
        () =>
            renderComponents(
                <ActionRow>
                    <Button skuId="not-a-snowflake" />
                </ActionRow>,
            ),
        error => {
            assert.ok(error instanceof JSXRenderError);
            assert.ok(error.cause instanceof Error);
            assert.match(error.path, /components\[0\]/);

            return true;
        },
    );
});

test("standalone rendering rejects link and premium buttons", () => {
    assert.throws(
        () => renderButton(<Button url="https://example.com">Open</Button>),
        /only interactive/,
    );
    assert.throws(
        () => renderButton(<Button skuId="123456789012345678" />),
        /only interactive/,
    );
});

test("validation failures retain causes and structural paths", () => {
    for (const view of [
        <Button customId="" style="primary">
            A
        </Button>,
        <Button customId="a" style="primary">
            {"x".repeat(81)}
        </Button>,
        <Button customId="a" style="primary" />,
        <Button url="ftp://example.com">Open</Button>,
        <Button customId="a" style="primary" emoji={{}} />,
    ]) {
        assert.throws(
            () => renderComponents(<ActionRow>{view}</ActionRow>),
            error => {
                assert.ok(error instanceof JSXRenderError);
                assert.ok(error.cause instanceof Error);
                assert.match(error.path, /components\[0\]/);

                return true;
            },
        );
    }
    assert.throws(
        () =>
            renderComponents(
                <ActionRow>
                    {Array.from({ length: 6 }, (_, i) => (
                        <Button customId={String(i)} style="primary">
                            A
                        </Button>
                    ))}
                </ActionRow>,
            ),
        JSXRenderError,
    );
});

test("renderComponents leaves aggregate message limits to its caller", () => {
    const rows = renderComponents(
        Array.from({ length: 6 }, (_, i) => (
            <ActionRow>
                <Button customId={String(i)} style="primary">
                    A
                </Button>
            </ActionRow>
        )),
    );
    assert.equal(rows.length, 6);
});

test("rendered emoji data is independent of application objects and later renders", () => {
    const emoji = { name: "✅" };
    const tree = <Button customId="done" style="success" emoji={emoji} />;
    const first = renderButton(tree);
    emoji.name = "🔄";
    const second = renderButton(tree);
    assert.deepEqual(first.emoji, { name: "✅" });
    assert.deepEqual(second.emoji, { name: "🔄" });
    assert.equal(Object.isFrozen(emoji), false);
});
