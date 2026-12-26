// ---------- 發送訊息 ----------
let replyTo = null;
const replyBar = Object.assign(document.createElement('div'), { id: 'reply-bar' });
const typingBar = Object.assign(document.createElement('div'), { id: 'typing-bar' });
document.getElementById('messages').after(typingBar);
document.getElementById('input-area').before(replyBar);
function setReply(id, data) {
  const t = data.type === 'text' ? data.text : '[' + data.type + ']';
  replyTo = { id, name: data.senderName || '?', text: String(t).slice(0, 60) };
  replyBar.style.display = 'flex';
  replyBar.innerHTML = '';
  const s = document.createElement('span'); s.textContent = '↩ 回覆 ' + replyTo.name + '：' + replyTo.text;
  const x = document.createElement('button'); x.textContent = '✕'; x.onclick = clearReply;
  replyBar.append(s, x); messageInput.focus();
}
function clearReply() { replyTo = null; replyBar.style.display = 'none'; }

function sendMessage() {
  const text = messageInput.value.trim();
  if (!text || !myUid || !currentChat || !canSend()) return;
  const msg = { type: 'text', text: text.slice(0, 2000), senderId: myUid, senderName: myNickname, timestamp: serverTimestamp() };
  if (replyTo) msg.reply = replyTo;
  const room = currentChat.id;
  push(ref(db, `chats/${room}/messages`), msg).then(() => {
    messageInput.value = ''; clearReply();
    set(ref(db, `chats/${room}/lastMsg`), { s: myUid, ts: Date.now() });
    set(ref(db, `chats/${room}/typing/${myUid}`), null);
    if (chatCoinToday < 20) { chatCoinToday++; addCoins(1); }
  }).catch(e => toast('發送失敗：' + e.message));
}

// ---------- 訊息裝飾：回覆引用 / 編輯 / 收回 ----------
function decorate(wrapper, bubble, id, data) {
  const isMe = data.senderId === myUid;
  if (data.recalled) {
    bubble.textContent = '（訊息已收回）'; bubble.classList.add('recalled');
  } else {
    if (data.reply) {
      const q = document.createElement('div'); q.className = 'quote';
      q.textContent = data.reply.name + '：' + data.reply.text; bubble.prepend(q);
    }
    if (data.edited) { const e = document.createElement('span'); e.className = 'edited'; e.textContent = '（已編輯）'; bubble.append(e); }
  }
  bubble.ondblclick = () => { if (!data.recalled) setReply(id, data); };
  if (isMe && !data.recalled) {
    const tools = document.createElement('div'); tools.className = 'msg-tools';
    const mref = () => ref(db, `chats/${currentChat.id}/messages/${id}`);
    if (data.type === 'text') {
      const eb = document.createElement('button'); eb.textContent = '✎ 編輯';
      eb.onclick = async () => {
        const v = prompt('編輯訊息', data.text);
        if (v && v.trim() && v !== data.text) update(mref(), { text: v.trim().slice(0, 2000), edited: true }).catch(e => toast(e.message));
      };
      tools.append(eb);
    }
    const rb = document.createElement('button'); rb.textContent = '↩ 收回';
    rb.onclick = () => { if (confirm('收回這則訊息？')) update(mref(), { recalled: true, text: null, url: null }).catch(e => toast(e.message)); };
    tools.append(rb); wrapper.append(tools);
  }
}

// ---------- 輸入中提示 + 未讀數量 ----------
let typingT = null;
messageInput.addEventListener('input', () => {
  if (!currentChat || !myUid) return;
  const r = ref(db, `chats/${currentChat.id}/typing/${myUid}`);
  set(r, myNickname); onDisconnect(r).remove();
  clearTimeout(typingT); typingT = setTimeout(() => remove(r).catch(() => {}), 2500);
});
function watchTyping(roomId) {
  return onValue(ref(db, `chats/${roomId}/typing`), s => {
    const names = Object.entries(s.val() || {}).filter(([u]) => u !== myUid).map(([, n]) => n);
    typingBar.textContent = names.length ? names.join('、') + ' 正在輸入…' : '';
  });
}

