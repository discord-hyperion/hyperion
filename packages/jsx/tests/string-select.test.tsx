import assert from "node:assert/strict";
import { test } from "node:test";
import { ComponentType } from "discord-api-types/v10";
import {
    ActionRow,
    Bold,
    Button,
    type Child,
    JSXRenderError,
    Modal,
    renderComponents,
    renderStringSelect,
    StringSelect,
} from "../lib/index.ts";
import { jsx } from "../lib/jsx-runtime.ts";

const option = (value = "low") => (
    <StringSelect.Option label={value} value={value} />
);
const menu = (children: Child = option(), customId = "priority") => (
    <StringSelect customId={customId}>{children}</StringSelect>
);

const fails = (run: () => unknown, withCause = false) =>
    assert.throws(run, error => {
        assert.ok(error instanceof JSXRenderError);

        if (withCause) {
            assert.ok(error.cause instanceof Error);
        }

        return true;
    });

test("renders string selects with literal option metadata as Discord API data", () => {
    const actual = renderStringSelect(
        <StringSelect
            customId="priority"
            placeholder="Choose *priority*"
            minValues={0}
            maxValues={2}
            disabled={false}
        >
            <StringSelect.Option
                label="Low *literal*"
                value="low"
                description="No escaping _here_"
                default={false}
                emoji={{ name: "✅" }}
            />
            <StringSelect.Option
                label="High"
                value="high"
                default
                emoji={{ id: "123456789012345678", animated: true }}
            />
        </StringSelect>,
    );
    assert.deepEqual(actual, {
        type: ComponentType.StringSelect,
        custom_id: "priority",
        placeholder: "Choose *priority*",
        min_values: 0,
        max_values: 2,
        disabled: false,
        options: [
            {
                label: "Low *literal*",
                value: "low",
                description: "No escaping _here_",
                default: false,
                emoji: { name: "✅" },
            },
            {
                label: "High",
                value: "high",
                default: true,
                emoji: { id: "123456789012345678", animated: true },
            },
        ],
    });
    const rows = renderComponents(<ActionRow>{menu()}</ActionRow>);
    assert.equal(rows[0]?.type, ComponentType.ActionRow);
    assert.equal(rows[0]?.components[0]?.type, ComponentType.StringSelect);
});

test("renderStringSelect allows omitting customId for params templates, while ActionRow requires it", () => {
    const template = renderStringSelect(
        <StringSelect>{option()}</StringSelect>,
    );

    assert.equal(Object.hasOwn(template, "custom_id"), false);
    assert.equal(template.options.length, 1);
    fails(() =>
        renderComponents(
            <ActionRow>
                <StringSelect>{option()}</StringSelect>
            </ActionRow>,
        ),
    );
});

test("omitted and undefined props preserve omissions, false values and zero", () => {
    for (const flag of [undefined, false, true]) {
        const actual = renderStringSelect(
            <StringSelect
                customId="priority"
                disabled={flag}
                placeholder={undefined}
                minValues={undefined}
                maxValues={undefined}
            >
                <StringSelect.Option
                    label="Low"
                    value="low"
                    default={flag}
                    description={undefined}
                    emoji={undefined}
                />
            </StringSelect>,
        );
        assert.equal(actual.disabled, flag);
        assert.equal(actual.options[0]?.default, flag);
        assert.equal(Object.hasOwn(actual, "placeholder"), false);
        assert.equal(Object.hasOwn(actual, "min_values"), false);
        assert.equal(Object.hasOwn(actual, "max_values"), false);
        assert.equal(
            Object.hasOwn(actual.options[0] ?? {}, "description"),
            false,
        );
    }
    const zero = renderStringSelect(
        <StringSelect customId="priority" minValues={0} placeholder="">
            {option()}
        </StringSelect>,
    );
    assert.equal(zero.min_values, 0);
    assert.equal(zero.placeholder, "");
});

