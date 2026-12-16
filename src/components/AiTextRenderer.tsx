import React from 'react';

interface AiTextRendererProps {
  text: string;
  className?: string;
}

function renderInlineFormatting(line: string, keyPrefix: string): React.ReactNode[] {
  // Split on **bold** or `code` spans safely without raw HTML injection
  const tokens = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return tokens.map((token, idx) => {
    if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
      return (
        <strong key={`${keyPrefix}-b-${idx}`} className="font-semibold text-inherit">
          {token.slice(2, -2)}
        </strong>
      );
    }
    if (token.startsWith('`') && token.endsWith('`') && token.length > 2) {
      return (
        <code
          key={`${keyPrefix}-c-${idx}`}
          className="px-1 py-0.5 bg-black/5 font-mono text-[0.92em]"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={`${keyPrefix}-t-${idx}`}>{token}</React.Fragment>;
  });
}

export const AiTextRenderer: React.FC<AiTextRendererProps> = ({ text, className = '' }) => {
  const lines = (text || '').split('\n');

  return (
    <div className={`space-y-1.5 leading-relaxed ${className}`}>
      {lines.map((rawLine, lineIdx) => {
        const trimmed = rawLine.trim();
        if (!trimmed) {
          return <div key={`sp-${lineIdx}`} className="h-1.5" />;
        }

        const headingMatch = trimmed.match(/^#{1,4}\s+(.+)$/);
        if (headingMatch) {
          return (
            <div key={`h-${lineIdx}`} className="font-bold text-inherit pt-1">
              {renderInlineFormatting(headingMatch[1], `h-${lineIdx}`)}
            </div>
          );
        }

        const bulletMatch = rawLine.match(/^(\s*)[*-]\s+(.+)$/);
        if (bulletMatch) {
          const isNested = bulletMatch[1].length >= 2;
          return (
            <div
              key={`ul-${lineIdx}`}
              className={`flex items-start gap-2 ${isNested ? 'pl-4' : 'pl-0.5'}`}
            >
              <span className="select-none shrink-0 leading-relaxed" aria-hidden="true">
                {isNested ? '◦' : '•'}
              </span>
              <span className="flex-1 min-w-0">
                {renderInlineFormatting(bulletMatch[2], `ul-${lineIdx}`)}
              </span>
            </div>
          );
        }

        const numberedMatch = trimmed.match(/^(\d+\.)\s+(.+)$/);
        if (numberedMatch) {
          return (
            <div key={`ol-${lineIdx}`} className="flex items-start gap-2 pl-0.5">
              <span className="font-semibold shrink-0 tabular-nums">{numberedMatch[1]}</span>
              <span className="flex-1 min-w-0">
                {renderInlineFormatting(numberedMatch[2], `ol-${lineIdx}`)}
              </span>
            </div>
          );
        }

        return (
          <div key={`p-${lineIdx}`}>
            {renderInlineFormatting(trimmed, `p-${lineIdx}`)}
          </div>
        );
      })}
    </div>
  );
};
