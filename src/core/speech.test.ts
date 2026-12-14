import { describe, expect, it } from 'vitest';
import { pickVoice, speechText, type VoiceLike } from './speech';

const v = (lang: string, name: string, localService = true, def = false): VoiceLike => ({ lang, name, localService, default: def });

describe('speechText', () => {
  const w = { word: '  小柄な\n男性 ', meaning: ' homme  petit ' };
  it('日本語は見出し語、フランス語は意味を読む(空白はまとめる)', () => {
    expect(speechText(w, 'ja-JP')).toBe('小柄な 男性');
    expect(speechText(w, 'fr-FR')).toBe('homme petit');
  });
  it('空なら null', () => {
    expect(speechText({ word: ' ', meaning: '' }, 'ja-JP')).toBeNull();
    expect(speechText({ word: 'a', meaning: '  ' }, 'fr-FR')).toBeNull();
  });
});

describe('pickVoice', () => {
  it('完全一致を優先する', () => {
    const voices = [v('fr-CA', 'Amélie'), v('fr-FR', 'Thomas'), v('ja-JP', 'Kyoko')];
    expect(pickVoice(voices, 'fr-FR')?.name).toBe('Thomas');
    expect(pickVoice(voices, 'ja-JP')?.name).toBe('Kyoko');
  });
  it('完全一致が無ければ同じ言語の声', () => {
    expect(pickVoice([v('en-US', 'Samantha'), v('fr-CA', 'Amélie')], 'fr-FR')?.name).toBe('Amélie');
  });
  it('表記ゆれ(fr_FR、小文字)も一致とみなす', () => {
    expect(pickVoice([v('fr-CA', 'A'), v('fr_fr', 'B')], 'fr-FR')?.name).toBe('B');
  });
  it('同じ条件なら端末内の声 → 既定の声 → 先頭', () => {
    expect(pickVoice([v('fr-FR', 'net', false), v('fr-FR', 'local', true)], 'fr-FR')?.name).toBe('local');
    expect(pickVoice([v('fr-FR', 'a'), v('fr-FR', 'b', true, true)], 'fr-FR')?.name).toBe('b');
    expect(pickVoice([v('fr-FR', 'a'), v('fr-FR', 'b')], 'fr-FR')?.name).toBe('a');
  });
  it('合う声が無ければ null', () => {
    expect(pickVoice([v('en-US', 'Samantha')], 'ja-JP')).toBeNull();
    expect(pickVoice([], 'fr-FR')).toBeNull();
  });
});
