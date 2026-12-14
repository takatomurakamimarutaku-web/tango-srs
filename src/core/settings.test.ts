import { describe, expect, it } from 'vitest';
import { DAILY_LIMIT_MAX, normalizeSettings, parseDailyLimit, parseNewPerDay } from './settings';
import { DEFAULT_SETTINGS } from './types';

describe('parseDailyLimit', () => {
  it('1〜200 の整数を受け付ける(前後の空白・全角数字も可)', () => {
    expect(parseDailyLimit('1')).toEqual({ ok: true, value: 1 });
    expect(parseDailyLimit(' 30 ')).toEqual({ ok: true, value: 30 });
    expect(parseDailyLimit('５０')).toEqual({ ok: true, value: 50 });
    expect(parseDailyLimit(String(DAILY_LIMIT_MAX))).toEqual({ ok: true, value: 200 });
  });
  it('範囲外・小数・空・文字は受け付けない', () => {
    for (const s of ['0', '201', '-5', '1.5', '', '  ', 'abc', '1e2', '10語']) expect(parseDailyLimit(s), s).toEqual({ ok: false });
  });
});

describe('normalizeSettings', () => {
  it('空や不正な値は既定値になる', () => {
    expect(normalizeSettings(undefined)).toEqual(DEFAULT_SETTINGS);
    expect(normalizeSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(normalizeSettings('x')).toEqual(DEFAULT_SETTINGS);
  });
  it('正しい項目は残し、不正な項目だけ既定値に置き換える', () => {
    const s = normalizeSettings({ onWrong: 'down', dailyLimit: 0, uiLang: 'fr', levels: [3, 2] });
    expect(s).toEqual({ ...DEFAULT_SETTINGS, onWrong: 'down', uiLang: 'fr' });
  });
  it('すべて正しければそのまま', () => {
    const v = { levels: [1, 3, 9], onWrong: 'down', dailyLimit: 200, newPerDay: 0, uiLang: 'fr', theme: 'dark', autoSpeak: true, reminderTime: '07:05', badge: true, furigana: 'always', answerMode: 'typed', typedMask: false, studyDirection: 'frJa', sessionLength: 'm10', textSize: 'xlarge' };
    expect(normalizeSettings(v)).toEqual(v);
  });
  it('画面の言語に英語(en)を選べる', () => {
    expect(normalizeSettings({ uiLang: 'en' }).uiLang).toBe('en');
    expect(normalizeSettings({ uiLang: 'EN' }).uiLang).toBe('ja');
  });
  it('不明な言語・不正な onWrong・小数の上限は既定値', () => {
    const s = normalizeSettings({ onWrong: 'keep', dailyLimit: 12.5, uiLang: 'es', theme: 'auto' });
    expect(s).toEqual(DEFAULT_SETTINGS);
  });
  it('ふりがなの設定: 無い(古い版)・不明な値は既定の answer、正しい値は残す', () => {
    expect(normalizeSettings({ onWrong: 'down' }).furigana).toBe('answer');
    expect(normalizeSettings({ furigana: 'yes' }).furigana).toBe('answer');
    expect(normalizeSettings({ furigana: 'off' }).furigana).toBe('off');
    expect(normalizeSettings({ furigana: 'always' }).furigana).toBe('always');
  });
  it('画面の色がない古い設定は「端末に合わせる」になる(Phase 4②より前の版)', () => {
    const s = normalizeSettings({ onWrong: 'down', dailyLimit: 20, uiLang: 'ja', levels: [2, 4, 7, 10, 15] });
    expect(s.theme).toBe('system');
    expect(s.dailyLimit).toBe(20);
  });
  it('リマインドの時刻・バッジが不正なら既定値、古い版の設定(項目なし)も既定値で補う', () => {
    expect(normalizeSettings({ reminderTime: '25:00', badge: 'yes' })).toEqual(DEFAULT_SETTINGS);
    expect(normalizeSettings({ reminderTime: '7:5' }).reminderTime).toBe('20:00');
    expect(normalizeSettings({ onWrong: 'down', dailyLimit: 30, uiLang: 'ja', levels: [2, 4, 7, 10, 15] })).toEqual({ ...DEFAULT_SETTINGS, onWrong: 'down' });
  });
  it('文字の大きさ: 無い古い設定・不明な値は normal、正しい値は残す', () => {
    expect(normalizeSettings({}).textSize).toBe('normal');
    expect(normalizeSettings({ textSize: 'huge' }).textSize).toBe('normal');
    expect(normalizeSettings({ textSize: 1.2 }).textSize).toBe('normal');
    expect(normalizeSettings({ textSize: 'large' }).textSize).toBe('large');
    expect(normalizeSettings({ textSize: 'xlarge' }).textSize).toBe('xlarge');
  });
  it('typedMask が無い古い設定は true(表示する)', () => {
    expect(normalizeSettings({}).typedMask).toBe(true);
    expect(normalizeSettings({ typedMask: 'no' }).typedMask).toBe(true);
    expect(normalizeSettings({ typedMask: false }).typedMask).toBe(false);
  });
  it('answerMode が無い古い設定は self、未知の値も self', () => {
    expect(normalizeSettings({ onWrong: 'down' }).answerMode).toBe('self');
    expect(normalizeSettings({ answerMode: 'voice' }).answerMode).toBe('self');
    expect(normalizeSettings({ answerMode: 'typed' }).answerMode).toBe('typed');
  });
  it('既定値の levels 配列を共有しない', () => {
    const s = normalizeSettings({});
    s.levels.push(99);
    expect(normalizeSettings({}).levels).toEqual([2, 4, 7, 10, 15]);
  });
  it('出題方向: jaFr / frJa / mixed は残し、無い・不明な値は jaFr', () => {
    expect(normalizeSettings({ studyDirection: 'frJa' }).studyDirection).toBe('frJa');
    expect(normalizeSettings({ studyDirection: 'mixed' }).studyDirection).toBe('mixed');
    expect(normalizeSettings({ dailyLimit: 20 }).studyDirection).toBe('jaFr');
    expect(normalizeSettings({ studyDirection: 'fr' }).studyDirection).toBe('jaFr');
  });
  it('autoSpeak は真偽値だけ受け付け、無い(古い版)ときは false', () => {
    expect(normalizeSettings({ autoSpeak: true }).autoSpeak).toBe(true);
    expect(normalizeSettings({ autoSpeak: 'yes' }).autoSpeak).toBe(false);
    expect(normalizeSettings({ onWrong: 'down' }).autoSpeak).toBe(false);
  });
});

describe('newPerDay(新しい単語の1日の上限)', () => {
  it('古い設定(項目なし)は既定の null(上限なし=今まで通り)', () => {
    expect(normalizeSettings({ dailyLimit: 20 }).newPerDay).toBeNull();
  });
  it('範囲外・小数・文字列は既定値、0〜200 と null はそのまま', () => {
    expect(normalizeSettings({ newPerDay: -1 }).newPerDay).toBeNull();
    expect(normalizeSettings({ newPerDay: 201 }).newPerDay).toBeNull();
    expect(normalizeSettings({ newPerDay: 2.5 }).newPerDay).toBeNull();
    expect(normalizeSettings({ newPerDay: '5' }).newPerDay).toBeNull();
    expect(normalizeSettings({ newPerDay: 0 }).newPerDay).toBe(0);
    expect(normalizeSettings({ newPerDay: 200 }).newPerDay).toBe(200);
    expect(normalizeSettings({ newPerDay: null }).newPerDay).toBeNull();
  });
  it('parseNewPerDay は 0〜200 の整数(全角も可)、空欄は null', () => {
    expect(parseNewPerDay('0')).toEqual({ ok: true, value: 0 });
    expect(parseNewPerDay(' １５ ')).toEqual({ ok: true, value: 15 });
    expect(parseNewPerDay('201')).toEqual({ ok: false });
    expect(parseNewPerDay('-1')).toEqual({ ok: false });
    expect(parseNewPerDay('')).toEqual({ ok: true, value: null });
    expect(parseNewPerDay('  ')).toEqual({ ok: true, value: null });
  });
});
