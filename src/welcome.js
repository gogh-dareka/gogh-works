// 初回ガイド：言語 → 写真を入れるフォルダ → goghを始めた日 → あなたとアバター（どれもあとから変えられる）
import {Modal, setIcon} from 'obsidian';
import {TYPE, inboxDir} from './constants.js';
import {startDatePicker} from './calendar.js';
import {day, personal} from './data.js';
import {resolveLang, setLang, tr} from './i18n.js';
import {folderPicker, setInbox} from './inbox.js';
import {NotionImport} from './notion.js';
import {photoChoice} from './rooms.js';
import {action, dialog, el, field, input, quietName, select, toast} from './ui.js';

// first：初めて使う人に自動で開いたとき。閉じたら（どの閉じ方でも）「使い方」のタブを開く（v7.3.3）
// onClose：閉じたあと（どの閉じ方でも）に呼ぶ。設定画面から開いたとき、設定画面を描き直すのに使う（v7.4.2）
export function welcome(p, {first = false, onClose = null} = {}) {
  const m = new Modal(p.app);
  m.p = p;
  const me = personal(p);
  const steps = ['language', 'inbox', 'start', 'you', 'history'];
  let step = 0,
    finished = false;
  const state = {inbox: inboxDir(), start: me.start || '', name: me.name || '', avatar: '', history: 'new'};
  let date = null,
    image = null,
    nameInput = null,
    avatarInput = null;
  const view = () => p.app.workspace.getLeavesOfType(TYPE)[0]?.view;
  const keep = () => {
    if (date) state.start = date.value;
    if (nameInput) state.name = nameInput.value;
    if (avatarInput) state.avatar = avatarInput.value;
  };
  // 5ステップとも同じ大きさ（styles.css の .gd-welcome）。上に進み具合と「n / 5」、見出しの上にステップのアイコン。
  // 下の列（あとで設定する／戻る／次へ・はじめる）は全ステップで同じ位置（v7.3.0）。
  // 最後の「これまでの記録」で Notion から取り込むかを選ぶ（v7.3.3）
  const ICONS = {
    language: 'languages',
    inbox: 'folder-input',
    start: 'calendar-heart',
    you: 'user',
    history: 'history'
  };
  const draw = () => {
    const {body, foot} = dialog(m, tr('gogh days へようこそ'));
    m.modalEl.classList.add('gj-small', 'gd-welcome');
    const progress = el(body, 'div', '', 'gd-welcome-progress');
    const dots = el(progress, 'div', '', 'gd-welcome-steps');
    dots.setAttribute('aria-hidden', 'true');
    steps.forEach((s, i) => el(dots, 'span', '', i === step ? 'active' : i < step ? 'done' : ''));
    el(progress, 'small', step + 1 + ' / ' + steps.length);
    date = image = nameInput = avatarInput = null;
    const kind = steps[step];
    m.modalEl.dataset.step = kind;
    const icon = el(body, 'span', '', 'gd-welcome-icon');
    icon.setAttribute('aria-hidden', 'true');
    setIcon(icon, ICONS[kind]);
    if (kind === 'language') {
      el(body, 'h3', tr('表示する言語'));
      el(body, 'p', tr('ボタンや見出しの言語です。ノートやフォルダの名前は変わりません。'), 'gj-muted');
      const choice = select(
        body,
        [
          ['auto', tr('Obsidianに合わせる（{0}）', resolveLang('auto') === 'ja' ? '日本語' : 'English')],
          ['ja', '日本語'],
          ['en', 'English']
        ],
        p.cfg.language || 'auto'
      );
      quietName(choice, tr('言語'));
      choice.onchange = async () => {
        p.cfg.language = choice.value;
        setLang(resolveLang(choice.value));
        await p.persist();
        for (const leaf of p.app.workspace.getLeavesOfType(TYPE)) {
          if (leaf.view) leaf.view.navigation = null;
          await leaf.view?.render?.();
        }
        draw();
      };
    }
    if (kind === 'inbox') {
      el(body, 'h3', tr('写真を入れるフォルダ'));
      el(body, 'p', tr('gogh で撮った写真は、まずこのフォルダに入れます。'), 'gj-muted');
      // 文より図で：写真がどこを通って部屋のアルバムに並ぶか（v7.4.0）
      const flow = el(body, 'div', '', 'gd-welcome-flow');
      [tr('gogh で撮った写真'), tr('このフォルダ'), tr('部屋ごとのアルバム')].forEach((label, i) => {
        if (i) el(flow, 'span', '→', 'gd-welcome-arrow').setAttribute('aria-hidden', 'true');
        el(flow, 'span', label, i === 1 ? 'gd-welcome-node is-here' : 'gd-welcome-node');
      });
      const choose = action(
        body,
        state.inbox + ' ⌄',
        async () => {
          const path = await folderPicker(p, state.inbox);
          if (!path) return;
          state.inbox = path;
          choose.textContent = path + ' ⌄';
        },
        'gd-folder-button'
      );
      quietName(choose, tr('写真を入れるフォルダを選ぶ'));
      el(body, 'p', tr('あとから設定で変えられます。'), 'gd-welcome-hint');
    }
    if (kind === 'start') {
      el(body, 'h3', tr('goghを始めた日'));
      el(
        body,
        'p',
        tr('マイページに「○日目」と出て、記念日にお知らせします。空欄でも大丈夫です。'),
        'gj-muted'
      );
      date = startDatePicker(p, body, state.start);
    }
    if (kind === 'you') {
      el(body, 'h3', tr('あなたとアバター'));
      el(body, 'p', tr('マイページに出す名前とアバターです。空欄でも、あとから変えられます。'), 'gj-muted');
      nameInput = field(body, tr('あなたの名前'), 'text', state.name);
      // アバターは1行にまとめる：アイコン（写真）・名前・写真を選ぶ
      const avatar = el(body, 'div', '', 'gd-welcome-avatar');
      el(avatar, 'span', tr('アバター'), 'gd-welcome-label');
      const line = el(avatar, 'div', '', 'gd-welcome-avatar-line');
      image = photoChoice(
        view() || {p, app: p.app, render: async () => {}},
        line,
        [],
        '',
        tr('マイアバター')
      );
      avatarInput = input(line, 'text', state.avatar, tr('アバターの名前'));
      avatarInput.placeholder = tr('アバターの名前');
    }
    if (kind === 'history') {
      el(body, 'h3', tr('これまでの記録'));
      el(
        body,
        'p',
        tr('Notion で gogh の記録をつけていた方は、その記録を取り込んで続きから始められます。'),
        'gj-muted'
      );
      const list = el(body, 'div', '', 'gd-welcome-choices');
      list.setAttribute('role', 'radiogroup');
      quietName(list, tr('これまでの記録'));
      for (const [key, title, sub] of [
        ['new', tr('はじめから記録する'), tr('新しく記録を始めます')],
        ['notion', tr('Notion から取り込む'), tr('「はじめる」のあとに、取り込む画面が開きます')]
      ]) {
        const on = state.history === key;
        const choice = action(
          list,
          '',
          () => {
            state.history = key;
            draw();
            m.modalEl.querySelector('.gd-welcome-choice.is-active')?.focus();
          },
          'gd-welcome-choice' + (on ? ' is-active' : '')
        );
        choice.dataset.choice = key;
        choice.setAttribute('role', 'radio');
        choice.setAttribute('aria-checked', String(on));
        el(choice, 'strong', title);
        el(choice, 'small', sub);
      }
    }
    const left = el(foot, 'div', '', 'gd-welcome-left');
    action(left, tr('あとで設定する'), () => finish(false), 'gd-quiet');
    // 1ステップ目の「戻る」は見えないだけで場所は取っておく（「次へ」の位置を変えない）
    const back = action(foot, tr('戻る'), () => {
      keep();
      step--;
      draw();
    });
    back.classList.add('gd-welcome-back');
    if (step === 0) {
      back.disabled = true;
      back.setAttribute('aria-hidden', 'true');
      back.tabIndex = -1;
    }
    const next = action(
      foot,
      step === steps.length - 1 ? tr('はじめる') : tr('次へ'),
      async () => {
        keep();
        next.disabled = true;
        try {
          if (kind === 'inbox') state.inbox = await setInbox(p, state.inbox);
          if (kind === 'start' && state.start && state.start > day(Date.now()))
            throw Error(tr('今日までの日付を選んでください。'));
          if (step < steps.length - 1) {
            step++;
            draw();
            return;
          }
          await finish(true);
        } finally {
          next.disabled = false;
        }
      },
      'mod-cta gd-welcome-next'
    );
  };
  const finish = async save => {
    if (save) {
      if (me.start !== state.start) me.celebrated = 0;
      me.start = state.start;
      if (state.name.trim()) me.name = state.name.trim();
      if (state.avatar.trim()) {
        const icon = image ? await image() : '';
        me.avatars.push({name: state.avatar.trim(), icon: icon || '', bio: '', photos: []});
      }
    }
    finished = true;
    p.cfg.onboarded = true;
    await p.persist();
    m.close();
    // 初めての人：裏に残った設定画面を閉じ、ホームの「はじめての記録」を前に（v7.4.1）
    if (first) await p.frontHome?.();
    await p.refresh?.();
    // 初めての人には、閉じたあと「使い方」のタブとホームの「はじめての記録」が出るので、通知は出さない（v7.4.0）
    if (save && !first)
      toast(
        tr('準備ができました。写真を「{0}」に入れるか、「＋ 写真を記録」から始めましょう。', inboxDir()),
        [[tr('使い方を見る'), () => p.openGuide?.()]]
      );
    // Notion から取り込むを選んだら、取り込む画面を開く（閉じたあとに「使い方」）
    if (save && state.history === 'notion') new NotionImport(p, {onDone: after}).open();
    else after();
  };
  // 初回ガイドが自動で開いた最初の1回だけ、閉じたあとに「使い方」のタブを開く。
  // ホームを隠さないよう後ろのタブで開き、前はホームのまま（v7.4.1）
  let shown = false;
  const after = async () => {
    if (!first || shown) return;
    shown = true;
    await p.openGuide?.({background: true});
    await p.frontHome?.();
  };
  m.onOpen = draw;
  m.onClose = () => {
    if (!finished) {
      p.cfg.onboarded = true;
      p.persist();
      if (first) p.frontHome?.().then(after);
      else after();
    }
    onClose?.();
  };
  m.open();
  return m;
}
