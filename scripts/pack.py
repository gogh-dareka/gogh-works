# 配布物を作る（v8.0.0）：dist/ に main.js・manifest.json・styles.css と、手で入れる人向けの ZIP を置く。
# - GitHub Release には main.js・manifest.json・styles.css をそのまま添付する（BRAT と公式のコミュニティプラグインはこの3つを読む）
# - ZIP（gogh-days-<版>.zip）は中身を gogh-days/ に入れたもの。展開して .obsidian/plugins/ に置けば入る
# プラグインが自分で自分を更新する仕組みは持たない（公式の開発者ポリシーに合わせて v8.0.0 で削除した）
# 使い方：npm run pack（ビルドとテストのあとに実行される）
import json,os,shutil,zipfile
root=os.path.dirname(os.path.dirname(os.path.abspath(__file__)));os.chdir(root)
manifest=json.load(open('manifest.json'))
v=manifest['version']
assert json.load(open('package.json'))['version']==v,'package.json と manifest.json の version をそろえてください'
assert json.load(open('versions.json')).get(v)==manifest['minAppVersion'],'versions.json の '+v+' を minAppVersion（'+manifest['minAppVersion']+'）にしてください'
assert manifest['description'].endswith('.'),'manifest.json の description はピリオドで終えてください（公式の決まり）'
assert len(manifest['description'])<=250,'manifest.json の description は 250 文字以内にしてください'
os.makedirs('dist',exist_ok=True);files=['manifest.json','main.js','styles.css']
for f in files:
    assert os.path.getsize(f)<5*1024*1024,f+' が 5MB を超えています（Obsidian Sync の上限）'
    shutil.copy(f,os.path.join('dist',f))
out=os.path.join('dist','gogh-days-'+v+'.zip')
with zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED,compresslevel=9) as z:
    for f in files:z.write(f,manifest['id']+'/'+f)
print('dist/',', '.join(files),'+',os.path.basename(out))