const unread = {}, seenFirst = {}, watchedRooms = new Set();
function watchUnread(roomId) {
  if (watchedRooms.has(roomId)) return; watchedRooms.add(roomId);
  const u = onValue(ref(db, `chats/${roomId}/lastMsg`), s => {
    const v = s.val(); if (!v) return;
    if (!seenFirst[roomId]) { seenFirst[roomId] = true; return; }
    if (v.s !== myUid && !(currentChat && currentChat.id === roomId)) unread[roomId] = (unread[roomId] || 0) + 1;
    if (v.s !== myUid) notifyNew(roomId);
    applyBadges();
  });
  unsubscribes.push(u);
}
function applyBadges() {
  document.querySelectorAll('[data-room]').forEach(el => {
    let b = el.querySelector('.badge'); const n = unread[el.dataset.room] || 0;
    if (!n) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement('div'); b.className = 'badge'; el.append(b); }
    const tx = n > 99 ? '99+' : String(n); if (b.textContent !== tx) b.textContent = tx;
  });
}
onAuthStateChanged(auth, u => { if (!u) { watchedRooms.clear(); for (const k in seenFirst) delete seenFirst[k]; for (const k in unread) delete unread[k]; } });
new MutationObserver(applyBadges).observe(document.getElementById('sidebar'), { childList: true, subtree: true });

// ---------- 表情選擇器 ----------
const emojiBtn = Object.assign(document.createElement('button'), { textContent: '😊' });
emojiBtn.style.cssText = 'background:none;border:0;font-size:26px;cursor:pointer';
const emojiPanel = Object.assign(document.createElement('div'), { id: 'emoji-panel' });
'😀😁😂🤣😊😍😘😎🤔😭😡😴🥳😱🙄👍👎👏🙏💪🔥✨💯❤️💔🎉🎮🔫🐠🐟🦈🐢🍞🍜🍺⚽🌟'.match(/\p{Extended_Pictographic}\uFE0F?/gu).forEach(e => {
  const s = document.createElement('span'); s.textContent = e;
  s.onclick = () => { messageInput.value += e; messageInput.focus(); }; emojiPanel.append(s);
});
chatWindow.append(emojiPanel);
emojiBtn.onclick = () => { emojiPanel.style.display = emojiPanel.style.display === 'flex' ? 'none' : 'flex'; };
document.getElementById('file-btn').after(emojiBtn);

