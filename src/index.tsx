/*
 * MarkdownTables — a Vencord/Vesktop plugin
 * Renders GitHub-style markdown tables inside Discord messages.
 *
 * Inspired by yafyx/markdownTables (Equicord).
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import ErrorBoundary from "@components/ErrorBoundary";
import { classNameFactory } from "@utils/css";
import definePlugin from "@utils/types";
import { waitFor } from "@webpack";
import { Parser } from "@webpack/common";
import type { ReactNode } from "react";

import { type MarkdownTableMatch, parseMarkdownTableMatch, type TableAlignment } from "./parser";
import managedStyle from "./styles.css?managed";

const cl = classNameFactory("vc-markdownTables-");

const TABLE_RULE = "markdownTable";

type ParsedCell = unknown[];
type ParserState = Record<string, unknown> & { inline?: boolean; messageId?: string };
type ParserParse = (source: string, state: ParserState) => ParsedCell;
type ParserOutput = (node: unknown, state: ParserState) => ReactNode;

interface MarkdownTableNode {
    before: ParsedCell;
    raw: string;
    alignments: TableAlignment[];
    header: ParsedCell[];
    rows: ParsedCell[][];
}

interface MarkdownTableCapture extends RegExpExecArray {
    markdownTable: MarkdownTableMatch;
}

interface MarkdownRule {
    order: number;
    match(source: string, state: ParserState): MarkdownTableCapture | null;
    parse(capture: MarkdownTableCapture, parse: ParserParse, state: ParserState): MarkdownTableNode;
    react(node: MarkdownTableNode, output: ParserOutput, state: ParserState): ReactNode;
}

function alignmentClass(alignment: TableAlignment): string | undefined {
    if (alignment === "left") return cl("align-left");
    if (alignment === "center") return cl("align-center");
    if (alignment === "right") return cl("align-right");
    return undefined;
}

function createTableCapture(markdownTable: MarkdownTableMatch, input: string): MarkdownTableCapture {
    return Object.assign([markdownTable.raw] as unknown as RegExpExecArray, {
        index: 0,
        input,
        groups: undefined,
        markdownTable,
    }) as MarkdownTableCapture;
}

function renderParsedNodes(nodes: ParsedCell, output: ParserOutput, state: ParserState): ReactNode {
    return nodes.map(node => output(node, state));
}

function parseCellContent(cells: string[], parse: ParserParse, state: ParserState): ParsedCell[] {
    const inlineState: ParserState = { ...state, inline: true };
    return cells.map(cell => parse(cell, inlineState));
}

function TableBlock({ node, output, state }: { node: MarkdownTableNode; output: ParserOutput; state: ParserState; }) {
    return (
        <div className={cl("root")}>
            <div className={cl("scroll")}>
                <table className={cl("table")}>
                    {node.header.length > 0 && (
                        <thead>
                            <tr>
                                {node.header.map((cell, cellIndex) => (
                                    <th className={alignmentClass(node.alignments[cellIndex])} key={cellIndex} scope="col">
                                        {renderParsedNodes(cell, output, state)}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                    )}
                    <tbody>
                        {node.rows.map((row, rowIndex) => (
                            <tr key={rowIndex}>
                                {row.map((cell, cellIndex) => (
                                    <td className={alignmentClass(node.alignments[cellIndex])} key={cellIndex}>
                                        {renderParsedNodes(cell, output, state)}
                                    </td>
                                ))}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
}

const MarkdownTableRenderer = ErrorBoundary.wrap(function MarkdownTableRenderer({ node, output, state }: { node: MarkdownTableNode; output: ParserOutput; state: ParserState; }) {
    return (
        <>
            {renderParsedNodes(node.before, output, state)}
            <TableBlock node={node} output={output} state={state} />
        </>
    );
}, { noop: true });

function createTableRule(order: number): MarkdownRule {
    return {
        order,
        match(source, state) {
            if (state.inline && !state.messageId) return null;

            const parsed = parseMarkdownTableMatch(source);
            return parsed ? createTableCapture(parsed, source) : null;
        },
        parse(capture, parse, state) {
            const parsed = capture.markdownTable;

            return {
                before: parsed.leadingMarkdown ? parse(parsed.leadingMarkdown, state) : [],
                raw: parsed.tableRaw,
                alignments: parsed.table.alignments,
                header: parseCellContent(parsed.table.header, parse, state),
                rows: parsed.table.rows.map(row => parseCellContent(row, parse, state)),
            };
        },
        react(node, output, state) {
            return <MarkdownTableRenderer node={node} output={output} state={state} />;
        },
    };
}

let shouldInstallTableRule = false;
let installedRules: Record<string, MarkdownRule> | null = null;

function installTableRule(parser: { defaultRules?: Record<string, MarkdownRule>; }) {
    if (!shouldInstallTableRule) return;
    if (!parser || !parser.defaultRules) return;
    if (parser.defaultRules[TABLE_RULE]) return;

    const rules = parser.defaultRules;
    const paragraphOrder = typeof (rules.paragraph as { order?: number } | undefined)?.order === "number"
        ? (rules.paragraph as { order: number }).order
        : 1;

    installedRules = rules;
    rules[TABLE_RULE] = createTableRule(paragraphOrder - 0.5);
}

function scheduleTableRuleInstall(parser: { defaultRules?: Record<string, MarkdownRule>; }) {
    window.setTimeout(() => installTableRule(parser), 0);
}

export default definePlugin({
    name: "MarkdownTables",
    description: "Renders GitHub-style markdown tables inside Discord messages.",
    tags: ["Chat", "Appearance"],
    authors: [{ name: "WispKits", id: 0n }],
    managedStyle,

    patches: [
        {
            find: "paragraph:{order:",
            replacement: {
                match: /paragraph:\{order:/,
                replace: "markdownTable:$self.getTableRule(),$&",
            },
        },
        {
            find: "Unknown markdown rule:",
            replacement: {
                match: /paragraph:\{type:/,
                replace: 'markdownTable:{type:"block"},$&',
            },
        },
    ],

    start() {
        shouldInstallTableRule = true;

        if (Parser?.defaultRules) {
            scheduleTableRuleInstall(Parser);
        }

        waitFor("parseTopic", scheduleTableRuleInstall);
    },

    stop() {
        shouldInstallTableRule = false;
        if (installedRules) delete installedRules[TABLE_RULE];
        installedRules = null;
    },

    getTableRule(paragraphOrder = 1) {
        return createTableRule(paragraphOrder - 0.5);
    },
});