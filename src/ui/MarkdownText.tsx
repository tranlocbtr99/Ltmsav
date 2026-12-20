import React from 'react';

interface MarkdownTextProps {
  text: string;
  className?: string;
}

/**
 * Lightweight, XSS-safe Markdown renderer using React elements only
 * (never uses dangerouslySetInnerHTML). Supports headings, bold, italic,
 * inline code, fenced code blocks, unordered lists, and ordered lists.
 */
/**
 * Gracefully strips raw LaTeX math notation (e.g. `$$\text{2.107.628 đ} - \text{1.750.000 đ} = \mathbf{357.628\ đ}$$`)
 * into clean, readable plain/Markdown text so formulas never show raw backslashes.
 */
export function cleanLatexMath(input: string): string {
  return (input || '')
    .replace(/\$\$([\s\S]*?)\$\$/g, (_m, inner: string) => formatMathInner(inner))
    .replace(/(^|[^\\$])\$([^\n$]{1,180}?)\$/g, (_m, pre: string, inner: string) => `${pre}${formatMathInner(inner)}`);
}

function formatMathInner(inner: string): string {
  return inner
    .replace(/\\mathbf\{([^}]*)\}/g, '**$1**')
    .replace(/\\textbf\{([^}]*)\}/g, '**$1**')
    .replace(/\\text\{([^}]*)\}/g, '$1')
    .replace(/\\mathrm\{([^}]*)\}/g, '$1')
    .replace(/\\times/g, '×')
    .replace(/\\div/g, '÷')
    .replace(/\\approx/g, '≈')
    .replace(/\\le/g, '≤')
    .replace(/\\ge/g, '≥')
    .replace(/\\ /g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export const MarkdownText: React.FC<MarkdownTextProps> = ({ text, className = '' }) => {
  const blocks = parseBlocks(cleanLatexMath(text || ''));

  return (
    <div className={`space-y-2 leading-relaxed ${className}`}>
      {blocks.map((block, i) => {
        if (block.type === 'code') {
          return (
            <pre
              key={i}
              className="overflow-x-auto rounded-xl bg-black/10 dark:bg-white/10 border border-[var(--glass-border-outer)] px-3 py-2 text-[12px] font-mono leading-snug"
            >
              <code>{block.content}</code>
            </pre>
          );
        }
        if (block.type === 'heading') {
          return (
            <div key={i} className="font-bold text-[14px] text-[var(--fg)] pt-0.5">
              {renderInline(block.content, `h-${i}`)}
            </div>
          );
        }
        if (block.type === 'ul') {
          return (
            <ul key={i} className="list-disc pl-4 space-y-1">
              {block.items.map((item, j) => (
                <li key={j}>{renderInline(item, `ul-${i}-${j}`)}</li>
              ))}
            </ul>
          );
        }
        if (block.type === 'ol') {
          return (
            <ol key={i} className="list-decimal pl-4 space-y-1">
              {block.items.map((item, j) => (
                <li key={j}>{renderInline(item, `ol-${i}-${j}`)}</li>
              ))}
            </ol>
          );
        }
        return (
          <p key={i} className="whitespace-pre-wrap">
            {renderInline(block.content, `p-${i}`)}
          </p>
        );
      })}
    </div>
  );
};

type Block =
  | { type: 'code'; content: string }
  | { type: 'heading'; content: string }
  | { type: 'ul'; items: string[] }
  | { type: 'ol'; items: string[] }
  | { type: 'p'; content: string };

function parseBlocks(input: string): Block[] {
  const lines = input.replace(/\r\n/g, '\n').split('\n');
  const blocks: Block[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Fenced code block
    if (/^```/.test(line.trim())) {
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !/^```/.test(lines[i].trim())) {
        codeLines.push(lines[i]);
        i++;
      }
      i++; // skip closing ```
      blocks.push({ type: 'code', content: codeLines.join('\n') });
      continue;
    }

    // Empty line
    if (!line.trim()) {
      i++;
      continue;
    }

    // Heading (#, ##, ###)
    const headingMatch = /^#{1,4}\s+(.+)$/.exec(line.trim());
    if (headingMatch) {
      blocks.push({ type: 'heading', content: headingMatch[1] });
      i++;
      continue;
    }

    // Unordered list
    if (/^\s*[-*•]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*•]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*•]\s+/, ''));
        i++;
      }
      blocks.push({ type: 'ul', items });
      continue;
    }

    // Ordered list
    if (/^\s*\d+[.)]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+[.)]\s+/, ''));
        i++;
      }
      blocks.push({ type: 'ol', items });
      continue;
    }

    // Paragraph (group consecutive plain lines)
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^```/.test(lines[i].trim()) &&
      !/^#{1,4}\s+/.test(lines[i].trim()) &&
      !/^\s*[-*•]\s+/.test(lines[i]) &&
      !/^\s*\d+[.)]\s+/.test(lines[i])
    ) {
      paraLines.push(lines[i]);
      i++;
    }
    blocks.push({ type: 'p', content: paraLines.join('\n') });
  }

  return blocks;
}

function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const pattern = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={`${keyPrefix}-c-${idx++}`}
          className="px-1.5 py-0.5 rounded-md bg-black/10 dark:bg-white/10 font-mono text-[12px]"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={`${keyPrefix}-b-${idx++}`} className="font-bold">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em key={`${keyPrefix}-i-${idx++}`} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}
