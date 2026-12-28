import React from 'react';

interface RichTextProps {
  text: string;
}

/** Lightweight safe formatter for **bold**, *italic*, and bullet lists. */
export const RichText: React.FC<RichTextProps> = ({ text }) => {
  const lines = text.split('\n');

  const renderInline = (line: string, keyPrefix: string) => {
    const tokens = line.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);
    return tokens.map((tok, i) => {
      if (tok.startsWith('**') && tok.endsWith('**')) {
        return (
          <strong key={`${keyPrefix}-${i}`} className="font-semibold text-[#1D1D1F]">
            {tok.slice(2, -2)}
          </strong>
        );
      }
      if (tok.startsWith('*') && tok.endsWith('*')) {
        return (
          <em key={`${keyPrefix}-${i}`} className="italic">
            {tok.slice(1, -1)}
          </em>
        );
      }
      return <React.Fragment key={`${keyPrefix}-${i}`}>{tok}</React.Fragment>;
    });
  };

  return (
    <div className="space-y-1.5 text-[14.5px] leading-relaxed">
      {lines.map((raw, idx) => {
        const trimmed = raw.trim();
        if (!trimmed) {
          return <div key={idx} className="h-1" />;
        }
        if (trimmed.startsWith('- ') || trimmed.startsWith('• ')) {
          return (
            <div key={idx} className="flex gap-2 pl-1">
              <span className="text-[#8E8E93] select-none">•</span>
              <span>{renderInline(trimmed.slice(2), `li-${idx}`)}</span>
            </div>
          );
        }
        return <p key={idx}>{renderInline(trimmed, `p-${idx}`)}</p>;
      })}
    </div>
  );
};
