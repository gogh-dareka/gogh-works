# gogh days

[gogh](https://gogh.gg/jp) で訪れた部屋を、写真と一緒に残していく Obsidian プラグインです。
スクリーンショットを部屋ごとに振り分けると、訪問日・ホスト・アバター・ひとことと一緒に、写真日記として振り返れます。

> gogh days は個人が作った非公式のツールです。gogh の開発・運営元（ambr, Inc.）とは関係ありません。

[English](#english)

![ホーム](docs/images/home.png)

## できること

- **写真の記録**：届いた写真をまとめて部屋に振り分けます。撮影日はファイル名から読み取ります。同じ写真の二重記録を防ぎ、記録した直後なら「元に戻す」で取り消せます。
- **部屋ページ**：表紙、訪問カレンダー、月ごとのアルバム、ひとこと、ホスト、その部屋で会ったアバターとコーデを1ページにまとめます。
- **ホーム・マイページ**：お気に入り、統計カード、去年の今日、自分の部屋への来訪、模様替えの記録を表示します。
- **整理**：写真の移動・削除・表紙の変更・お気に入りを、選択してまとめて行えます。
- **保存**：アルバムや拡大表示から、写真をパソコンの「ダウンロード」フォルダに保存できます。1枚なら元のファイルのまま、複数枚なら1つの ZIP にまとめます。
- **メンテナンス**：データの健全性チェック（画像が見つからない写真・使われていない画像・プロパティが読めないノートなど）と、診断情報のコピーができます。
- **表示**：日本語と英語に対応しています（「使い方」も両方あります）。アクセント色を選べます。絵文字は Twemoji でも表示できます。

| 部屋ページ | 写真を記録 |
|---|---|
| ![部屋ページ](docs/images/room.png) | ![写真を記録](docs/images/review.png) |

画面の写真と部屋・ホストの名前は、説明用の架空のものです。

## 動作環境

- Obsidian 1.9 以降の**デスクトップ版**（Windows・macOS・Linux）
- モバイル版には対応していません

## インストール

### コミュニティプラグイン

公式のコミュニティプラグインに登録されたら、「設定 → コミュニティプラグイン → 閲覧」で **gogh days** を探して入れられます。更新もそこから届きます。

### BRAT

1. コミュニティプラグインから [BRAT](https://github.com/TfTHacker/obsidian42-brat) を入れて有効にします。
2. BRAT の設定で「Add Beta plugin」を選び、このリポジトリの URL を入力します。
3. 「設定 → コミュニティプラグイン」で **gogh days** を有効にします。更新は BRAT が行います。

### 手動

1. [Releases](../../releases) から `gogh-days-<版>.zip` をダウンロードして展開します（または `main.js`・`manifest.json`・`styles.css` の3つをダウンロードします）。
2. 保管庫の `.obsidian/plugins/gogh-days/` に置きます。
3. Obsidian を再起動し、「設定 → コミュニティプラグイン」で **gogh days** を有効にします。

手動で入れた場合は、新しい版も同じ手順でファイルを置き換えて更新します。

初めて開くと**初回ガイド**が表示されます。表示する言語と写真を入れるフォルダを決めれば、すぐに使い始められます。使い方は「設定 → gogh days → 使い方を読む」からいつでも開けます。

## データとバックアップ

| 種類 | 場所 | 消えたら |
|---|---|---|
| 部屋ノート・ホストノート | `部屋/`・`ホスト/` | **本体**。記録が失われます |
| 写真 | `写真/` | **本体** |
| 記録待ちの写真 | `記録待ち/`（設定で変更できます） | 記録する前の写真です |
| 設定・下書き | `.obsidian/plugins/gogh-days/` | 設定が初期値に戻り、記録前の下書きが失われます |
| サムネイル | Obsidian 内部の保存領域 | 自動で作り直します |

バックアップは「保管庫のフォルダごと」で十分です。最低限残すなら `部屋/`・`ホスト/`・`写真/` の3つです。
ノートの項目名・本文の書式・フォルダ構成は [SCHEMA.md](SCHEMA.md) にまとめています。

設定ファイル（`data.json`）が壊れて読めないときは、`data.broken-日時.json` として残し、初期設定で起動します。プロパティが壊れたノートは表示から外し、データの健全性チェックで知らせます。

## ネットワークとプライバシー

- **通信するとき**：ホストのプロフィールで「SNS画像を更新」を押したときだけ、Bluesky の公開API（`public.api.bsky.app`）と画像配信（`*.bsky.app`）からプロフィール画像を取得します。
- **そのほか**：通信はしません。利用状況の送信（テレメトリ）や広告もありません。アカウントや支払いも必要ありません。
- **保管庫の外のファイル**：
  - 読み込むのは、ユーザーが選んだとき（パソコンの写真を選ぶ・Notion から書き出したフォルダを選ぶ）だけです。
  - 書き込むのは、写真を保存したときの「ダウンロード」フォルダだけです。
  - 「フォルダを開く」「Finder で表示」は、保管庫の中のフォルダや写真、保存した写真を Finder（Windows はエクスプローラー）で見せるだけです。
- **設定・下書き・SNS画像**：保管庫の中のプラグインフォルダに保存します。

## 開発

ビルド・テスト・ファイル構成は [DEVELOPMENT.md](DEVELOPMENT.md) を参照してください。

```sh
npm install
npm run build
npm test
```

## 作者

dareka

- X: <https://x.com/gogh_dareka>
- Bluesky: <https://bsky.app/profile/gogh-dareka.bsky.social>

## ライセンス

- **gogh days**：[MIT License](LICENSE) © 2026 dareka
- **Twemoji の画像**：CC-BY 4.0（Copyright 2019 Twitter, Inc and other contributors）

詳しくは [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) を参照してください。

---

## English

gogh days is an Obsidian plugin for keeping a photo journal of the rooms you visit in [gogh](https://gogh.gg/).
Sort your screenshots into rooms and look back on each visit with its date, host, avatars and a short note.

> gogh days is an unofficial, personal project and is not affiliated with gogh or its developer, ambr, Inc.

![Home](docs/images/home-en.png)

### Features

- **Logging photos**: sort incoming photos into rooms in one go. Dates come from the file names, duplicates are detected, and you can undo right after logging.
- **Room pages**: cover, visit calendar, album by month, notes, host, and avatars with their outfits.
- **Home and My page**: favorites, stat cards, “this day last year”, guest visits and room makeovers.
- **Bulk editing**: move, delete, set covers and favorite photos in bulk.
- **Saving photos**: save photos from the album or the photo viewer to your Downloads folder. One photo is copied as is; several photos are bundled into one ZIP.
- **Maintenance**: data health check (missing images, unused images, notes with unreadable properties, and more) and copy diagnostics.
- **Display**: Japanese and English UI (the built-in guide comes in both), an accent color of your choice, optional Twemoji.

| Room page | Logging photos |
|---|---|
| ![Room page](docs/images/room-en.png) | ![Logging photos](docs/images/review-en.png) |

The photos and the room and host names in the screenshots are fictional samples.

### Requirements

- Obsidian 1.9 or later, desktop only (Windows, macOS, Linux)

### Install

- **Community plugins**: once listed, find **gogh days** in “Settings → Community plugins → Browse”. Updates arrive there too.
- **BRAT**: install [BRAT](https://github.com/TfTHacker/obsidian42-brat), choose “Add Beta plugin”, enter this repository's URL, then enable **gogh days**. BRAT handles updates.
- **Manual**: download `gogh-days-<version>.zip` from [Releases](../../releases) and unzip it (or download `main.js`, `manifest.json` and `styles.css`) into `.obsidian/plugins/gogh-days/` in your vault, restart Obsidian, then enable **gogh days**. To update, replace the files the same way.

A welcome guide opens the first time you use it. Open the guide anytime from “Settings → gogh days → Read guide”.

### Your data

- Notes and photos in `部屋/` (rooms), `ホスト/` (hosts) and `写真/` (photos) are your data. Everything else can be rebuilt. See [SCHEMA.md](SCHEMA.md).
- New photos wait in `記録待ち/` (“waiting to be logged”) until you log them. You can choose another folder in the settings.
- The folder names, property names and note headings are in Japanese in every language, so your notes keep working whichever language you choose.
- If the settings file (`data.json`) can't be read, it is kept as `data.broken-<date>.json` and the plugin starts with default settings. Notes with broken properties are hidden and listed in the data health check.

### Network and privacy

- **Network**: the only network requests go to Bluesky (its public API `public.api.bsky.app` and image CDN `*.bsky.app`), and only when you press “Update social image” on a host's profile.
- **Nothing else**: no telemetry, no ads, no account or payment needed.
- **Files outside the vault**:
  - Read only when you choose them (photos from your computer, or a folder exported from Notion).
  - Written only to your Downloads folder, when you save photos.
  - “Open folder” and “Show in Finder” only show folders and photos in your vault, or photos you saved, in Finder (File Explorer on Windows).

### Author and license

- **Author**: dareka · X <https://x.com/gogh_dareka> · Bluesky <https://bsky.app/profile/gogh-dareka.bsky.social>
- **License**: MIT © 2026 dareka
- **Third-party**: Twemoji graphics (CC-BY 4.0). See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
