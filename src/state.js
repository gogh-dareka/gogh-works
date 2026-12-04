// 読み込まれたプラグイン本体（onload で設定）。どのモジュールからも設定値や保管庫に届くように
export let daysPlugin;
export function setPlugin(plugin) {
  daysPlugin = plugin;
}
