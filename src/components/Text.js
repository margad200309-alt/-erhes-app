// Апп-ын бүх бичвэр: Эрхэсийн фонт (Geologica, гарчигт Oswald). fontWeight-ийг тохирох файл руу хөрвүүлнэ.
import { StyleSheet, Text as RNText, TextInput as RNTextInput } from 'react-native';
import { F } from '../lib/theme';

const pick = (style) => {
  const { fontWeight, ...s } = StyleSheet.flatten(style) || {};
  if (!s.fontFamily) {
    const w = fontWeight === 'bold' ? 700 : Number(fontWeight) || 400;
    s.fontFamily = w >= 700 ? F.bold : w >= 500 ? F.semi : F.text;
  }
  return s;
};

export function Text({ style, ...p }) {
  return <RNText {...p} style={pick(style)} />;
}

export function TextInput({ style, ...p }) {
  return <RNTextInput {...p} style={pick(style)} />;
}
