import {PluginSettingTab, Setting} from 'obsidian';
import {dateEditor} from './album.js';
import {paletteSettings} from './colors.js';
import {TYPE, inboxDir} from './constants.js';
import {datePlan} from './data.js';
import {resolveLang, setLang, tr} from './i18n.js';
import {NotionImport} from './notion.js';
import {sizeEditor} from './review.js';
import {undoBatch} from './transactions.js';
import {folderPicker, setInbox} from './inbox.js';
import {copyDiagnostics, healthDialog} from './maintenance.js';
import {el, notify, quietName} from './ui.js';
import {welcome} from './welcome.js';
import {GUIDE_TYPE} from './guide.js';

export class Prefs extends PluginSettingTab {
  constructor(p) {
    super(p.app, p);
    this.p = p;
  }
  hide() {
    this.stopColorObserver?.();
  }
  display() {
    this.hide();
    const root = this.containerEl;
    root.empty();
    root.classList.add('mg-preferences');
    const p = this.p,
      gen = (this.gen = (this.gen || 0) + 1);
    // 見出しは Obsidian の決まりに合わせ、先頭（一般の設定）には付けず、ほかは setHeading() で作る（v8.0.0）
    const heading = text => new Setting(root).setName(text).setHeading();
    new Setting(root)
      .setName(tr('言語'))
      .setDesc(
        tr(
          '画面の文字だけを切り替えます。ノートやフォルダの名前は変わりません。 コマンド名は次回の起動から切り替わります。'
        )
      )
      .addDropdown(d =>
        d
          .addOptions({
            auto: tr('Obsidianに合わせる（{0}）', resolveLang('auto') === 'ja' ? '日本語' : 'English'),
            ja: '日本語',
            en: 'English'
          })
          .setValue(p.cfg.language || 'auto')
          .onChange(async v => {
            p.cfg.language = v;
            setLang(resolveLang(v));
            await p.persist();
            this.display();
            for (const leaf of this.app.workspace.getLeavesOfType(TYPE)) {
              if (leaf.view) leaf.view.navigation = null;
              await leaf.view?.render?.();
            }
            // 開いている「使い方」も、選んだ言語の版で描き直す（v8.0.0）
            for (const leaf of this.app.workspace.getLeavesOfType(GUIDE_TYPE)) await leaf.view?.onOpen?.();
          })
      );
    new Setting(root)
      .setName(tr('記録待ちフォルダ'))
      .setDesc(tr('gogh の写真や会話ログをこのフォルダに入れると「記録待ち」になります。'))
      .addButton(b => {
        b.setButtonText(inboxDir() + ' ⌄').onClick(async () => {
          const path = await folderPicker(p);
          if (!path) return;
          try {
            await setInbox(p, path);
          } catch (e) {
            notify(e.message, {error: true});
          }
          b.setButtonText(inboxDir() + ' ⌄');
        });
        b.buttonEl.classList.add('gd-folder-button');
        quietName(b.buttonEl, tr('記録待ちフォルダを選ぶ'));
      });
    {
      const size = new Setting(root)
        .setName(tr('写真サイズの注意'))
        .setDesc(
          tr(
            'この大きさを超える写真に、記録画面で ⚠ を表示します。保管庫が大きくなりすぎるのを防ぐ目安です。0 でオフ。'
          )
        );
      sizeEditor(
        size.controlEl || size.settingEl.querySelector('.setting-item-control') || size.settingEl,
        p
      );
    }
    new Setting(root)
      .setName(tr('取り込み時に確認画面を開く'))
      .setDesc(tr('記録待ちフォルダに写真や会話ログが入ると、記録画面を自動で開きます。'))
      .addToggle(t =>
        t.setValue(p.cfg.popup).onChange(async v => {
          p.cfg.popup = v;
          await p.persist();
        })
      );
    new Setting(root)
      .setName(tr('使い方'))
      .addButton(b =>
        b.setButtonText(tr('使い方を読む')).onClick(() => {
          this.app.setting.close();
          p.openGuide();
        })
      )
      .addButton(b =>
        // 設定画面は閉じずにその上で開き、閉じたら設定画面へ戻る（選んだ言語やフォルダを描き直す）。v7.4.2
        b.setButtonText(tr('初回ガイドを開く')).onClick(() => welcome(p, {onClose: () => this.display()}))
      );
    heading(tr('外観'));
    this.stopColorObserver = paletteSettings(p, root);
    heading(tr('移行'));
    new Setting(root)
      .setName(tr('Notionから取り込む'))
      .setDesc(tr('Notionの写真日記から書き出したデータを、部屋ノートと写真として取り込みます。'))
      .addButton(b => b.setButtonText(tr('取り込む')).onClick(() => new NotionImport(p).open()));
    const extra = el(root, 'div');
    (async () => {
      const rooms = await p.rooms();
      if (gen !== this.gen) return;
      const plans = rooms
        .filter(r => [...r.days.keys()].some(d => /^[〜～~]/.test(d)))
        .map(r => ({r, ...datePlan(r)}))
        .filter(x => x.changes.length || x.pending.length);
      const count = plans.reduce((n, x) => n + x.changes.length + x.pending.length, 0);
      const view = async () => {
        this.app.setting.close();
        await p.home();
        return this.app.workspace.getLeavesOfType(TYPE)[0].view;
      };
      if (count)
        new Setting(extra)
          .setName(tr('日付が未確定の写真（{0}枚）', count))
          .setDesc(tr('取り込んだ記録のうち、期間の見出しにある写真の日付を、ファイル名から整理します。'))
          .addButton(b => b.setButtonText(tr('確認')).onClick(async () => dateEditor(await view(), plans)));
      if (p.cfg.batch)
        new Setting(extra)
          .setName(tr('直前の整理を元に戻す'))
          .setDesc(tr('写真の移動・削除・日付の整理を、直前の1回分だけ戻します。'))
          .addButton(b =>
            b.setButtonText(tr('元に戻す')).onClick(async () => {
              await undoBatch(p);
              this.display();
            })
          );
    })().catch(() => {});
    heading(tr('メンテナンス'));
    new Setting(root)
      .setName(tr('データの健全性チェック'))
      .setDesc(tr('画像が見つからない写真、使われていない画像、重複した写真を確認します。'))
      .addButton(b => b.setButtonText(tr('確認する')).onClick(() => healthDialog(p)));
    new Setting(root)
      .setName(tr('診断情報'))
      .setDesc(tr('不具合を報告するときに貼り付ける情報です。部屋名やファイルの場所などは含みません。'))
      .addButton(b =>
        b
          .setButtonText(tr('コピー'))
          .onClick(() => copyDiagnostics(p).catch(e => notify(e.message, {error: true})))
      );
  }
}
