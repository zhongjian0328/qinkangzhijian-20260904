import React from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';

/**
 * 轻量 Markdown 渲染器（无第三方依赖）。
 * 支持：标题分级（# ~ ####）、**加粗**、无序/有序列表、引用块、Markdown 表格（横向滚动）。
 * 用于知识库疾病正文 / 养鸡技巧问答正文的排版美化。
 */

type InlineSeg = { text: string; bold: boolean };

function parseInline(text: string): InlineSeg[] {
  const segs: InlineSeg[] = [];
  const re = /\*\*([^*]+)\*\*/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) segs.push({ text: text.slice(last, m.index), bold: false });
    segs.push({ text: m[1], bold: true });
    last = m.index + m[0].length;
  }
  if (last < text.length) segs.push({ text: text.slice(last), bold: false });
  if (!segs.length) segs.push({ text, bold: false });
  return segs;
}

function InlineText({ text, style }: { text: string; style?: object }) {
  return (
    <Text style={style}>
      {parseInline(text).map((s, i) =>
        s.bold ? (
          <Text key={i} style={styles.bold}>
            {s.text}
          </Text>
        ) : (
          <Text key={i}>{s.text}</Text>
        ),
      )}
    </Text>
  );
}

type Block =
  | { t: 'heading'; level: number; text: string }
  | { t: 'paragraph'; text: string }
  | { t: 'bullet'; items: string[] }
  | { t: 'ordered'; items: string[] }
  | { t: 'quote'; text: string }
  | { t: 'table'; headers: string[]; rows: string[][] };

function isTableRow(line: string): boolean {
  return line.trim().startsWith('|');
}

function parseTable(lines: string[]): Block | null {
  const grid = lines.map((l) =>
    l
      .trim()
      .replace(/^\|/, '')
      .replace(/\|$/, '')
      .split('|')
      .map((c) => c.trim()),
  );
  const headerRow = grid[0] ?? [];
  let bodyStart = 1;
  for (let r = 1; r < grid.length; r++) {
    if (grid[r].every((c) => /^:?-+:?$/.test(c))) {
      bodyStart = r + 1;
      break;
    }
  }
  const rows = grid.slice(bodyStart).filter((r) => r.some((c) => c !== ''));
  return { t: 'table', headers: headerRow, rows };
}

function isSpecial(line: string): boolean {
  const s = line.trim();
  return (
    !s ||
    s.startsWith('#') ||
    s.startsWith('|') ||
    s.startsWith('>') ||
    /^[-*]\s+/.test(s) ||
    /^\d+[.)]\s+/.test(s)
  );
}

function parseBlocks(md: string): Block[] {
  const lines = md.replace(/\r\n?/g, '\n').split('\n');
  const blocks: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const s = lines[i].trim();
    if (!s) {
      i++;
      continue;
    }
    if (s.startsWith('|')) {
      const tbl: string[] = [];
      while (i < lines.length && isTableRow(lines[i])) {
        tbl.push(lines[i]);
        i++;
      }
      const b = parseTable(tbl);
      if (b) blocks.push(b);
      continue;
    }
    const h = s.match(/^(#{1,6})\s+(.*)$/);
    if (h) {
      blocks.push({ t: 'heading', level: h[1].length, text: h[2].trim() });
      i++;
      continue;
    }
    if (s.startsWith('>')) {
      const q: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        q.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      blocks.push({ t: 'quote', text: q.join(' ') });
      continue;
    }
    if (/^[-*]\s+/.test(s)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*]\s+/, ''));
        i++;
      }
      blocks.push({ t: 'bullet', items });
      continue;
    }
    if (/^\d+[.)]\s+/.test(s)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+[.)]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+[.)]\s+/, ''));
        i++;
      }
      blocks.push({ t: 'ordered', items });
      continue;
    }
    const para: string[] = [];
    while (i < lines.length && lines[i].trim() && !isSpecial(lines[i])) {
      para.push(lines[i].trim());
      i++;
    }
    blocks.push({ t: 'paragraph', text: para.join(' ') });
  }
  return blocks;
}

