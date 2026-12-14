import { describe, expect, it, vi } from 'vitest';
import { canShareFile, shareOrDownload, type ShareNavigator } from './share';

const file = () => new File(['a,b\r\n'], 'oboe-deck-20261214.csv', { type: 'text/csv' });
const named = (name: string) => Object.assign(new Error(name), { name });

describe('canShareFile', () => {
  it('share と canShare があり、ファイルを受け付けるときだけ true', () => {
    expect(canShareFile(undefined, file())).toBe(false);
    expect(canShareFile({}, file())).toBe(false);
    expect(canShareFile({ share: async () => {} }, file())).toBe(false); // canShare が無い古いブラウザ
    expect(canShareFile({ share: async () => {}, canShare: () => false }, file())).toBe(false);
    expect(canShareFile({ share: async () => {}, canShare: () => true }, file())).toBe(true);
    expect(
      canShareFile({ share: async () => {}, canShare: () => { throw new TypeError('x'); } }, file()),
    ).toBe(false);
  });
});

describe('shareOrDownload', () => {
  it('共有に対応していれば共有メニューで送り、ダウンロードしない', async () => {
    const share = vi.fn(async () => {});
    const download = vi.fn();
    const f = file();
    const nav: ShareNavigator = { share, canShare: () => true };
    expect(await shareOrDownload(f, nav, download, '単語帳')).toBe('shared');
    expect(share).toHaveBeenCalledWith({ files: [f], title: '単語帳' });
    expect(download).not.toHaveBeenCalled();
  });

  it('対応していなければダウンロードで保存する', async () => {
    const download = vi.fn();
    expect(await shareOrDownload(file(), undefined, download)).toBe('downloaded');
    expect(await shareOrDownload(file(), { share: async () => {}, canShare: () => false }, download)).toBe('downloaded');
    expect(download).toHaveBeenCalledTimes(2);
  });

  it('共有メニューを閉じた(AbortError)ときは何もしない', async () => {
    const download = vi.fn();
    const nav: ShareNavigator = { share: async () => Promise.reject(named('AbortError')), canShare: () => true };
    expect(await shareOrDownload(file(), nav, download)).toBe('cancelled');
    expect(download).not.toHaveBeenCalled();
  });

  it('ほかの失敗(NotAllowedError など)はダウンロードに切り替える', async () => {
    const download = vi.fn();
    const nav: ShareNavigator = { share: async () => Promise.reject(named('NotAllowedError')), canShare: () => true };
    expect(await shareOrDownload(file(), nav, download)).toBe('downloaded');
    expect(download).toHaveBeenCalledTimes(1);
  });
});