// ---------- 自訂表情 ----------
function myEmojis() { try { return JSON.parse(localStorage.getItem('emo_' + myUid)) || []; } catch (e) { return []; } }
function editEmoji() {
  const v = (prompt('貼上一個表情即可新增；輸入已加過的表情則刪除') || '').trim();
  if (!v) return;
  if (v.length > 16 || /[.#$\[\]\/\sA-Za-z0-9]/.test(v) || !/\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(v)) return toast('請只輸入一個表情符號');
  let list = myEmojis();
  if (list.includes(v)) { if (!confirm('刪除 ' + v + '？')) return; list = list.filter(x => x !== v); }
  else list = [...list, v].slice(-30);
  try { localStorage.setItem('emo_' + myUid, JSON.stringify(list)); } catch (e) { return toast('這個瀏覽器無法儲存'); }
  renderMyEmojis(); toast('已更新表情');
}
function renderMyEmojis() {
  emojiPanel.querySelectorAll('.my-emo').forEach(e => e.remove());
  const before = emojiPanel.querySelector('#sticker-box');
  for (const v of [...myEmojis(), '＋']) {
    const s = document.createElement('span'); s.className = 'my-emo'; s.textContent = v;
    s.onclick = v === '＋' ? editEmoji : () => { messageInput.value += v; messageInput.focus(); };
    emojiPanel.insertBefore(s, before);
  }
}
emojiBtn.addEventListener('click', () => {
  renderMyEmojis();
  const stickerOn = emojiPanel.querySelector('#sticker-box')?.style.display === 'flex';
  if (stickerOn) emojiPanel.querySelectorAll('.my-emo').forEach(e => e.style.display = 'none');
});

// ---------- 圖片壓縮 ----------
async function compressImage(file, max = 1280, q = 0.8) {
  if (!file.type.startsWith('image/') || file.type === 'image/gif') return file;
  try {
    const bmp = await createImageBitmap(file), k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', q));
    return blob && blob.size < file.size ? new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : file;
  } catch (e) { return file; }
}

        // ============================================================
        // 批次 2：已讀 / 貼圖 / 訊息搜尋 / 瀏覽器通知 / 語音訊息 / 頭像
        // ============================================================
        const st2 = document.createElement('style');
        st2.textContent = `
.msg-row{display:flex;align-items:flex-end;gap:6px;max-width:100%}
.avatar.msg-av{width:30px!important;height:30px!important;font-size:14px!important;flex-shrink:0}
#my-avatar{width:32px!important;height:32px!important;font-size:15px!important;cursor:pointer;flex-shrink:0;border:2px solid #fff}
.header-top{align-items:center;gap:8px}
.receipt{font-size:10px;opacity:.7;margin-top:1px}
.bubble.sticker{background:transparent!important;font-size:64px;line-height:1.1;padding:0;box-shadow:none}
.em-tabs{width:100%;display:flex;gap:6px;position:sticky;top:0;background:inherit;padding-bottom:4px}
.em-tabs button{border:0;background:#0001;border-radius:10px;padding:4px 12px;cursor:pointer;font-size:14px}
.em-tabs button.on{background:#4a86e8;color:#fff}
#sticker-box{display:none;flex-wrap:wrap;gap:4px;width:100%}
#sticker-box span{font-size:56px;line-height:1.1;cursor:pointer;padding:2px}
#search-bar{display:none;gap:6px;align-items:center;background:#e8eefc;padding:6px 12px;flex-shrink:0}
#search-bar input{flex:1;min-width:0;padding:6px 10px;border:1px solid #bbb;border-radius:8px;font-size:15px}
#search-bar button{border:0;background:#4a86e8;color:#fff;border-radius:6px;padding:5px 9px;cursor:pointer}
#search-count{font-size:13px;color:#333;min-width:44px;text-align:center}
.search-cur .bubble{outline:3px solid #f1c40f}
.mic-recording{background:#e74c3c!important;color:#fff!important;border-radius:14px!important;font-size:14px!important;padding:4px 10px!important;animation:micpulse 1s infinite}
@keyframes micpulse{50%{opacity:.6}}
.bubble audio{max-width:230px;height:36px}
body.dark #search-bar{background:#232b3d}body.dark #search-count{color:#e5e9f0}`;
        document.head.append(st2);

        // ---------- 頭像 ----------
        const avatarMap = {};
        const AV_OK = /^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/;
        function setAvatar(el, uid, name) {
            if (!el) return;
            el.dataset.av = uid; el.dataset.name = name || '';
            const u = avatarMap[uid];
            if (u) {
                el.style.backgroundImage = `url("${u}")`; el.style.backgroundSize = 'cover'; el.style.backgroundPosition = 'center'; el.textContent = '';
            } else {
                el.style.backgroundImage = ''; el.textContent = String(name || '?').charAt(0).toUpperCase();
            }
        }
        function refreshAvatars() { document.querySelectorAll('[data-av]').forEach(el => setAvatar(el, el.dataset.av, el.dataset.name)); }
        const myAvatar = Object.assign(document.createElement('div'), { id: 'my-avatar', className: 'avatar', title: '點擊更換大頭貼' });
        document.getElementById('my-nickname-display').before(myAvatar);
        const avatarInput = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*' });
        avatarInput.style.display = 'none'; document.body.append(avatarInput);
        myAvatar.onclick = () => { if (myUid) avatarInput.click(); };
        avatarInput.onchange = async () => {
            const f = avatarInput.files[0]; avatarInput.value = '';
            if (!f || !myUid) return;
            try {
                const bmp = await createImageBitmap(f), s = Math.min(bmp.width, bmp.height);
                const c = document.createElement('canvas'); c.width = c.height = 96;
                c.getContext('2d').drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, 96, 96);
                const url = c.toDataURL('image/jpeg', 0.75);
                await set(ref(db, `avatars/${myUid}`), url);
                toast('大頭貼已更新 ✅');
            } catch (e) { toast('頭像上傳失敗：' + (e.code || e.message)); }
        };
        let avUnsub = null;
        onAuthStateChanged(auth, u => {
            if (avUnsub) { avUnsub(); avUnsub = null; }
            if (!u) return;
            setAvatar(myAvatar, u.uid, u.email.split('@')[0]);
            avUnsub = onValue(ref(db, 'avatars'), s => {
                for (const k in avatarMap) delete avatarMap[k];
                const v = s.val() || {};
                for (const [k, x] of Object.entries(v)) if (typeof x === 'string' && AV_OK.test(x)) avatarMap[k] = x;
                refreshAvatars();
            }, () => {});
        });

        // ---------- 已讀（僅 1 對 1 好友）----------
        let otherReadTs = 0, lastMarkAt = 0;
        function setReceipt(rc, ts) { rc.textContent = (ts && otherReadTs >= Number(ts)) ? '已讀' : '已送達'; }
        function updateReceipts() { messagesDiv.querySelectorAll('.message.me').forEach(m => { const rc = m.querySelector('.receipt'); if (rc) setReceipt(rc, m.dataset.ts); }); }
        function markRead() {
            if (!currentChat || currentChat.type !== 'friend' || !myUid || document.hidden) return;
            const n = Date.now(); if (n - lastMarkAt < 800) return; lastMarkAt = n;
            set(ref(db, `chats/${currentChat.id}/read/${myUid}`), serverTimestamp()).catch(() => {});
        }
        function watchRead(roomId) {
            otherReadTs = 0;
            if (!currentChat || currentChat.type !== 'friend' || !currentChat.otherUid) return () => {};
            return onValue(ref(db, `chats/${roomId}/read/${currentChat.otherUid}`), s => { otherReadTs = Number(s.val()) || 0; updateReceipts(); }, () => {});
        }
        document.addEventListener('visibilitychange', markRead);
        window.addEventListener('focus', markRead);

        // ---------- 貼圖（使用自己的圖片）----------
        const STK_OK = /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+\/=]+$/;
        const STK_MAX = 30, STK_LEN = 200000;
        document.head.append(Object.assign(document.createElement('style'), { textContent: `
#sticker-box .stk{position:relative;width:72px;height:72px;cursor:pointer}
#sticker-box .stk img{width:100%;height:100%;object-fit:contain}
#sticker-box .stk button{position:absolute;top:0;right:0;width:20px;height:20px;border:0;border-radius:50%;background:#e74c3c;color:#fff;font-size:11px;cursor:pointer}
#sticker-box .stk-add{width:72px;height:72px;border:2px dashed #4a86e8;border-radius:10px;background:none;color:#4a86e8;font-size:14px;cursor:pointer}
.bubble.sticker img{width:140px;height:140px;object-fit:contain;cursor:default}` }));

        const stickerBox = Object.assign(document.createElement('div'), { id: 'sticker-box' });
        const stickerInput = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif', multiple: true });
        stickerInput.style.display = 'none'; document.body.append(stickerInput);
        let myStickers = {}, stickerUnsub = null;

        function sendSticker(url) {
            if (!myUid || !currentChat || !canSend()) return;
            const room = currentChat.id;
            push(ref(db, `chats/${room}/messages`), { type: 'sticker', text: '', url, senderId: myUid, senderName: myNickname, timestamp: serverTimestamp() })
                .then(() => set(ref(db, `chats/${room}/lastMsg`), { s: myUid, ts: Date.now() }))
                .catch(err => toast('發送失敗：' + err.message));
            emojiPanel.style.display = 'none';
        }

        function renderStickers() {
            stickerBox.innerHTML = '';
            const add = Object.assign(document.createElement('button'), { textContent: '＋ 新增', className: 'stk-add' });
            add.onclick = () => stickerInput.click();
            stickerBox.append(add);
            for (const [key, url] of Object.entries(myStickers)) {
                if (typeof url !== 'string' || !STK_OK.test(url)) continue;
                const item = Object.assign(document.createElement('div'), { className: 'stk' });
                const img = Object.assign(document.createElement('img'), { src: url, alt: '貼圖' });
                const del = Object.assign(document.createElement('button'), { textContent: '✕', title: '刪除貼圖' });
                img.onclick = () => sendSticker(url);
                del.onclick = () => { if (confirm('刪除這張貼圖？')) remove(ref(db, `stickers/${myUid}/${key}`)).catch(e => toast('刪除失敗：' + e.message)); };
                item.append(img, del); stickerBox.append(item);
            }
        }

        const readAsURL = blob => new Promise((res, rej) => {
            const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(blob);
        });

        async function makeSticker(file) {
            if (file.type === 'image/gif') { // 保留動畫，不壓縮
                const url = await readAsURL(file);
                if (url.length > STK_LEN) throw new Error('GIF 太大，請用 140KB 以下的');
                return url;
            }
            const bmp = await createImageBitmap(file);
            for (const max of [240, 180, 120]) {
                const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
                const c = document.createElement('canvas');
                c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
                c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
                const url = c.toDataURL('image/webp', 0.85); // 不支援 webp 的瀏覽器會輸出 png
                if (url.length <= STK_LEN) return url;
            }
            throw new Error('圖片太大');
        }

        stickerInput.onchange = async () => {
            const files = [...stickerInput.files]; stickerInput.value = '';
            const uid = myUid; if (!uid) return;
            let count = Object.keys(myStickers).length;
            for (const f of files) {
                if (count >= STK_MAX) { toast(`最多 ${STK_MAX} 張貼圖`); break; }
                try { await set(push(ref(db, `stickers/${uid}`)), await makeSticker(f)); count++; toast('貼圖已新增 ✅'); }
                catch (e) { toast('新增失敗：' + (e.code || e.message)); }
            }
        };

        onAuthStateChanged(auth, u => {
            if (stickerUnsub) { stickerUnsub(); stickerUnsub = null; }
            myStickers = {}; renderStickers();
            if (!u) return;
            stickerUnsub = onValue(ref(db, `stickers/${u.uid}`), s => { myStickers = s.val() || {}; renderStickers(); },
                e => toast('讀取貼圖失敗：' + e.message));
        });

        const tabs = Object.assign(document.createElement('div'), { className: 'em-tabs' });
        const tabEmoji = Object.assign(document.createElement('button'), { textContent: '😊 表情', className: 'on' });
        const tabSticker = Object.assign(document.createElement('button'), { textContent: '🖼️ 我的貼圖' });
        function showTab(sticker) {
            tabEmoji.classList.toggle('on', !sticker); tabSticker.classList.toggle('on', sticker);
            emojiPanel.querySelectorAll(':scope > span').forEach(s => s.style.display = sticker ? 'none' : '');
            stickerBox.style.display = sticker ? 'flex' : 'none';
            emojiPanel.style.maxHeight = sticker ? '280px' : '160px';
        }
        tabEmoji.onclick = () => showTab(false); tabSticker.onclick = () => showTab(true);
        tabs.append(tabEmoji, tabSticker); emojiPanel.prepend(tabs); emojiPanel.append(stickerBox);

        // ---------- 訊息搜尋 ----------
        let searchQ = '', searchHits = [], searchIdx = 0;
        const searchBar = Object.assign(document.createElement('div'), { id: 'search-bar' });
        searchBar.innerHTML = '<input type="text" id="search-input" placeholder="搜尋這個聊天室的訊息…" autocomplete="off"><span id="search-count"></span><button id="search-prev">▲</button><button id="search-next">▼</button><button id="search-close">✕</button>';
        chatWindow.querySelector('.chat-header').after(searchBar);
        const searchInput = searchBar.querySelector('#search-input'), searchCount = searchBar.querySelector('#search-count');
        const searchBtn = Object.assign(document.createElement('button'), { textContent: '🔍', title: '搜尋訊息' });
        searchBtn.style.cssText = 'background:#4a86e8;color:#fff;border:0;border-radius:5px;padding:5px 10px;cursor:pointer;font-size:14px';
        chatWindow.querySelector('.header-actions').prepend(searchBtn);
        function applySearch(jump) {
            const q = searchQ; searchHits = [];
            messagesDiv.querySelectorAll('.message').forEach(m => {
                const hit = !q || (m.dataset.search || '').includes(q);
                m.style.display = hit ? '' : 'none'; m.classList.remove('search-cur');
                if (q && hit) searchHits.push(m);
            });
            if (searchIdx >= searchHits.length) searchIdx = 0;
            searchCount.textContent = q ? (searchHits.length ? `${searchIdx + 1}/${searchHits.length}` : '沒有結果') : '';
            if (q && searchHits.length) { const c = searchHits[searchIdx]; c.classList.add('search-cur'); if (jump) c.scrollIntoView({ block: 'center' }); }
        }
        function closeSearch() { searchQ = ''; searchInput.value = ''; searchBar.style.display = 'none'; applySearch(false); }
        searchBtn.onclick = () => { if (searchBar.style.display === 'flex') closeSearch(); else { searchBar.style.display = 'flex'; searchInput.focus(); } };
        searchInput.oninput = () => { searchQ = searchInput.value.trim().toLowerCase(); searchIdx = 0; applySearch(true); };
        searchInput.onkeydown = e => { if (e.key === 'Enter') searchBar.querySelector('#search-next').click(); };
        searchBar.querySelector('#search-next').onclick = () => { if (searchHits.length) { searchIdx = (searchIdx + 1) % searchHits.length; applySearch(true); } };
        searchBar.querySelector('#search-prev').onclick = () => { if (searchHits.length) { searchIdx = (searchIdx - 1 + searchHits.length) % searchHits.length; applySearch(true); } };
        searchBar.querySelector('#search-close').onclick = closeSearch;

        // ---------- 瀏覽器通知 ----------
        const notifBtn = document.createElement('button');
        notifBtn.style.cssText = darkBtn.style.cssText;
        const notifSupported = 'Notification' in window;
        const notifOn = () => { try { return notifSupported && Notification.permission === 'granted' && localStorage.getItem('notif') !== '0'; } catch (e) { return notifSupported && Notification.permission === 'granted'; } };
        const paintNotif = () => { notifBtn.textContent = notifOn() ? '🔔' : '🔕'; notifBtn.title = notifOn() ? '新訊息通知：開（點擊關閉）' : '新訊息通知：關（點擊開啟）'; };
        notifBtn.onclick = async () => {
            if (!notifSupported) return toast('此瀏覽器不支援通知');
            if (Notification.permission === 'denied') return toast('通知已被封鎖，請到瀏覽器網站設定中允許');
            try {
                if (Notification.permission === 'default') {
                    const p = await Notification.requestPermission();
                    if (p === 'granted') localStorage.setItem('notif', '1');
                } else localStorage.setItem('notif', notifOn() ? '0' : '1');
            } catch (e) {}
            paintNotif(); toast(notifOn() ? '已開啟新訊息通知 🔔' : '已關閉通知');
        };
        paintNotif(); darkBtn.before(notifBtn);
        async function notifyNew(roomId) {
            if (!notifOn() || (!document.hidden && document.hasFocus())) return;
            try {
                const s = await get(query(ref(db, `chats/${roomId}/messages`), limitToLast(1)));
                let m = null; s.forEach(c => { m = c.val(); });
                if (!m || m.senderId === myUid) return;
                const body = m.recalled ? '（訊息已收回）' : m.type === 'text' ? m.text : m.type === 'image' ? '📷 圖片' : m.type === 'video' ? '🎬 影片' : m.type === 'audio' ? '🎤 語音訊息' : m.type === 'sticker' ? '貼圖 ' + m.text : '📄 檔案';
                const n = new Notification(m.senderName || '新訊息', { body: String(body).slice(0, 100), tag: roomId });
                n.onclick = () => { window.focus(); n.close(); };
            } catch (e) {}
        }

        // ---------- 語音訊息 ----------
        const micBtn = Object.assign(document.createElement('button'), { textContent: '🎤', title: '錄音（再按一次送出）' });
        micBtn.style.cssText = 'background:none;border:0;font-size:24px;cursor:pointer;padding:0 5px';
        emojiBtn.after(micBtn);
        let rec = null, recChunks = [], recTimer = null, recStart = 0, recRoom = null, recStream = null;
        async function sendVoice(blob, dur, room) {
            if (!canSend()) return;
            toast('語音上傳中…');
            const ext = blob.type.includes('mp4') ? 'm4a' : blob.type.includes('ogg') ? 'ogg' : 'webm';
            const base = { type: 'audio', duration: dur, senderId: myUid, senderName: myNickname, timestamp: serverTimestamp() };
            let url = null;
            try {
                const fr = storageRef(storage, `chats/${room}/voice_${Date.now()}.${ext}`);
                await uploadBytes(fr, blob, { contentType: blob.type });
                url = await getDownloadURL(fr);
            } catch (err) {
                console.error(err);
                if (blob.size < 700000) url = await new Promise(res => { const rd = new FileReader(); rd.onload = () => res(rd.result); rd.onerror = () => res(null); rd.readAsDataURL(blob); });
            }
            if (!url) return toast('語音上傳失敗，請檢查 Storage 規則');
            try {
                await push(ref(db, `chats/${room}/messages`), { ...base, url });
                set(ref(db, `chats/${room}/lastMsg`), { s: myUid, ts: Date.now() }).catch(() => {});
            } catch (err) { toast('發送失敗：' + err.message); }
        }
        micBtn.onclick = async () => {
            if (rec) { rec.stop(); return; }
            if (!currentChat || !myUid) return;
            if (!navigator.mediaDevices || !window.MediaRecorder) return toast('此瀏覽器不支援錄音');
            try { recStream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) { return toast('無法使用麥克風，請允許權限'); }
            const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find(t => MediaRecorder.isTypeSupported(t)) || '';
            const r = new MediaRecorder(recStream, mime ? { mimeType: mime } : undefined);
            rec = r; recChunks = []; recRoom = currentChat.id; recStart = Date.now();
            r.ondataavailable = e => { if (e.data.size) recChunks.push(e.data); };
            r.onstop = () => {
                clearInterval(recTimer); recStream.getTracks().forEach(t => t.stop());
                const dur = Math.round((Date.now() - recStart) / 1000), type = r.mimeType || mime || 'audio/webm';
                rec = null; micBtn.textContent = '🎤'; micBtn.classList.remove('mic-recording');
                if (dur < 1) return toast('錄音太短');
                sendVoice(new Blob(recChunks, { type }), dur, recRoom);
            };
            r.start(); micBtn.classList.add('mic-recording');
            const tick = () => { const s = Math.round((Date.now() - recStart) / 1000); micBtn.textContent = `⏹ ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; if (s >= 60 && rec) rec.stop(); };
            tick(); recTimer = setInterval(tick, 500);
        };

        // ============================================================
        // 批次 3：載入更早訊息 / 表情回應 / 網址自動連結
        // ============================================================
        const st3 = document.createElement('style');
        st3.textContent = `
.older-btn{align-self:center;border:0;background:#0003;color:#fff;border-radius:14px;padding:5px 14px;cursor:pointer;font-size:13px;flex-shrink:0}
.react-bar{display:flex;flex-wrap:wrap;gap:4px;margin-top:3px}
.react-chip{border:1px solid #0003;background:#fff;border-radius:12px;padding:1px 8px;font-size:13px;cursor:pointer}
.react-chip.mine{background:#d6e6ff;border-color:#4a86e8}
.react-pick{display:none;position:absolute;top:-16px;gap:2px;background:#fff;border-radius:16px;padding:2px 6px;box-shadow:0 2px 8px #0004;z-index:3}
.message.me .react-pick{right:0}.message.other .react-pick{left:36px}
.message:hover .react-pick{display:flex}
.react-pick button{border:0;background:none;font-size:18px;cursor:pointer;padding:0 2px}
body.dark .react-pick,body.dark .react-chip{background:#2a3246;color:#e5e9f0}
body.dark .react-chip.mine{background:#34507f}`;
        document.head.append(st3);

        function linkify(t) {
            t = String(t == null ? '' : t);
            const sp = document.createElement('span'), re = /https?:\/\/[A-Za-z0-9\-._~:\/?#\[\]@!$&()*+,;=%]+/g;
            let last = 0, m;
            while ((m = re.exec(t))) {
                let u = m[0]; const tail = u.match(/[.,;:!?)\]]+$/); if (tail) u = u.slice(0, -tail[0].length);
                if (m.index > last) sp.append(t.slice(last, m.index));
                const a = document.createElement('a');
                a.href = u; a.textContent = u; a.target = '_blank'; a.rel = 'noopener noreferrer';
                a.style.cssText = 'color:#1a5fd0;text-decoration:underline'; sp.append(a);
                last = m.index + u.length; re.lastIndex = last;
            }
            if (last < t.length) sp.append(t.slice(last));
            return sp;
        }

        const REACTS = ['👍', '❤️', '😂', '😮', '😢', '🙏'];
        function toggleReact(id, emo, mine) {
            if (!currentChat || !myUid) return;
            set(ref(db, `chats/${currentChat.id}/messages/${id}/reactions/${emo}/${myUid}`), mine ? null : true).catch(e => toast(e.message));
        }
        function addReactions(wrapper, id, data) {
            if (data.recalled) return;
            const rx = data.reactions || {}, bar = document.createElement('div'); bar.className = 'react-bar';
            for (const [emo, users] of Object.entries(rx)) {
                const n = Object.keys(users || {}).length; if (!n) continue;
                const mine = !!(users && users[myUid]), b = document.createElement('button');
                b.className = 'react-chip' + (mine ? ' mine' : ''); b.textContent = `${emo} ${n}`;
                b.onclick = () => toggleReact(id, emo, mine); bar.append(b);
            }
            const pick = document.createElement('div'); pick.className = 'react-pick';
            [...new Set([...REACTS, ...myEmojis()])].forEach(e => {
                const b = document.createElement('button'); b.textContent = e;
                b.onclick = () => toggleReact(id, e, !!(rx[e] && rx[e][myUid])); pick.append(b);
            });
            const more = document.createElement('button'); more.textContent = '＋'; more.title = '新增我的表情';
            more.onclick = () => {
                editEmoji();
                pick.querySelectorAll('.mine-add').forEach(x => x.remove());
                myEmojis().filter(e => !REACTS.includes(e)).forEach(e => {
                    const b = document.createElement('button'); b.textContent = e; b.className = 'mine-add';
                    b.onclick = () => toggleReact(id, e, !!(rx[e] && rx[e][myUid])); more.before(b);
                });
            };
            pick.append(more); pick.style.flexWrap = 'wrap'; pick.style.width = 'max-content'; pick.style.maxWidth = '240px';
            wrapper.append(bar, pick);
        }

        const olderBtn = Object.assign(document.createElement('button'), { textContent: '⬆ 載入更早的訊息', className: 'older-btn' });
        function ensureOlder() {
            if (!currentChat || currentChat.noMore || messagesDiv.firstChild === olderBtn) return;
            if (messagesDiv.querySelectorAll('.message[id^="msg-"]').length >= 50) messagesDiv.prepend(olderBtn);
        }
        async function loadOlder() {
            if (!currentChat || olderBtn.disabled) return;
            const first = [...messagesDiv.children].find(m => m.id && m.id.startsWith('msg-')); if (!first) return;
            const room = currentChat.id; olderBtn.disabled = true; olderBtn.textContent = '載入中…';
            try {
                const s = await get(query(ref(db, `chats/${room}/messages`), orderByKey(), endBefore(first.id.slice(4)), limitToLast(50)));
                if (!currentChat || currentChat.id !== room) return;
                const h = messagesDiv.scrollHeight; let n = 0;
                s.forEach(c => {
                    n++; displayMessage(c.key, c.val());
                    const el = document.getElementById('msg-' + c.key); if (el && el !== first) messagesDiv.insertBefore(el, first);
                });
                messagesDiv.scrollTop = messagesDiv.scrollHeight - h;
                if (n < 50) currentChat.noMore = true;
            } catch (e) { toast('載入失敗：' + e.message); }
            finally {
                olderBtn.disabled = false; olderBtn.textContent = '⬆ 載入更早的訊息';
                if (currentChat && currentChat.id === room) { if (currentChat.noMore) olderBtn.remove(); else messagesDiv.prepend(olderBtn); }
            }
        }
        olderBtn.onclick = loadOlder;

