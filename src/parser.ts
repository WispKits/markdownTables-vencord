/*
 * MarkdownTables — a Vencord/Vesktop plugin
 * Renders GitHub-style markdown tables inside Discord messages.
 *
 * Inspired by yafyx/markdownTables (Equicord).
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

export type TableAlignment = "left" | "center" | "right" | null;

export interface MarkdownTable {
    header: string[];
    alignments: TableAlignment[];
    rows: string[][];
    startLine: number;
    endLine: number;
}

export interface MarkdownTableMatch {
    raw: string;
    leadingMarkdown: string;
    tableRaw: string;
    table: MarkdownTable;
}

interface SeparatorResult {
    alignments: TableAlignment[];
}

interface ParsedTable {
    table: MarkdownTable;
    nextLineIndex: number;
}

interface SourceLine {
    raw: string;
    text: string;
}

const separatorCellRe = /^:?-{3,}:?$/;

function isEscapedAt(text: string, index: number): boolean {
    let slashCount = 0;
    for (let i = index - 1; i >= 0 && text[i] === "\\"; i--) {
        slashCount++;
    }
    return slashCount % 2 === 1;
}

function hasUnescapedDelimiter(line: string): boolean {
    for (let i = 0; i < line.length; i++) {
        if (line[i] === "|" && !isEscapedAt(line, i)) return true;
    }
    return false;
}

function hasEscapedDelimiters(line: string): boolean {
    let count = 0;
    for (let i = 0; i < line.length; i++) {
        if (line[i] !== "|" || !isEscapedAt(line, i)) continue;
        if (++count >= 2) return true;
    }
    return false;
}

function hasTableDelimiter(line: string): boolean {
    return hasUnescapedDelimiter(line) || hasEscapedDelimiters(line);
}

function isIndentedCodeLine(line: string): boolean {
    return /^(?: {4,}|\t)/.test(line);
}

function isFenceLine(line: string): boolean {
    return /^(?: {0,3})(`{3,}|~{3,})/.test(line);
}

function canBeTableLine(line: string): boolean {
    return line.trim() !== ""
        && !isIndentedCodeLine(line)
        && !isFenceLine(line)
        && hasTableDelimiter(line);
}

function stripOuterPipes(line: string): string {
    const trimmed = line.trim();
    let start = 0;
    let end = trimmed.length;

    if (trimmed[start] === "|") start++;
    if (trimmed[end - 1] === "|" && !isEscapedAt(trimmed, end - 1)) end--;

    return trimmed.slice(start, end);
}

function hasOuterTablePipes(line: string): boolean {
    const trimmed = line.trim();

    return (trimmed.startsWith("|") || trimmed.startsWith("\\|"))
        && (trimmed.endsWith("|") || trimmed.endsWith("\\|"));
}

export function splitTableRow(line: string): string[] {
    const cells: string[] = [];
    const row = stripOuterPipes(hasUnescapedDelimiter(line) ? line : line.replace(/\\\|/g, "|"));
    let current = "";

    for (let i = 0; i < row.length; i++) {
        const char = row[i];

        if (char === "\\" && row[i + 1] === "|" && !isEscapedAt(row, i)) {
            current += "|";
            i++;
            continue;
        }

        if (char === "|" && !isEscapedAt(row, i)) {
            cells.push(current.trim());
            current = "";
            continue;
        }

        current += char;
    }

    cells.push(current.trim());
    return cells;
}

function parseAlignment(cell: string): TableAlignment | undefined {
    const value = cell.trim();

    if (!separatorCellRe.test(value)) return undefined;
    if (value.startsWith(":") && value.endsWith(":")) return "center";
    if (value.startsWith(":")) return "left";
    if (value.endsWith(":")) return "right";

    return null;
}

function parseSeparator(line: string): SeparatorResult | null {
    if (!canBeTableLine(line)) return null;

    const cells = splitTableRow(line);
    if (cells.length < 2) return null;

    const alignments = cells.map(parseAlignment);
    if (alignments.some(alignment => alignment === undefined)) return null;

    return { alignments: alignments as TableAlignment[] };
}

function normaliseCells(cells: string[], width: number): string[] {
    return Array.from({ length: width }, (_, index) => cells[index] ?? "");
}

function isBlankLine(line: string): boolean {
    return line.trim() === "";
}

function stripLineEnding(line: string): string {
    if (line.endsWith("\r\n")) return line.slice(0, -2);
    if (line.endsWith("\n") || line.endsWith("\r")) return line.slice(0, -1);

    return line;
}

function sourceLines(markdown: string): SourceLine[] {
    const lines: SourceLine[] = [];
    let start = 0;

    for (let i = 0; i < markdown.length; i++) {
        if (markdown[i] !== "\n") continue;

        const raw = markdown.slice(start, i + 1);
        lines.push({ raw, text: stripLineEnding(raw) });
        start = i + 1;
    }

    if (start < markdown.length) {
        const raw = markdown.slice(start);
        lines.push({ raw, text: stripLineEnding(raw) });
    }

    return lines;
}

function getFenceMask(lines: string[]): boolean[] {
    const mask = new Array<boolean>(lines.length).fill(false);
    let fenceChar: "`" | "~" | null = null;
    let fenceLength = 0;

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];

        if (!fenceChar) {
            const opening = /^(?: {0,3})(`{3,}|~{3,})/.exec(line);

            if (opening) {
                fenceChar = opening[1][0] as "`" | "~";
                fenceLength = opening[1].length;
                mask[i] = true;
            }

            continue;
        }

        mask[i] = true;

        const trimmed = line.trimStart();
        let closingLength = 0;

        while (trimmed[closingLength] === fenceChar) {
            closingLength++;
        }

        if (closingLength >= fenceLength && trimmed.slice(closingLength).trim() === "") {
            fenceChar = null;
            fenceLength = 0;
        }
    }

    return mask;
}

function parseTableAtLine(lines: string[], lineIndex: number, fenced: boolean[]): ParsedTable | null {
    if (lineIndex >= lines.length - 1) return null;
    if (fenced[lineIndex] || fenced[lineIndex + 1]) return null;
    if (!canBeTableLine(lines[lineIndex]) || !canBeTableLine(lines[lineIndex + 1])) return null;

    const headerCells = splitTableRow(lines[lineIndex]);
    if (headerCells.length < 2) return null;

    const separator = parseSeparator(lines[lineIndex + 1]);
    if (!separator) return null;

    const width = separator.alignments.length;
    const rows: string[][] = [];
    let cursor = lineIndex + 2;

    while (cursor < lines.length && !fenced[cursor]) {
        const line = lines[cursor];

        if (canBeTableLine(line)) {
            rows.push(normaliseCells(splitTableRow(line), width));
            cursor++;
            continue;
        }

        if (rows.length > 0 && isBlankLine(line)) {
            // A blank line inside a table is tolerated only for continuation rows.
            // If the next content line starts a new table (its following line is a
            // separator), stop here so the two tables don't get merged.
            let lookahead = cursor + 1;
            while (lookahead < lines.length && isBlankLine(lines[lookahead])) lookahead++;

            const startsNewTable = lookahead < lines.length - 1 && parseSeparator(lines[lookahead + 1]) !== null;

            if (
                lookahead < lines.length
                && canBeTableLine(lines[lookahead])
                && !fenced[lookahead]
                && !startsNewTable
            ) {
                cursor = lookahead;
                continue;
            }
        }

        break;
    }

    if (rows.length === 0) return null;

    return {
        table: {
            header: normaliseCells(headerCells, width),
            alignments: separator.alignments,
            rows,
            startLine: lineIndex,
            endLine: cursor - 1,
        },
        nextLineIndex: cursor,
    };
}

function rawTableBlock(lines: SourceLine[], nextLineIndex: number): string {
    return lines
        .slice(0, nextLineIndex)
        .map((line, index) => index === nextLineIndex - 1 ? stripLineEnding(line.raw) : line.raw)
        .join("");
}

export function parseMarkdownTableMatch(markdown: string): MarkdownTableMatch | null {
    const lines = sourceLines(markdown);
    const textLines = lines.map(line => line.text);
    const fenced = getFenceMask(textLines);

    for (let lineIndex = 0; lineIndex < textLines.length - 1; lineIndex++) {
        const parsed = parseTableAtLine(textLines, lineIndex, fenced);
        if (!parsed) continue;

        const leadingMarkdown = lines.slice(0, lineIndex).map(line => line.raw).join("");
        const tableRaw = rawTableBlock(lines.slice(lineIndex), parsed.nextLineIndex - lineIndex);

        return {
            raw: `${leadingMarkdown}${tableRaw}`,
            leadingMarkdown,
            tableRaw,
            table: parsed.table,
        };
    }

    return null;
}

export function parseMarkdownTables(markdown: string): MarkdownTable[] {
    const lines = markdown.replace(/\r\n?/g, "\n").split("\n");
    const fenced = getFenceMask(lines);
    const tables: MarkdownTable[] = [];

    for (let lineIndex = 0; lineIndex < lines.length - 1; lineIndex++) {
        const parsed = parseTableAtLine(lines, lineIndex, fenced);
        if (!parsed) continue;

        tables.push(parsed.table);
        lineIndex = parsed.nextLineIndex - 1;
    }

    return tables;
}