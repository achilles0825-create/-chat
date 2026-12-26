        // ===== 敏感字過濾（顯示端自動隱藏，並記錄給管理員檢視）=====
        (function () {
            let bannedWords = [];
            function containsBanned(text) {
                if (!text || !bannedWords.length) return null;
                const low = text.toLowerCase();
                return bannedWords.find(w => w && low.includes(w)) || null;
            }
            function scanOne(m) {
                if (m.dataset.modChecked) return;
                const search = m.dataset.search || '';
                const hit = containsBanned(search);
                if (!hit) { m.dataset.modChecked = '1'; return; }
                m.dataset.modChecked = '1';
                const bubble = m.querySelector('.bubble');
                if (!bubble) return;
                bubble.dataset.origHtml = bubble.innerHTML;
                bubble.innerHTML = '';
                const warn = document.createElement('span');
                warn.textContent = '⚠️ 此訊息包含不當字詞，已自動隱藏（點一下查看）';
                warn.style.cssText = 'font-style:italic;opacity:.75;cursor:pointer;font-size:13px';
                let shown = false;
                warn.onclick = () => {
                    shown = !shown;
                    bubble.innerHTML = shown ? bubble.dataset.origHtml : '';
                    if (!shown) bubble.appendChild(warn);
                };
                bubble.appendChild(warn);
                if (typeof isAdmin !== 'undefined' && isAdmin && typeof currentChat !== 'undefined' && currentChat) {
                    const msgId = m.id && m.id.startsWith('msg-') ? m.id.slice(4) : null;
                    if (msgId) set(ref(db, `moderation/flagged/${currentChat.id.replace(/[.#$\[\]]/g, '_')}_${msgId}`), {
                        roomId: currentChat.id, msgId, text: search.slice(0, 300), at: Date.now()
                    }).catch(() => {});
                }
            }
            new MutationObserver(muts => {
                muts.forEach(mu => mu.addedNodes.forEach(n => { if (n.nodeType === 1 && n.classList && n.classList.contains('message')) scanOne(n); }));
            }).observe(document.getElementById('messages'), { childList: true });

            onValue(ref(db, 'settings/bannedWords'), snap => {
                const v = snap.val();
                bannedWords = Array.isArray(v) ? v.filter(w => typeof w === 'string' && w.trim()).map(w => w.trim().toLowerCase()) : [];
            }, () => {});

            if (typeof onAuthStateChanged === 'function' && typeof auth !== 'undefined') {
                onAuthStateChanged(auth, user => {
                    if (!user) return;
                    setTimeout(() => {
                        const bannerBtns = document.querySelector('.banner-btns');
                        if (!bannerBtns || !(typeof isAdmin !== 'undefined' && isAdmin) || document.getElementById('flag-list-btn')) return;
                        const flagListBtn = document.createElement('button');
                        flagListBtn.id = 'flag-list-btn';
                        flagListBtn.textContent = '⚠️ 違規訊息';
                        flagListBtn.style.cssText = 'background:#c0392b;border:none;color:white;padding:5px 10px;border-radius:5px;cursor:pointer;font-size:12px';
                        bannerBtns.appendChild(flagListBtn);

                        const flagOverlay = document.createElement('div');
                        flagOverlay.id = 'flag-overlay';
                        flagOverlay.style.cssText = 'display:none;position:absolute;inset:0;background:rgba(0,0,0,.5);z-index:41;justify-content:center;align-items:center';
                        flagOverlay.innerHTML = `<div style="background:#fff;border-radius:10px;padding:18px;width:90%;max-width:380px;max-height:70vh;overflow:auto">
                            <h3 style="margin-bottom:10px">⚠️ 被過濾的違規訊息（最近 50 筆）</h3>
                            <div id="flag-list-body" style="font-size:13px"></div>
                            <button id="flag-close-btn" style="width:100%;margin-top:12px;padding:10px;border:0;border-radius:8px;background:#ccc;cursor:pointer">關閉</button>
                        </div>`;
                        (document.getElementById('app-container') || document.body).append(flagOverlay);
                        flagOverlay.querySelector('#flag-close-btn').onclick = () => flagOverlay.style.display = 'none';
                        flagListBtn.onclick = async () => {
                            const body = flagOverlay.querySelector('#flag-list-body');
                            body.textContent = '載入中…';
                            flagOverlay.style.display = 'flex';
                            try {
                                const snap = await get(ref(db, 'moderation/flagged'));
                                const data = snap.val() || {};
                                const entries = Object.entries(data).sort((a, b) => (b[1].at || 0) - (a[1].at || 0)).slice(0, 50);
                                body.innerHTML = '';
                                if (!entries.length) { body.textContent = '目前沒有被過濾的訊息'; return; }
                                entries.forEach(([key, d]) => {
                                    const row = document.createElement('div');
                                    row.style.cssText = 'padding:6px 0;border-bottom:1px solid #eee;word-break:break-all';
                                    row.textContent = `[房間:${d.roomId || '?'}] ${d.text || ''}`;
                                    body.append(row);
                                });
                            } catch (e) { body.textContent = '讀取失敗：' + e.message; }
                        };
                    }, 500);
                });
            }
        })();

