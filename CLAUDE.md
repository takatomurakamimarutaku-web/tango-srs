# tango-srs

Notionの語彙DB(日本語→フランス語)を置き換える、スマホ用の間隔反復学習PWA。
仕様は docs/01_要件定義と仕様.md が正。迷ったら仕様書を読み、違う実装をするときは仕様書も更新する。

## 開発スタイル(重要)
- 開発者は **iPhoneだけ** で開発している。PC・ターミナル・Safariの開発者ツールは使えない。
- Claude Code はクラウドセッションで動き、npm install / test / build は Claude が自分で実行して結果を確認する。ユーザーにコマンドの実行を頼まない。
- 変更は作業ブランチにコミットしてプッシュし、プルリクエストを作る。main への直接プッシュはしない。
- ユーザーはスマホのGitHubでプルリクエストをマージする。その後 GitHub Actions が GitHub Pages に公開し、iPhoneのSafariで動作を確認する。
- 報告には、iPhoneで確認する手順を「どの画面で何をタップし、何が表示されれば正しいか」の粒度で書く。

## 技術構成
- Vite + TypeScript(フレームワークなし)、IndexedDB、Service Worker
- テスト: Vitest / 公開: GitHub Pages(GitHub Actions、main への push で公開)
- vite.config の base はリポジトリ名に合わせる(例: '/tango-srs/')
- 外部API・サーバー・Notion連携は使わない。依存の追加は理由を説明してから。

## ディレクトリ
- src/core/   学習ロジック(SRS)・日付処理。DOMに依存しない純粋関数のみ
- src/db/     IndexedDBの読み書き、スキーマの移行
- src/ui/     画面(home / study / list / edit / settings)、デバッグ表示
- src/i18n/   画面の文言(ja / fr)
- public/     manifest、アイコン、vocab_seed.json
- data/       Notionから変換した初期データ(原本)
- tools/      変換スクリプト(convert_notion_export.py)
- docs/       仕様書・手順書

## コマンド(Claudeが実行する)
- npm ci / npm test / npm run build
- プッシュ前に必ず npm test と npm run build を通す。失敗したまま報告しない。

## iPhoneで確認しやすくするための必須ルール
- 画面上でエラーを表示する: window.onerror と unhandledrejection を捕まえ、画面下部に赤い帯で表示する。直近のエラーは設定画面の「デバッグ情報」でコピーできるようにする。
- 設定画面にアプリのバージョン(package.json の version とビルド日時またはコミットの短いハッシュ)を表示し、どの版が動いているか分かるようにする。
- Service Worker は、新しい版を検知したら「更新があります」を表示し、タップで再読み込みできるようにする(古いキャッシュが残る問題の対策)。
- iPhone Safari での表示を前提にする(セーフエリア、100dvh、ズームしない16px以上の入力欄、タップ領域44px以上)。

## 実装ルール
- src/core を変更したら、テストを追加・更新する。
- LEVELS = [2,4,7,10,15]。正解で1段上げ、15の次は mastered。不正解時の動作は settings.onWrong に従う(既定 'reset')。
- 日付は端末のローカル日付で YYYY-MM-DD 形式にする。Date の直接比較は避け、src/core の日付関数を使う。
- スキーマを変えるときは schemaVersion を上げ、移行処理とそのテストを書く。ユーザーデータを消す処理には確認ダイアログを必須とする。
- UIの文言は src/i18n に集め、コードに直接書かない。

## 報告の形式(日本語)
1. 結論と作業結果(テスト・ビルドの結果を含む)
2. 変更したファイルの要点
3. プルリクエストのURLと、マージ後にiPhoneで確認する手順
4. 未確認事項と次の作業の提案。仕様書を更新したら、その箇所も書く