test("components/options evaluate once per render and retain mapped option order", () => {
    let calls = 0;
    const Options = () => {
        calls++;

        return (
            <>
                {["high", "low"].map(value => (
                    <StringSelect.Option
                        key={value}
                        label={value}
                        value={value}
                    />
                ))}
                {false}
                {null}
                {[]}
            </>
        );
    };
    const View = () => (
        <StringSelect customId="priority">
            <Options />
        </StringSelect>
    );
    const tree = <View />;
    assert.equal(calls, 0);
    const first = renderStringSelect(tree);
    const second = renderStringSelect(tree);
    assert.equal(calls, 2);
    assert.deepEqual(
        first.options.map(value => value.value),
        ["high", "low"],
    );
    assert.notEqual(first, second);
    assert.notEqual(first.options[0], second.options[0]);
    if (first.options[0]) first.options[0].label = "Changed";
    assert.equal(second.options[0]?.label, "high");
});

test("emoji data is independent of application objects and later renders", () => {
    const emoji = { name: "✅" };
    const tree = menu(
        <StringSelect.Option label="Low" value="low" emoji={emoji} />,
    );
    const first = renderStringSelect(tree);
    emoji.name = "🔄";
    const second = renderStringSelect(tree);
    assert.deepEqual(first.options[0]?.emoji, { name: "✅" });
    assert.deepEqual(second.options[0]?.emoji, { name: "🔄" });
    assert.equal(Object.isFrozen(emoji), false);
});

test("duplicate option values show both paths without echoing supplied data", () => {
    fails(() =>
        renderStringSelect(
            menu([option("private-value"), option("private-value")]),
        ),
    );
    assert.throws(
        () =>
            renderStringSelect(
                menu([option("private-value"), option("private-value")]),
            ),
        error => {
            assert.ok(error instanceof JSXRenderError);
            assert.match(error.message, /options\[0\]/);
            assert.match(error.message, /options\[1\]/);
            assert.ok(!error.message.includes("private-value"));

            return true;
        },
    );
    const rows = renderComponents([
        <ActionRow>{menu(option("low"), "first")}</ActionRow>,
        <ActionRow>{menu(option("low"), "second")}</ActionRow>,
    ]);
    assert.equal(rows.length, 2);
    assert.deepEqual(renderStringSelect(menu()), renderStringSelect(menu()));
});

for (const order of ["button-first", "select-first"] as const) {
    test(`duplicate IDs span buttons and selects: ${order}`, () => {
        const button = (
            <ActionRow>
                <Button customId="private-id" style="primary">
                    Button
                </Button>
            </ActionRow>
        );
        const select = <ActionRow>{menu(option(), "private-id")}</ActionRow>;
        assert.throws(
            () =>
                renderComponents(
                    order === "button-first"
                        ? [button, select]
                        : [select, button],
                ),
            error => {
                assert.ok(error instanceof JSXRenderError);
                assert.match(error.message, /components\[0\]/);
                assert.match(error.message, /components\[1\]/);
                assert.ok(!error.message.includes("private-id"));

                return true;
            },
        );
    });
}

test("duplicate menu IDs are rejected while separate renders may reuse them", () => {
    const row = <ActionRow>{menu()}</ActionRow>;
    fails(() => renderComponents([row, row]));
    assert.deepEqual(renderComponents(row)[0], renderComponents(row)[0]);
});

for (const [name, view] of [
    ["empty root", null],
    ["multiple roots", [menu(), menu()]],
    ["wrong root", option()],
    ["row root", <ActionRow>{menu()}</ActionRow>],
    ["bare text", "private text"],
    ["menu text", menu("private text")],
    ["menu number", menu(0)],
    ["nested menu", menu(menu())],
    ["nested row", menu(<ActionRow />)],
    [
        "button option",
        menu(
            <Button customId="a" style="primary">
                A
            </Button>,
        ),
    ],
    ["formatting option", menu(<Bold>Private text</Bold>)],
    ["modal control", menu(<Modal.TextInput customId="a" />)],
    [
        "option children",
        menu(
            jsx(StringSelect.Option, {
                label: "Low",
                value: "low",
                children: "private text",
            }),
        ),
    ],
    ["raw option", menu({ label: "Low", value: "low" } as unknown as Child)],
    [
        "raw menu",
        {
            type: ComponentType.StringSelect,
            custom_id: "priority",
            options: [],
        } as unknown as Child,
    ],
    ["promise", Promise.resolve(null) as unknown as Child],
] as const) {
    test(`rejects ${name} with structural context`, () => {
        assert.throws(
            () => renderStringSelect(view),
            error => {
                assert.ok(error instanceof JSXRenderError);
                assert.ok(!error.message.includes("private text"));

                return true;
            },
        );
    });
}

