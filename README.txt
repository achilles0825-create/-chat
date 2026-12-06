使用方式
1. 用瀏覽器打開 patcher.html，選你現在的 index.html，會下載修好的 index.html。
2. 把修好的 index.html 和 admin-key.txt 放在同一個資料夾（和 assets 同層），一起上傳到 GitHub。
   管理員密碼現在由 admin-key.txt 的內容決定，改檔案內容就能換密碼。
   注意：GitHub Pages 上這個檔案任何人都能下載，真正的保護要靠 Firebase 規則。

檔案上傳仍失敗時，到 Firebase 控制台 → Storage 確認已啟用，規則設為：
rules_version = '2';
service firebase.storage {
  match /b/{bucket}/o {
    match /chats/{allPaths=**} {
      allow read, write: if request.auth != null;
    }
  }
}
