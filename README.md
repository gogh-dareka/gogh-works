# dareka / gogh works

GitHub Pages（無料）＋ Pages CMS（無料）で運用できるポートフォリオサイト一式です。

## ファイル構成

- `index.html` — サイトの本体
- `css/style.css` — デザイン・アニメーション
- `js/app.js` — データ読み込み・モーダル・JP/EN切替
- `data/rooms.json` — ルーム一覧データ（Pages CMSで編集）
- `data/projects.json` — ツール・企画データ（Pages CMSで編集）
- `data/site.json` — プロフィール・SNSリンク（Pages CMSで編集）
- `assets/images/` — アップロードした画像の保存先
- `.pages.yml` — Pages CMS 用の管理画面設定

## 公開と管理画面（Pages CMS）のつなぎ方

### 1. GitHub にリポジトリを作ってアップロード
1. GitHub で新しい公開リポジトリ（例：`gogh-works`）を作成します。
2. このフォルダの中身をすべてアップロード（または `git push`）します。
   - **重要**：`.pages.yml`（先頭にドットがある隠しファイル）も必ず一緒にアップしてください。Mac の Finder で見えない場合は `⌘ + Shift + .`（ドット）で表示できます。

### 2. GitHub Pages をオンにする
1. リポジトリの **Settings → Pages** を開きます。
2. **Source** を `Deploy from a branch`、**Branch** を `main` / `/ (root)` にして **Save** を押します。
3. 1〜2分ほど待つと公開URL（`https://ユーザー名.github.io/リポジトリ名/`）が表示されます。

### 3. Pages CMS をつなぐ（以降はボタン操作だけで更新可能）
1. [https://app.pagescms.org/](https://app.pagescms.org/) にアクセスし、GitHub アカウントでログインします。
2. 先ほど作ったリポジトリを選びます。
3. 左メニューに **「ルーム一覧 (Rooms)」「ツール・企画 (Tools & Projects)」「サイト全体・プロフィール (Site Info)」** が自動で表示されるので、あとは画面から文字入力や画像アップロードをして **Save** を押すだけでサイトに反映されます。
