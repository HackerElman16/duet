/**
 * MarkdownRenderer: minimal but capable terminal markdown renderer using marked.
 * Supports headings, lists, code, bold/italic, links, blockquotes, tables.
 */

import React from 'react';
import { Box, Text } from 'ink';
import { marked } from 'marked';
import { getTheme } from '../theme/index.js';

export interface MarkdownRendererProps {
  text: string;
}

interface Block {
  kind: 'h1' | 'h2' | 'h3' | 'h4' | 'p' | 'ul' | 'ol' | 'code' | 'quote' | 'hr' | 'table';
  text?: string;
  items?: string[];
  lang?: string;
  rows?: string[][];
}

function parse(text: string): Block[] {
  const blocks: Block[] = [];
  const tokens = marked.lexer(text);
  for (const t of tokens) {
    if (t.type === 'heading') {
      const depth = t.depth as 1 | 2 | 3 | 4 | 5 | 6;
      const kind: Block['kind'] = `h${Math.min(4, depth)}` as Block['kind'];
      blocks.push({ kind, text: t.text });
    } else if (t.type === 'paragraph') {
      blocks.push({ kind: 'p', text: t.text });
    } else if (t.type === 'code') {
      blocks.push({ kind: 'code', text: t.text, lang: t.lang });
    } else if (t.type === 'blockquote') {
      blocks.push({ kind: 'quote', text: t.text });
    } else if (t.type === 'hr') {
      blocks.push({ kind: 'hr' });
    } else if (t.type === 'list') {
      const items = t.items.map((it: { text: string }) => it.text);
      blocks.push({ kind: t.ordered ? 'ol' : 'ul', items });
    } else if (t.type === 'table') {
      const rows: string[][] = [];
      for (const row of t.rows) {
        rows.push(row.map((c: { text: string }) => c.text));
      }
      blocks.push({ kind: 'table', rows });
    }
  }
  return blocks;
}

function renderInline(text: string, key: string): React.ReactNode {
  // Very small inline parser: **bold**, *italic*, `code`, [link](url)
  const nodes: React.ReactNode[] = [];
  let rest = text;
  let i = 0;
  const re = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(rest))) {
    if (m.index > last) nodes.push(<Text key={`${key}-${i++}`}>{rest.slice(last, m.index)}</Text>);
    const tok = m[0];
    if (tok.startsWith('**')) {
      nodes.push(
        <Text key={`${key}-${i++}`} bold>
          {tok.slice(2, -2)}
        </Text>,
      );
    } else if (tok.startsWith('*')) {
      nodes.push(
        <Text key={`${key}-${i++}`} italic>
          {tok.slice(1, -1)}
        </Text>,
      );
    } else if (tok.startsWith('`')) {
      nodes.push(
        <Text key={`${key}-${i++}`} color="cyan">
          {tok.slice(1, -1)}
        </Text>,
      );
    } else if (tok.startsWith('[')) {
      const linkMatch = tok.match(/\[([^\]]+)\]\(([^)]+)\)/);
      if (linkMatch) {
        nodes.push(
          <Text key={`${key}-${i++}`} color="blue" underline>
            {linkMatch[1]} ({linkMatch[2]})
          </Text>,
        );
      }
    }
    last = m.index + tok.length;
  }
  if (last < rest.length) nodes.push(<Text key={`${key}-${i++}`}>{rest.slice(last)}</Text>);
  return nodes;
}

export const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({ text }) => {
  const theme = getTheme('duet');
  const blocks = parse(text);
  return (
    <Box flexDirection="column">
      {blocks.map((b, idx) => {
        switch (b.kind) {
          case 'h1':
            return (
              <Text key={idx} bold color={theme.palette.brand}>
                {b.text}
              </Text>
            );
          case 'h2':
            return (
              <Text key={idx} bold color={theme.palette.brandAccent}>
                {b.text}
              </Text>
            );
          case 'h3':
            return (
              <Text key={idx} bold>
                {b.text}
              </Text>
            );
          case 'h4':
            return (
              <Text key={idx} bold dimColor>
                {b.text}
              </Text>
            );
          case 'p':
            return (
              <Text key={idx} wrap="wrap">
                {renderInline(b.text ?? '', `p${idx}`)}
              </Text>
            );
          case 'ul':
            return (
              <Box key={idx} flexDirection="column">
                {(b.items ?? []).map((it, j) => (
                  <Text key={j}>
                    {'  '}
                    {theme.palette.brand}• {renderInline(it, `ul${idx}-${j}`)}
                  </Text>
                ))}
              </Box>
            );
          case 'ol':
            return (
              <Box key={idx} flexDirection="column">
                {(b.items ?? []).map((it, j) => (
                  <Text key={j}>
                    {'  '}
                    {j + 1}. {renderInline(it, `ol${idx}-${j}`)}
                  </Text>
                ))}
              </Box>
            );
          case 'code':
            return (
              <Box
                key={idx}
                borderStyle="round"
                borderColor={theme.palette.borderMuted}
                paddingX={1}
                marginY={0}
                flexDirection="column"
              >
                {b.lang ? (
                  <Text dimColor>
                    {b.lang}
                  </Text>
                ) : null}
                <Text>{b.text}</Text>
              </Box>
            );
          case 'quote':
            return (
              <Text key={idx} color={theme.palette.textMuted} italic wrap="wrap">
                │ {b.text}
              </Text>
            );
          case 'hr':
            return (
              <Text key={idx} color={theme.palette.border}>
                {'─'.repeat(40)}
              </Text>
            );
          case 'table':
            return (
              <Box key={idx} flexDirection="column">
                {(b.rows ?? []).map((row, r) => (
                  <Text key={r}>
                    {row.map((c) => c.padEnd(20)).join(' │ ')}
                  </Text>
                ))}
              </Box>
            );
        }
      })}
    </Box>
  );
};