test("bare menus and options need explicit rows in message rendering", () => {
    fails(() => renderComponents(menu()));
    fails(() => renderComponents(option()));
    fails(() => renderComponents(<ActionRow>{option()}</ActionRow>));
    assert.deepEqual(renderComponents(null), []);
});

for (const prop of ["id", "options", "onSelect"]) {
    test(`rejects unsupported menu prop ${prop}`, () => {
        fails(() =>
            renderStringSelect(
                jsx(StringSelect, {
                    customId: "priority",
                    children: option(),
                    [prop]: true,
                }),
            ),
        );
    });
}

for (const [name, view] of [
    ["empty menu", <StringSelect customId="priority" />],
    [
        "too many options",
        menu(Array.from({ length: 26 }, (_, i) => option(String(i)))),
    ],
    ["empty ID", menu(option(), "")],
    [
        "long label",
        menu(<StringSelect.Option label={"x".repeat(101)} value="low" />),
    ],
    ["empty label", menu(<StringSelect.Option label="" value="low" />)],
    ["empty value", menu(<StringSelect.Option label="Low" value="" />)],
    [
        "empty description",
        menu(<StringSelect.Option label="Low" value="low" description="" />),
    ],
    [
        "invalid emoji",
        menu(<StringSelect.Option label="Low" value="low" emoji={{}} />),
    ],
    [
        "invalid minimum",
        <StringSelect customId="priority" minValues={-1}>
            {option()}
        </StringSelect>,
    ],
    [
        "invalid maximum",
        <StringSelect customId="priority" maxValues={0}>
            {option()}
        </StringSelect>,
    ],
    [
        "non-integer minimum",
        <StringSelect customId="priority" minValues={0.5}>
            {option()}
        </StringSelect>,
    ],
    [
        "minimum exceeds options",
        <StringSelect customId="priority" minValues={2}>
            {option()}
        </StringSelect>,
    ],
    [
        "minimum exceeds maximum",
        <StringSelect customId="priority" minValues={2} maxValues={1}>
            {[option("low"), option("high")]}
        </StringSelect>,
    ],
    [
        "long placeholder",
        <StringSelect customId="priority" placeholder={"x".repeat(151)}>
            {option()}
        </StringSelect>,
    ],
    [
        "null disabled",
        jsx(StringSelect, {
            customId: "priority",
            disabled: null,
            children: option(),
        }),
    ],
    [
        "null default",
        menu(
            jsx(StringSelect.Option, {
                label: "Low",
                value: "low",
                default: null,
            }),
        ),
    ],
] as const) {
    test(`rejects ${name} with original causes`, () => {
        fails(() => renderStringSelect(view), true);
    });
}

test("metadata rejects non-string values rather than coercing them", () => {
    for (const prop of ["label", "value", "description"]) {
        fails(() =>
            renderStringSelect(
                menu(
                    jsx(StringSelect.Option, {
                        label: "Low",
                        value: "low",
                        [prop]: null,
                    }),
                ),
            ),
        );
    }
    fails(() =>
        renderStringSelect(
            jsx(StringSelect, {
                customId: "priority",
                placeholder: null,
                children: option(),
            }),
        ),
    );
});

test("row validation enforces cardinality and mixing constraints", () => {
    fails(
        () =>
            renderComponents(
                <ActionRow>
                    {menu()}
                    {menu(option(), "other")}
                </ActionRow>,
            ),
        true,
    );
    fails(
        () =>
            renderComponents(
                <ActionRow>
                    {menu()}
                    <Button customId="button" style="primary">
                        A
                    </Button>
                </ActionRow>,
            ),
        true,
    );
});