function TableView({ headers, rows }: { headers: string[]; rows: string[][] }) {
  const n = headers.length || rows[0]?.length || 1;
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.tableScrollContent}
      style={styles.tableScroll}
    >
      <View style={styles.table}>
        <View style={[styles.tableRow, styles.tableHeaderRow]}>
          {headers.map((h, i) => (
            <View key={i} style={styles.tableCell}>
              <Text style={styles.tableHeaderText}>{h}</Text>
            </View>
          ))}
        </View>
        {rows.map((r, ri) => (
          <View key={ri} style={[styles.tableRow, ri % 2 === 1 ? styles.tableRowAlt : null]}>
            {Array.from({ length: n }).map((_, ci) => (
              <View key={ci} style={styles.tableCell}>
                <Text style={styles.tableCellText}>{r[ci] ?? ''}</Text>
              </View>
            ))}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

function BlockView({ block }: { block: Block }) {
  switch (block.t) {
    case 'heading':
      if (block.level === 1) return <InlineText text={block.text} style={styles.h1} />;
      if (block.level === 2) {
        return (
          <View style={styles.h2Wrap}>
            <View style={styles.h2Bar} />
            <InlineText text={block.text} style={styles.h2} />
          </View>
        );
      }
      if (block.level === 3) return <InlineText text={block.text} style={styles.h3} />;
      return <InlineText text={block.text} style={styles.h4} />;
    case 'paragraph':
      return <InlineText text={block.text} style={styles.paragraph} />;
    case 'bullet':
      return (
        <View style={styles.list}>
          {block.items.map((it, i) => (
            <View key={i} style={styles.li}>
              <Text style={styles.liBullet}>•</Text>
              <InlineText text={it} style={styles.liText} />
            </View>
          ))}
        </View>
      );
    case 'ordered':
      return (
        <View style={styles.list}>
          {block.items.map((it, i) => (
            <View key={i} style={styles.li}>
              <Text style={styles.liNumber}>{i + 1}.</Text>
              <InlineText text={it} style={styles.liText} />
            </View>
          ))}
        </View>
      );
    case 'quote':
      return (
        <View style={styles.quote}>
          <InlineText text={block.text} style={styles.quoteText} />
        </View>
      );
    case 'table':
      return <TableView headers={block.headers} rows={block.rows} />;
    default:
      return null;
  }
}

export default function Markdown({ children }: { children: string }) {
  const blocks = parseBlocks(children ?? '');
  return (
    <View>
      {blocks.map((b, i) => (
        <BlockView key={i} block={b} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  bold: { fontWeight: '700' },

  h1: { fontSize: 20, fontWeight: 'bold', color: '#111', lineHeight: 28, marginBottom: 12, marginTop: 4 },
  h2Wrap: { flexDirection: 'row', alignItems: 'center', marginTop: 20, marginBottom: 8 },
  h2Bar: { width: 4, height: 18, borderRadius: 2, backgroundColor: '#22C55E', marginRight: 8 },
  h2: { fontSize: 17, fontWeight: 'bold', color: '#16A34A', lineHeight: 24, flexShrink: 1 },
  h3: { fontSize: 15, fontWeight: 'bold', color: '#111', lineHeight: 22, marginTop: 14, marginBottom: 6 },
  h4: { fontSize: 14, fontWeight: 'bold', color: '#334155', lineHeight: 21, marginTop: 12, marginBottom: 4 },

  paragraph: { fontSize: 15, color: '#333', lineHeight: 26, marginBottom: 8 },

  list: { marginBottom: 8 },
  li: { flexDirection: 'row', marginBottom: 6, paddingRight: 4 },
  liBullet: { fontSize: 15, color: '#22C55E', lineHeight: 26, marginRight: 8, fontWeight: 'bold' },
  liNumber: { fontSize: 15, color: '#16A34A', lineHeight: 26, marginRight: 6, fontWeight: 'bold', minWidth: 22 },
  liText: { flex: 1, fontSize: 15, color: '#333', lineHeight: 26 },

  quote: {
    backgroundColor: '#ECFDF5',
    borderLeftWidth: 3,
    borderLeftColor: '#22C55E',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 8,
    marginTop: 4,
  },
  quoteText: { fontSize: 13, color: '#334155', lineHeight: 22 },

  tableScroll: { marginBottom: 12, marginTop: 4 },
  tableScrollContent: { paddingBottom: 2 },
  table: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: '#fff',
  },
  tableRow: { flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#EDF2F7' },
  tableHeaderRow: { backgroundColor: '#ECFDF5', borderBottomWidth: 1, borderBottomColor: '#D1FAE5' },
  tableRowAlt: { backgroundColor: '#FAFAFA' },
  tableCell: {
    width: 130,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderRightColor: '#EDF2F7',
  },
  tableHeaderText: { fontSize: 13, fontWeight: 'bold', color: '#16A34A', lineHeight: 19 },
  tableCellText: { fontSize: 13, color: '#333', lineHeight: 19 },
});
