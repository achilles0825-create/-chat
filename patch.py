# 用法：python3 patch.py 你的檔案.html   → 產生 你的檔案_patched.html
import sys, re
src = sys.argv[1]
s = open(src, encoding='utf-8').read()
h = open('patcher.html', encoding='utf-8').read()
T = lambda i: re.search(r'<script type="text/plain" id="%s">(.*?)</script>' % i, h, re.S).group(1)
steps = [
 ('<h3>歷史紀錄</h3>', lambda a: T('s-html') + a),
 ('let cMoney = 0, cSpinning = false, cRotation = 0, cMoneyUnsub = null, cBuilt = false;', lambda a: a + T('s-var')),
 ('const index = Math.floor(Math.random() * cN);', lambda a: T('s-spin')),
 ("casinoWindow.style.display = 'flex';", lambda a: T('s-open')),
 ("casinoWindow.style.display = 'none';", lambda a: T('s-close')),
 ('onAuthStateChanged(auth, user => { if (!user) cClose(); });', lambda a: T('s-save') + a),
]
for anchor, fn in steps:
    if s.count(anchor) != 1: sys.exit('找不到錨點：' + anchor)
    s = s.replace(anchor, fn(anchor))
out = src.rsplit('.', 1)[0] + '_patched.html'
open(out, 'w', encoding='utf-8').write(s)
print('完成：', out)
