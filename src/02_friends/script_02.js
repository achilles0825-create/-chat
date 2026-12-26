// ===== 聊天室置頂、好友分組、封鎖玩家、生日提醒 =====
        (function () {
            const st = document.createElement('style');
            st.textContent = `
.pin-btn,.tag-btn,.blk-btn{position:absolute;top:6px;background:none;border:0;font-size:14px;cursor:pointer;opacity:0;padding:2px;z-index:2}
.list-item:hover .pin-btn,.list-item:hover .tag-btn,.list-item:hover .blk-btn{opacity:.6}
.pin-btn.on{opacity:1 !important}
.pin-btn{left:6px}
.tag-btn{left:26px}
.blk-btn{left:46px}
.list-item.pinned{background:#fff8e1}
.friend-group-header{padding:6px 20px;font-size:12px;color:#999;font-weight:bold;background:#f7f7f7}
.bday-badge{margin-left:2px}
body.dark .list-item.pinned{background:#3a3420}
body.dark .friend-group-header{background:#1b2130;color:#9aa5b8}`;
            document.head.append(st);

            let myPinned = {}, myGroups = {}, myBlocked = {};
            let busy = false;

            function friendUidOf(roomId) { return roomId ? roomId.split('_').find(u => u !== myUid) : null; }
            function todayMD() { const d = new Date(); return String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }

            function ensureControls(item) {
                if (item.dataset.fxDone) return;
                item.dataset.fxDone = '1';
                const roomId = item.dataset.room;
                const pinBtn = document.createElement('button');
                pinBtn.className = 'pin-btn'; pinBtn.textContent = '📌'; pinBtn.title = '釘選到最上面';
                pinBtn.onclick = async (e) => {
                    e.stopPropagation();
                    if (!roomId || !myUid) return;
                    try {
                        if (myPinned[roomId]) await remove(ref(db, `users/${myUid}/pinned/${roomId}`));
                        else await set(ref(db, `users/${myUid}/pinned/${roomId}`), true);
                    } catch (err) { if (window.toast) toast('操作失敗：' + err.message); }
                };
                item.append(pinBtn);

                if (item.parentElement && item.parentElement.id === 'friend-list') {
                    const fUid = friendUidOf(roomId);
                    const tagBtn = document.createElement('button');
                    tagBtn.className = 'tag-btn'; tagBtn.textContent = '🏷️'; tagBtn.title = '設定好友分組';
                    tagBtn.onclick = async (e) => {
                        e.stopPropagation();
                        if (!fUid || !myUid) return;
                        const v = prompt('設定分組名稱（例如：家人、朋友、同事），留空則取消分組：', myGroups[fUid] || '');
                        if (v === null) return;
                        try {
                            if (v.trim()) await set(ref(db, `users/${myUid}/friendGroup/${fUid}`), v.trim().slice(0, 20));
                            else await remove(ref(db, `users/${myUid}/friendGroup/${fUid}`));
                        } catch (err) { if (window.toast) toast('設定失敗：' + err.message); }
                    };
                    item.append(tagBtn);

                    const blkBtn = document.createElement('button');
                    blkBtn.className = 'blk-btn'; blkBtn.textContent = '🚫'; blkBtn.title = '封鎖這位玩家';
                    blkBtn.onclick = async (e) => {
                        e.stopPropagation();
                        if (!fUid || !myUid) return;
                        const name = (allUsersData[fUid] && allUsersData[fUid].nickname) || '這位玩家';
                        if (!confirm(`確定要封鎖「${name}」嗎？封鎖後你將不會看到對方的訊息，對方也會從你的好友列表中隱藏。`)) return;
                        try { await set(ref(db, `users/${myUid}/blocked/${fUid}`), true); if (window.toast) toast('已封鎖'); } catch (err) { if (window.toast) toast('封鎖失敗：' + err.message); }
                    };
                    item.append(blkBtn);

                    if (fUid) {
                        const u = allUsersData[fUid];
                        const b = u && u.profile && u.profile.birth;
                        if (b === todayMD()) {
                            const nameEl = item.querySelector('.item-name');
                            if (nameEl) { const badge = document.createElement('span'); badge.className = 'bday-badge'; badge.textContent = '🎂'; nameEl.append(badge); }
                        }
                    }
                }
            }

            function refresh() {
                if (busy) return;
                busy = true;
                [document.getElementById('friend-list'), document.getElementById('group-list')].forEach(container => {
                    if (!container) return;
                    container.querySelectorAll(':scope > .friend-group-header').forEach(h => h.remove());
                    const items = [...container.querySelectorAll(':scope > .list-item')];
                    items.forEach(ensureControls);
                    items.forEach(item => {
                        const roomId = item.dataset.room;
                        const fUid = friendUidOf(roomId);
                        item.style.display = (fUid && myBlocked[fUid]) ? 'none' : '';
                        const pinned = roomId && myPinned[roomId];
                        item.classList.toggle('pinned', !!pinned);
                        const pb = item.querySelector('.pin-btn'); if (pb) pb.classList.toggle('on', !!pinned);
                    });
                    if (container.id === 'friend-list') {
                        items.sort((a, b) => {
                            const pa = a.dataset.room && myPinned[a.dataset.room] ? 1 : 0;
                            const pb = b.dataset.room && myPinned[b.dataset.room] ? 1 : 0;
                            if (pa !== pb) return pb - pa;
                            const ga = (friendUidOf(a.dataset.room) && myGroups[friendUidOf(a.dataset.room)]) || '';
                            const gb = (friendUidOf(b.dataset.room) && myGroups[friendUidOf(b.dataset.room)]) || '';
                            return ga.localeCompare(gb, 'zh-Hant');
                        });
                        let last;
                        items.forEach(item => {
                            const roomId = item.dataset.room;
                            const pinned = roomId && myPinned[roomId];
                            const fUid = friendUidOf(roomId);
                            const g = pinned ? '📌 已釘選' : ((fUid && myGroups[fUid]) || '未分組');
                            if (g !== last) {
                                const h = document.createElement('div'); h.className = 'friend-group-header'; h.textContent = g;
                                container.appendChild(h); last = g;
                            }
                            container.appendChild(item);
                        });
                    } else {
                        items.sort((a, b) => {
                            const pa = a.dataset.room && myPinned[a.dataset.room] ? 1 : 0;
                            const pb = b.dataset.room && myPinned[b.dataset.room] ? 1 : 0;
                            return pb - pa;
                        });
                        items.forEach(item => container.appendChild(item));
                    }
                });
                requestAnimationFrame(() => { busy = false; });
            }

            function hideBlockedMessages() {
                document.querySelectorAll('#messages .message').forEach(m => {
                    const sid = m.dataset.senderId;
                    m.style.display = (sid && myBlocked[sid]) ? 'none' : '';
                });
                document.querySelectorAll('#request-list .request-item').forEach(item => {
                    const btn = item.querySelector('.btn-accept');
                    const uid = btn && btn.dataset.uid;
                    item.style.display = (uid && myBlocked[uid]) ? 'none' : '';
                });
            }

            function checkBirthdays() {
                if (!myUid) return;
                const key = 'bday_shown_' + new Date().toISOString().slice(0, 10);
                try { if (localStorage.getItem(key)) return; } catch (e) {}
                const md = todayMD();
                const names = [];
                const fd = typeof myFriendsData !== 'undefined' ? myFriendsData : {};
                for (const fUid in fd) {
                    const u = allUsersData[fUid];
                    const b = u && u.profile && u.profile.birth;
                    if (b === md) names.push((u && u.nickname) || '朋友');
                }
                if (names.length && window.toast) {
                    toast('🎂 今天是 ' + names.join('、') + ' 的生日！要不要傳個訊息祝福一下？', 8000);
                    try { localStorage.setItem(key, '1'); } catch (e) {}
                }
            }

            new MutationObserver(refresh).observe(document.getElementById('friend-list'), { childList: true });
            new MutationObserver(refresh).observe(document.getElementById('group-list'), { childList: true });
            new MutationObserver(hideBlockedMessages).observe(document.getElementById('messages'), { childList: true });
            new MutationObserver(hideBlockedMessages).observe(document.getElementById('request-list'), { childList: true });
            setInterval(checkBirthdays, 60000);

            let unsub1 = null, unsub2 = null, unsub3 = null;
            if (typeof onAuthStateChanged === 'function' && typeof auth !== 'undefined') {
                onAuthStateChanged(auth, user => {
                    if (unsub1) { unsub1(); unsub1 = null; }
                    if (unsub2) { unsub2(); unsub2 = null; }
                    if (unsub3) { unsub3(); unsub3 = null; }
                    myPinned = {}; myGroups = {}; myBlocked = {};
                    if (!user) return;
                    unsub1 = onValue(ref(db, `users/${user.uid}/pinned`), s => { myPinned = s.val() || {}; refresh(); }, () => {});
                    unsub2 = onValue(ref(db, `users/${user.uid}/friendGroup`), s => { myGroups = s.val() || {}; refresh(); }, () => {});
                    unsub3 = onValue(ref(db, `users/${user.uid}/blocked`), s => { myBlocked = s.val() || {}; refresh(); hideBlockedMessages(); }, () => {});
                    setTimeout(checkBirthdays, 3000);

                    setTimeout(() => {
                        const bannerBtns = document.querySelector('.banner-btns');
                        if (!bannerBtns || document.getElementById('block-list-btn')) return;
                        const blockListBtn = document.createElement('button');
                        blockListBtn.id = 'block-list-btn';
                        blockListBtn.textContent = '🚫 封鎖名單';
                        blockListBtn.style.cssText = 'background:#7f8c8d;border:none;color:white;padding:5px 10px;border-radius:5px;cursor:pointer;font-size:12px';
                        bannerBtns.appendChild(blockListBtn);

                        const blockOverlay = document.createElement('div');
                        blockOverlay.id = 'block-overlay';
                        blockOverlay.style.cssText = 'display:none;position:absolute;inset:0;background:rgba(0,0,0,.5);z-index:41;justify-content:center;align-items:center';
                        blockOverlay.innerHTML = `<div style="background:#fff;border-radius:10px;padding:18px;width:90%;max-width:340px;max-height:70vh;overflow:auto">
                            <h3 style="margin-bottom:10px">🚫 已封鎖的玩家</h3>
                            <div id="block-list-body"></div>
                            <button id="block-close-btn" style="width:100%;margin-top:12px;padding:10px;border:0;border-radius:8px;background:#ccc;cursor:pointer">關閉</button>
                        </div>`;
                        (document.getElementById('app-container') || document.body).append(blockOverlay);
                        blockOverlay.querySelector('#block-close-btn').onclick = () => blockOverlay.style.display = 'none';
                        blockListBtn.onclick = () => {
                            const body = blockOverlay.querySelector('#block-list-body');
                            body.innerHTML = '';
                            const uids = Object.keys(myBlocked || {});
                            if (!uids.length) body.textContent = '目前沒有封鎖任何人';
                            uids.forEach(uid => {
                                const name = (allUsersData[uid] && allUsersData[uid].nickname) || '未知玩家';
                                const row = document.createElement('div');
                                row.style.cssText = 'display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid #eee';
                                row.textContent = name;
                                const btn = document.createElement('button');
                                btn.textContent = '解除封鎖';
                                btn.style.cssText = 'background:#16a085;color:#fff;border:0;padding:6px 10px;border-radius:6px;cursor:pointer;font-size:12px';
                                btn.onclick = async () => { try { await remove(ref(db, `users/${myUid}/blocked/${uid}`)); blockListBtn.onclick(); } catch (e) { if (window.toast) toast('解除失敗：' + e.message); } };
                                row.append(btn);
                                body.append(row);
                            });
                            blockOverlay.style.display = 'flex';
                        };
                    }, 500);
                });
            }
        })();

