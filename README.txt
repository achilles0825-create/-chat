【使用方法】
方法一（最簡單）：用瀏覽器打開 patcher.html，選你原本的 HTML 檔，會自動下載已加好「管理員調整賭博勝率」的 index.html。
方法二：python3 patch.py 你的檔案.html（需和 patcher.html 放同一資料夾）

【別忘了】Firebase 規則要加：
"settings": { "casinoOdds": { ".read": "auth != null", ".write": "<和 registrationDisabled 相同的管理員條件>" } }
