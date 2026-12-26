// ===== 聊天室壁紙（自己選的背景預設只有自己看得到；在好友聊天室可送出邀請，雙方同意後共用，照片共用是存進 Realtime Database）=====
        (function () {
            const WALL_PRESETS = [
                { id: 'default', label: '預設', css: '' },
                { id: 'blue',   css: 'linear-gradient(160deg,#dceeff,#f3f8ff)' },
                { id: 'pink',   css: 'linear-gradient(160deg,#ffe4ef,#fff3f7)' },
                { id: 'green',  css: 'linear-gradient(160deg,#e3ffe8,#f4fff6)' },
                { id: 'sunset', css: 'linear-gradient(160deg,#ffd9a0,#ff9fb0)' },
                { id: 'night',  css: 'linear-gradient(160deg,#0f1b2d,#1b2a44)' }
            ];
            const WALL_IMG_MAX = 350000; // 共用與本機皆用此上限，避免資料庫塞進過大字串

            const st = document.createElement('style');
            st.textContent = `
#wall-btn{background:none;border:0;font-size:18px;cursor:pointer;padding:0 4px}
#wall-panel{display:none;position:absolute;top:54px;right:10px;background:#fff;border-radius:12px;box-shadow:0 6px 20px #0004;padding:12px;z-index:25;width:240px;box-sizing:border-box;max-height:70vh;overflow:auto}
#wall-panel h4{margin:0 0 8px;font-size:13px;color:#555}
.wall-swatches{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px}
.wall-sw{width:34px;height:34px;border-radius:8px;cursor:pointer;border:2px solid transparent;flex-shrink:0;background:#eee}
.wall-sw.on{border-color:#4a86e8}
#wall-panel input[type=color]{width:100%;height:34px;border:0;padding:0;border-radius:8px;margin-bottom:8px;cursor:pointer}
#wall-panel .wall-row{display:flex;gap:6px}
#wall-panel button.wall-act{flex:1;padding:7px;border:0;border-radius:8px;background:#eee;cursor:pointer;font-size:13px}
#wall-panel .wall-up{display:none}
#wall-shared-section{margin-top:10px;padding-top:10px;border-top:1px solid #eee}
#wall-shared-section .wall-act{background:#e8eefc}
#wall-shared-note{font-size:11px;color:#888;margin-top:6px;line-height:1.5}
#wr-overlay{display:none;position:absolute;inset:0;background:rgba(0,0,0,0.5);z-index:42;justify-content:center;align-items:center}
#wr-overlay .wr-box{background:#fff;border-radius:10px;padding:20px;width:90%;max-width:320px;box-sizing:border-box;text-align:center}
#wr-overlay .wr-preview{height:120px;border-radius:8px;margin:10px 0 16px;border:1px solid #ddd;background-size:contain;background-repeat:no-repeat;background-position:center;background-color:#f0f0f0}
#wr-overlay .wr-btns{display:flex;gap:8px}
#wr-overlay .wr-btns button{flex:1;padding:10px;border:0;border-radius:8px;cursor:pointer;font-size:13px}
body.dark #wall-panel{background:#1f2636;color:#e5e9f0}
body.dark #wall-panel button.wall-act{background:#2a3246;color:#e5e9f0}
body.dark #wall-shared-section{border-color:#333c52}
body.dark #wr-overlay .wr-box{background:#1f2636;color:#e5e9f0}`;
            document.head.append(st);

            const wallBtn = document.createElement('button');
            wallBtn.id = 'wall-btn'; wallBtn.title = '更換聊天室壁紙';
            wallBtn.textContent = '🖼️';
            const chatActions = document.querySelector('#chat-window .header-actions');
            if (chatActions) chatActions.prepend(wallBtn);

            const panel = document.createElement('div');
            panel.id = 'wall-panel';
            panel.innerHTML = `
                <h4>選一個背景（自己選的預設只有自己看得到）</h4>
                <div class="wall-swatches" id="wall-sw-box"></div>
                <input type="color" id="wall-color" value="#88aaff">
                <div class="wall-row">
                    <button class="wall-act" id="wall-upload-btn">🖼️ 上傳圖片</button>
                    <button class="wall-act" id="wall-reset-btn">↺ 恢復預設</button>
                </div>
                <input type="file" id="wall-file" class="wall-up" accept="image/*">
            `;
            document.getElementById('chat-window').append(panel);

            const wrOverlay = document.createElement('div');
            wrOverlay.id = 'wr-overlay';
            wrOverlay.innerHTML = `
                <div class="wr-box">
                    <h3 style="margin-bottom:6px">🖼️ 共用背景邀請</h3>
                    <p id="wr-text" style="font-size:14px"></p>
                    <div class="wr-preview" id="wr-preview"></div>
                    <div class="wr-btns">
                        <button id="wr-later" style="background:#ccc">稍後再說</button>
                        <button id="wr-reject" style="background:#e74c3c;color:#fff">拒絕</button>
                        <button id="wr-accept" style="background:#4a86e8;color:#fff">同意</button>
                    </div>
                </div>`;
            (document.getElementById('app-container') || document.body).append(wrOverlay);

            const swBox = panel.querySelector('#wall-sw-box');
            const colorInput = panel.querySelector('#wall-color');
            const fileInput = panel.querySelector('#wall-file');

            let lastPicked;
            let sharedWall = null;
            let wallRoomUnsub = null;
            let wallReqUnsub = null, wallResUnsub = null;
            let latestWallRequests = {};
            let activeWallReq = null;
            const snoozedWallReq = new Set();

            function roomId() { return (typeof currentChat !== 'undefined' && currentChat) ? currentChat.id : null; }
            function isFriendChat() { return typeof currentChat !== 'undefined' && currentChat && currentChat.type === 'friend' && currentChat.otherUid; }
            function wallKey() { const r = roomId(); return (r && typeof myUid !== 'undefined' && myUid) ? `wallpaper_${myUid}_${r}` : null; }
            function readWall() { const k = wallKey(); if (!k) return null; try { return localStorage.getItem(k); } catch (e) { return null; } }
            function cssToBg(v) { return v && v.startsWith('data:image') ? `url("${v}") center/cover no-repeat fixed` : (v || ''); }

            function applyWallpaper() {
                const md = document.getElementById('messages');
                if (!md) return;
                const v = readWall() || sharedWall || null;
                md.style.background = v ? cssToBg(v) : '';
            }

            function setWallpaper(v) {
                const k = wallKey(); if (!k) return;
                try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); }
                catch (e) { if (window.toast) toast('儲存失敗，可能是圖片太大或瀏覽器容量已滿'); return; }
                lastPicked = v === null ? '' : v;
                applyWallpaper(); renderPanel();
            }

            function watchSharedWallpaper() {
                if (wallRoomUnsub) { wallRoomUnsub(); wallRoomUnsub = null; }
                sharedWall = null;
                const rid = roomId();
                if (!rid || typeof db === 'undefined') { applyWallpaper(); renderPanel(); return; }
                wallRoomUnsub = onValue(ref(db, `chats/${rid}/wallpaper`), snap => {
                    const d = snap.val();
                    sharedWall = (d && typeof d.css === 'string' && d.css) ? d.css : null;
                    applyWallpaper(); renderPanel();
                }, () => {});
            }

            async function sendWallRequest(css) {
                if (!isFriendChat() || typeof myUid === 'undefined' || !myUid) return;
                if (css === undefined) { if (window.toast) toast('請先選一個背景再送出邀請'); return; }
                const isImg = typeof css === 'string' && css.startsWith('data:image');
                if (isImg && !confirm('圖片背景會直接存進雲端資料庫，雙方以後每次打開這個聊天室都需要重新下載這張圖片，確定要送出邀請嗎？')) return;
                try {
                    await set(ref(db, `users/${currentChat.otherUid}/notifications/wallpaperRequest/${myUid}`), {
                        roomId: currentChat.id, css: css || '', requesterName: (typeof myNickname !== 'undefined' ? myNickname : '朋友')
                    });
                    if (window.toast) toast('已送出邀請，等待對方同意');
                } catch (e) { if (window.toast) toast('送出失敗：' + e.message); }
            }

            async function unshareWallpaper() {
                if (!isFriendChat()) return;
                try {
                    await remove(ref(db, `chats/${currentChat.id}/wallpaper`));
                    if (window.toast) toast('已取消雙方共用背景');
                } catch (e) { if (window.toast) toast('取消失敗：' + e.message); }
            }

            function renderPanel() {
                const cur = readWall();
                swBox.innerHTML = '';
                WALL_PRESETS.forEach(p => {
                    const d = document.createElement('div');
                    d.className = 'wall-sw' + ((p.css === '' && !cur) || (p.css && cur === p.css) ? ' on' : '');
                    d.style.background = p.css || 'repeating-conic-gradient(#ddd 0 25%, #fff 0 50%) 0/14px 14px';
                    d.title = p.label || '';
                    d.onclick = () => setWallpaper(p.css || null);
                    swBox.append(d);
                });

                let sharedSection = panel.querySelector('#wall-shared-section');
                if (isFriendChat()) {
                    if (!sharedSection) {
                        sharedSection = document.createElement('div');
                        sharedSection.id = 'wall-shared-section';
                        sharedSection.innerHTML = `
                            <button class="wall-act" id="wall-share-btn" style="width:100%">👥 套用給雙方（需要對方同意）</button>
                            <button class="wall-act" id="wall-unshare-btn" style="width:100%;margin-top:6px;display:none">✖ 取消雙方共用背景</button>
                            <div id="wall-shared-note"></div>
                        `;
                        panel.append(sharedSection);
                        sharedSection.querySelector('#wall-share-btn').onclick = () => sendWallRequest(lastPicked);
                        sharedSection.querySelector('#wall-unshare-btn').onclick = unshareWallpaper;
                    }
                    sharedSection.style.display = '';
                    sharedSection.querySelector('#wall-unshare-btn').style.display = sharedWall !== null ? 'block' : 'none';
                    sharedSection.querySelector('#wall-shared-note').textContent = sharedWall !== null
                        ? '目前雙方共用背景生效中（若你自己另外選了顏色/圖片，只有你會看到自己選的）'
                        : '尚未套用共用背景（顏色或照片都可以送出邀請）';
                } else if (sharedSection) {
                    sharedSection.style.display = 'none';
                }
            }

            async function compressWallpaper(file) {
                const bmp = await createImageBitmap(file);
                for (const max of [1000, 720, 480]) {
                    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
                    const c = document.createElement('canvas');
                    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
                    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
                    for (const q of [0.6, 0.45, 0.3, 0.2]) {
                        const url = c.toDataURL('image/jpeg', q);
                        if (url.length < WALL_IMG_MAX) return url;
                    }
                }
                throw new Error('圖片太大，請換一張較小、較簡單的圖片');
            }

            wallBtn.onclick = (e) => {
                e.stopPropagation();
                if (typeof currentChat === 'undefined' || !currentChat) { if (window.toast) toast('請先打開一個聊天室'); return; }
                renderPanel();
                panel.style.display = panel.style.display === 'block' ? 'none' : 'block';
            };
            document.addEventListener('click', (e) => { if (!panel.contains(e.target) && e.target !== wallBtn) panel.style.display = 'none'; });

            colorInput.oninput = () => setWallpaper(colorInput.value);
            panel.querySelector('#wall-reset-btn').onclick = () => setWallpaper(null);
            panel.querySelector('#wall-upload-btn').onclick = () => fileInput.click();
            fileInput.onchange = async () => {
                const f = fileInput.files[0]; fileInput.value = '';
                if (!f) return;
                try { setWallpaper(await compressWallpaper(f)); }
                catch (err) { if (window.toast) toast(err.message); }
            };

            function showNextWallRequest() {
                if (activeWallReq || typeof myUid === 'undefined' || !myUid) return;
                for (const [requesterUid, data] of Object.entries(latestWallRequests)) {
                    if (snoozedWallReq.has(requesterUid)) continue;
                    if (!data || !data.roomId) { remove(ref(db, `users/${myUid}/notifications/wallpaperRequest/${requesterUid}`)).catch(() => {}); continue; }
                    activeWallReq = { uid: requesterUid, roomId: data.roomId, css: data.css || '', name: data.requesterName || '朋友' };
                    const isImg = activeWallReq.css.startsWith('data:image');
                    document.getElementById('wr-text').textContent = `「${activeWallReq.name}」想把你們的聊天室背景換成${isImg ? '下面這張照片' : '下面這個顏色'}，你要同意嗎？`;
                    document.getElementById('wr-preview').style.background = isImg ? '#eee' : (activeWallReq.css || '#eee');
                    document.getElementById('wr-preview').style.backgroundImage = isImg ? `url("${activeWallReq.css}")` : '';
                    wrOverlay.style.display = 'flex';
                    return;
                }
            }

            async function answerWallRequest(accepted) {
                const req = activeWallReq;
                if (!req) return;
                const btns = [document.getElementById('wr-accept'), document.getElementById('wr-reject'), document.getElementById('wr-later')];
                btns.forEach(b => b.disabled = true);
                try {
                    if (accepted) await set(ref(db, `chats/${req.roomId}/wallpaper`), { css: req.css, setBy: req.uid, at: Date.now() });
                    await set(ref(db, `users/${req.uid}/notifications/wallpaperResult/${myUid}`), {
                        accepted, roomId: req.roomId, responderName: (typeof myNickname !== 'undefined' ? myNickname : '朋友')
                    }).catch(() => {});
                    await remove(ref(db, `users/${myUid}/notifications/wallpaperRequest/${req.uid}`)).catch(() => {});
                } catch (e) { if (window.toast) toast('操作失敗：' + e.message); }
                finally {
                    btns.forEach(b => b.disabled = false);
                    delete latestWallRequests[req.uid];
                    activeWallReq = null;
                    wrOverlay.style.display = 'none';
                    showNextWallRequest();
                }
            }
            document.getElementById('wr-accept').onclick = () => answerWallRequest(true);
            document.getElementById('wr-reject').onclick = () => answerWallRequest(false);
            document.getElementById('wr-later').onclick = () => {
                if (activeWallReq) snoozedWallReq.add(activeWallReq.uid);
                activeWallReq = null;
                wrOverlay.style.display = 'none';
                showNextWallRequest();
            };

            if (typeof onAuthStateChanged === 'function' && typeof auth !== 'undefined') {
                onAuthStateChanged(auth, user => {
                    if (wallReqUnsub) { wallReqUnsub(); wallReqUnsub = null; }
                    if (wallResUnsub) { wallResUnsub(); wallResUnsub = null; }
                    latestWallRequests = {}; activeWallReq = null; snoozedWallReq.clear();
                    wrOverlay.style.display = 'none';
                    if (!user) return;
                    wallReqUnsub = onValue(ref(db, `users/${user.uid}/notifications/wallpaperRequest`), snap => {
                        latestWallRequests = snap.val() || {};
                        if (activeWallReq && !latestWallRequests[activeWallReq.uid]) { activeWallReq = null; wrOverlay.style.display = 'none'; }
                        showNextWallRequest();
                    }, () => {});
                    wallResUnsub = onValue(ref(db, `users/${user.uid}/notifications/wallpaperResult`), async snap => {
                        const results = snap.val(); if (!results) return;
                        for (const [uid, data] of Object.entries(results)) {
                            await remove(ref(db, `users/${user.uid}/notifications/wallpaperResult/${uid}`)).catch(() => {});
                            const name = (data && data.responderName) || '對方';
                            if (window.toast) toast(data && data.accepted ? `「${name}」已同意，雙方背景已套用！` : `「${name}」拒絕了套用雙方背景的請求`);
                        }
                    }, () => {});
                });
            }

            new MutationObserver(() => { panel.style.display = 'none'; watchSharedWallpaper(); })
                .observe(document.getElementById('chat-with-name'), { childList: true, characterData: true, subtree: true });
            watchSharedWallpaper();
        })();

