import { describe, expect, it } from 'vitest';
import type { Word } from './types';
import { applyForm, emptyForm, findDuplicates, formFromWord, isFormDirty, progressOf, validateForm, type WordForm } from './wordEdit';

const TODAY = '2026-12-14';
const NOW = '2026-12-14T09:00:00.000Z';
const ctx = { id: 'new-id', deckId: 'd1', nowIso: NOW, today: TODAY };

function w(p: Partial<Word> = {}): Word {
  return {
    id: 'w1',
    word: '若々しい肌',
    focus: '若々しい',
    reading: 'wakawakashii',
    meaning: 'peau jeune',
    chapterId: 'c1',
    level: 7,
    mastered: false,
    lastReviewed: '2026-07-20',
    nextDue: '2026-07-27',
    createdAt: '2026-04-01T00:00:00',
    updatedAt: '2026-07-20T00:00:00',
    notion: { Niveau: '7' },
    ...p,
  };
}
const form = (p: Partial<WordForm>): WordForm => ({ ...emptyForm(), word: '顔', meaning: 'visage', ...p });

describe('progressOf', () => {
  it('習得済み・未学習・レベル', () => {
    expect(progressOf(w({ mastered: true, level: null }))).toBe('mastered');
    expect(progressOf(w({ level: null }))).toBe('new');
    expect(progressOf(w())).toBe(7);
  });
});

describe('validateForm', () => {
  it('見出し語と意味は必須(空白だけも不可)', () => {
    expect(validateForm(form({ word: ' ', meaning: '' }))).toEqual(['wordRequired', 'meaningRequired']);
    expect(validateForm(form({}))).toEqual([]);
  });
  it('レベルと次回予定の形式を確認する', () => {
    // 1〜15 の整数ならどれでもよい(自動の段階 2・4・7・10・15 以外も手動で選べる)
    for (const lv of [1, 3, 5, 14, 15]) expect(validateForm(form({ progress: lv }))).toEqual([]);
    for (const lv of [0, 16, 2.5, NaN]) expect(validateForm(form({ progress: lv }))).toEqual(['levelInvalid']);
    expect(validateForm(form({ progress: 4, nextDue: '2026-02-30' }))).toEqual(['nextDueInvalid']);
    expect(validateForm(form({ progress: 4, nextDue: '' }))).toEqual([]);
    // 習得済み・未学習では次回予定を見ない
    expect(validateForm(form({ progress: 'mastered', nextDue: 'xx' }))).toEqual([]);
  });
});

describe('applyForm(新規)', () => {
  it('未学習の新規語を作る。空欄は null、前後の空白は除く', () => {
    const r = applyForm(null, form({ word: ' 顔 ', reading: ' ', focus: '', meaning: 'visage ', chapterId: 'c2' }), ctx);
    expect(r).toEqual({
      id: 'new-id',
      deckId: 'd1',
      word: '顔',
      focus: null,
      reading: null,
      meaning: 'visage',
      chapterId: 'c2',
      level: null,
      mastered: false,
      lastReviewed: null,
      nextDue: null,
      createdAt: NOW,
      updatedAt: NOW,
    });
  });
  it('メモと要修正は入力したときだけ持つ', () => {
    const r = applyForm(null, form({ memo: ' 例文 ', needsFix: true }), ctx);
    expect(r.memo).toBe('例文');
    expect(r.needsFix).toBe(true);
  });
  it('レベルを指定して作ると、次回予定は空なら今日+レベルの日数', () => {
    const r = applyForm(null, form({ progress: 4 }), ctx);
    expect(r).toMatchObject({ level: 4, mastered: false, nextDue: '2026-12-18', lastReviewed: null });
  });
});

describe('applyForm(編集)', () => {
  it('文字の項目だけ変えたとき、学習の状態と id・作成日・notion は変えない', () => {
    const base = w();
    const r = applyForm(base, { ...formFromWord(base), meaning: 'peau jeunette' }, ctx);
    expect(r).toEqual({ ...base, meaning: 'peau jeunette', updatedAt: NOW });
  });
  it('要修正を外すと needsFix を消す、メモを空にすると memo を消す', () => {
    const base = w({ needsFix: true, memo: 'x' });
    const r = applyForm(base, { ...formFromWord(base), needsFix: false, memo: '' }, ctx);
    expect('needsFix' in r).toBe(false);
    expect('memo' in r).toBe(false);
  });
  it('習得済みにすると level と nextDue を null にする', () => {
    const r = applyForm(w(), { ...formFromWord(w()), progress: 'mastered' }, ctx);
    expect(r).toMatchObject({ mastered: true, level: null, nextDue: null, lastReviewed: '2026-07-20' });
  });
  it('習得済みをレベルに戻すと、次回予定は今日+レベルの日数(入力があればその日)', () => {
    const m = w({ mastered: true, level: null, nextDue: null });
    expect(applyForm(m, { ...formFromWord(m), progress: 2 }, ctx)).toMatchObject({ mastered: false, level: 2, nextDue: '2026-12-16' });
    expect(applyForm(m, { ...formFromWord(m), progress: 2, nextDue: '2026-12-20' }, ctx)).toMatchObject({ level: 2, nextDue: '2026-12-20' });
  });
  it('レベルを変えて次回予定を空にすると今日+レベルの日数、同じレベルで空にすると元の値', () => {
    const base = w();
    expect(applyForm(base, { ...formFromWord(base), progress: 10, nextDue: '' }, ctx).nextDue).toBe('2026-12-24');
    expect(applyForm(base, { ...formFromWord(base), progress: 1, nextDue: '' }, ctx)).toMatchObject({ level: 1, nextDue: '2026-12-15', lastReviewed: '2026-07-20' });
    expect(applyForm(base, { ...formFromWord(base), nextDue: '' }, ctx).nextDue).toBe('2026-07-27');
  });
  it('次回予定だけ変えられる', () => {
    const base = w();
    expect(applyForm(base, { ...formFromWord(base), nextDue: '2026-12-31' }, ctx)).toMatchObject({ level: 7, nextDue: '2026-12-31' });
  });
  it('未学習に戻すと level・学習日・次回予定を消す', () => {
    const r = applyForm(w(), { ...formFromWord(w()), progress: 'new' }, ctx);
    expect(r).toMatchObject({ mastered: false, level: null, lastReviewed: null, nextDue: null });
  });
  it('元の単語を変更しない', () => {
    const base = w({ needsFix: true });
    applyForm(base, { ...formFromWord(base), needsFix: false, word: 'x' }, ctx);
    expect(base.needsFix).toBe(true);
    expect(base.word).toBe('若々しい肌');
  });
});

describe('findDuplicates / isFormDirty', () => {
  it('表記ゆれを無視して同じ見出し語を探し、自分自身は除く', () => {
    const words = [w({ id: 'a', word: 'ガッカリ' }), w({ id: 'b', word: '顔' })];
    expect(findDuplicates(words, ' がっかり', null).map((x) => x.id)).toEqual(['a']);
    expect(findDuplicates(words, 'ガッカリ', 'a')).toEqual([]);
    expect(findDuplicates(words, '  ', null)).toEqual([]);
  });
  it('フォームの変更を検出する', () => {
    const f = formFromWord(w());
    expect(isFormDirty(f, { ...f })).toBe(false);
    expect(isFormDirty(f, { ...f, needsFix: true })).toBe(true);
  });
});
