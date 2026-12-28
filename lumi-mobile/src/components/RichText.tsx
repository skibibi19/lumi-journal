import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme';

interface RichTextProps {
  text: string;
  color?: string;
}

export const RichText: React.FC<RichTextProps> = ({ text, color }) => {
  const { theme } = useTheme();
  const textColor = color ?? theme.colors.ink;
  const bulletColor = theme.colors.inkTertiary;
  const lines = text.split('\n');

  const renderInline = (line: string, prefix: string) => {
    const tokens = line.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);
    return tokens.map((tok, i) => {
      if (tok.startsWith('**') && tok.endsWith('**')) {
        return (
          <Text key={`${prefix}-${i}`} style={{ fontWeight: '700', color: textColor }}>
            {tok.slice(2, -2)}
          </Text>
        );
      }
      if (tok.startsWith('*') && tok.endsWith('*')) {
        return (
          <Text key={`${prefix}-${i}`} style={{ fontStyle: 'italic', color: textColor }}>
            {tok.slice(1, -1)}
          </Text>
        );
      }
      return tok;
    });
  };

  return (
    <View style={styles.wrap}>
      {lines.map((raw, idx) => {
        const trimmed = raw.trim();
        if (!trimmed) {
          return <View key={idx} style={{ height: 4 }} />;
        }
        if (trimmed.startsWith('- ') || trimmed.startsWith('• ')) {
          return (
            <View key={idx} style={styles.bulletRow}>
              <Text style={[styles.bullet, { color: bulletColor }]}>•</Text>
              <Text style={[styles.text, { color: textColor, flex: 1 }]}>
                {renderInline(trimmed.slice(2), `li-${idx}`)}
              </Text>
            </View>
          );
        }
        return (
          <Text key={idx} style={[styles.text, { color: textColor }]}>
            {renderInline(trimmed, `p-${idx}`)}
          </Text>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: { gap: 4 },
  text: { fontSize: 15, lineHeight: 22 },
  bulletRow: { flexDirection: 'row', gap: 8, paddingLeft: 2 },
  bullet: { fontSize: 15, lineHeight: 22 },
});
