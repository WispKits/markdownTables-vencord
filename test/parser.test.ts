/*
 * MarkdownTables parser tests
 * Run: npm test  (uses esbuild)
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { parseMarkdownTableMatch, parseMarkdownTables } from "../src/parser";

function assertDeepEqual(actual: unknown, expected: unknown, message: string) {
    const a = JSON.stringify(actual);
    const e = JSON.stringify(expected);
    if (a !== e) {
        throw new Error(`${message}\nExpected: ${e}\nActual:   ${a}`);
    }
}

const fixtures = [
    {
        name: "basic pipe table",
        input: [
            "| Name | Status |",
            "| --- | --- |",
            "| Alpha | Ready |",
        ].join("\n"),
        expected: [{
            header: ["Name", "Status"],
            alignments: [null, null],
            rows: [["Alpha", "Ready"]],
            startLine: 0,
            endLine: 2,
        }],
    },
    {
        name: "alignment markers",
        input: [
            "| Left | Center | Right |",
            "| :--- | :---: | ---: |",
            "| A | B | C |",
        ].join("\n"),
        expected: [{
            header: ["Left", "Center", "Right"],
            alignments: ["left", "center", "right"],
            rows: [["A", "B", "C"]],
            startLine: 0,
            endLine: 2,
        }],
    },
    {
        name: "escaped pipes inside cells",
        input: [
            "| Key | Value |",
            "| --- | --- |",
            "| A \\| B | C |",
        ].join("\n"),
        expected: [{
            header: ["Key", "Value"],
            alignments: [null, null],
            rows: [["A | B", "C"]],
            startLine: 0,
            endLine: 2,
        }],
    },
    {
        name: "no outer pipes",
        input: [
            "Name | Status",
            "--- | ---",
            "Alpha | Ready",
        ].join("\n"),
        expected: [{
            header: ["Name", "Status"],
            alignments: [null, null],
            rows: [["Alpha", "Ready"]],
            startLine: 0,
            endLine: 2,
        }],
    },
    {
        name: "multiple tables",
        input: [
            "| A | B |",
            "| --- | --- |",
            "| 1 | 2 |",
            "",
            "| C | D |",
            "| --- | --- |",
            "| 3 | 4 |",
        ].join("\n"),
        expected: [
            {
                header: ["A", "B"],
                alignments: [null, null],
                rows: [["1", "2"]],
                startLine: 0,
                endLine: 2,
            },
            {
                header: ["C", "D"],
                alignments: [null, null],
                rows: [["3", "4"]],
                startLine: 4,
                endLine: 6,
            },
        ],
    },
    {
        name: "normal text around table",
        input: [
            "Before the table",
            "",
            "| A | B |",
            "| --- | --- |",
            "| 1 | 2 |",
            "",
            "After the table",
        ].join("\n"),
        expected: [{
            header: ["A", "B"],
            alignments: [null, null],
            rows: [["1", "2"]],
            startLine: 2,
            endLine: 4,
        }],
    },
    {
        name: "short rows padded, extra cells trimmed",
        input: [
            "| A | B | C |",
            "| --- | --- | --- |",
            "| 1 | 2 |",
            "| 3 | 4 | 5 | 6 |",
        ].join("\n"),
        expected: [{
            header: ["A", "B", "C"],
            alignments: [null, null, null],
            rows: [
                ["1", "2", ""],
                ["3", "4", "5"],
            ],
            startLine: 0,
            endLine: 3,
        }],
    },
    {
        name: "fenced code is ignored",
        input: [
            "```",
            "| A | B |",
            "| --- | --- |",
            "| 1 | 2 |",
            "```",
        ].join("\n"),
        expected: [],
    },
    {
        name: "malformed separator is rejected",
        input: [
            "| A | B |",
            "| --- | nope |",
            "| 1 | 2 |",
        ].join("\n"),
        expected: [],
    },
];

for (const fixture of fixtures) {
    assertDeepEqual(parseMarkdownTables(fixture.input), fixture.expected, fixture.name);
}

const matchFixtures = [
    {
        name: "match keeps leading text",
        input: [
            "Before table",
            "| A | B |",
            "| --- | --- |",
            "| 1 | 2 |",
            "After table",
        ].join("\n"),
        expected: {
            leadingMarkdown: "Before table\n",
            tableRaw: [
                "| A | B |",
                "| --- | --- |",
                "| 1 | 2 |",
            ].join("\n"),
            table: {
                header: ["A", "B"],
                alignments: [null, null],
                rows: [["1", "2"]],
                startLine: 1,
                endLine: 3,
            },
        },
    },
];

for (const fixture of matchFixtures) {
    const actual = parseMarkdownTableMatch(fixture.input);
    if (!actual) throw new Error(`${fixture.name}: expected a match, got null`);
    assertDeepEqual(
        { leadingMarkdown: actual.leadingMarkdown, tableRaw: actual.tableRaw, table: actual.table },
        fixture.expected,
        fixture.name,
    );
}

console.log(`OK - ${fixtures.length + matchFixtures.length} parser fixtures passed`);