        function showNextDeleteRequest() {
            if (activeDeleteReq || !myUid) return;
            for (const [requesterUid, data] of Object.entries(latestDeleteRequests)) {
                if (snoozedDeleteReq.has(requesterUid)) continue;
                const expectedRoom = myUid > requesterUid ? `${myUid}_${requesterUid}` : `${requesterUid}_${myUid}`;
                if (!data || data.roomId !== expectedRoom) {
                    remove(ref(db, `users/${myUid}/notifications/deleteRequest/${requesterUid}`)).catch(() => {});
                    continue;
                }
                activeDeleteReq = { uid: requesterUid, roomId: expectedRoom, name: data.requesterName || '對方' };
                drText.textContent = `「${activeDeleteReq.name}」想刪除你們之間的聊天紀錄，你要同意嗎？`;
                drOverlay.style.display = 'flex';
                return;
            }
        }

        async function answerDeleteRequest(accepted) {
            const req = activeDeleteReq;
            if (!req) return;
            const btns = [document.getElementById('dr-accept-btn'), document.getElementById('dr-reject-btn'), document.getElementById('dr-later-btn')];
            btns.forEach(b => b.disabled = true);
            let done = !accepted;
            try {
                if (accepted) {
                    try { await remove(ref(db, `chats/${req.roomId}`)); done = true; }
                    catch (error) { console.error(error); alert('刪除失敗，請檢查資料庫權限。'); }
                }
                await set(ref(db, `users/${req.uid}/notifications/deleteResult/${myUid}`), {
                    accepted: done && accepted, responderName: myNickname, roomId: req.roomId
                }).catch(() => {});
                await remove(ref(db, `users/${myUid}/notifications/deleteRequest/${req.uid}`)).catch(() => {});
                if (done && accepted && currentChat && currentChat.id === req.roomId) messagesDiv.innerHTML = '';
            } finally {
                btns.forEach(b => b.disabled = false);
                delete latestDeleteRequests[req.uid];
                activeDeleteReq = null;
                drOverlay.style.display = 'none';
                showNextDeleteRequest();
            }
        }
        document.getElementById('dr-accept-btn').addEventListener('click', () => answerDeleteRequest(true));
        document.getElementById('dr-reject-btn').addEventListener('click', () => answerDeleteRequest(false));
        document.getElementById('dr-later-btn').addEventListener('click', () => {
            if (activeDeleteReq) snoozedDeleteReq.add(activeDeleteReq.uid);
            activeDeleteReq = null;
            drOverlay.style.display = 'none';
            showNextDeleteRequest();
        });

        function listenForDeleteRequests() {
            const unsub = onValue(ref(db, `users/${myUid}/notifications/deleteRequest`), (snapshot) => {
                latestDeleteRequests = snapshot.val() || {};
                if (activeDeleteReq && !latestDeleteRequests[activeDeleteReq.uid]) {
                    activeDeleteReq = null;
                    drOverlay.style.display = 'none';
                }
                showNextDeleteRequest();
            });
            unsubscribes.push(unsub);
        }

        function listenForDeleteResults() {
            const unsub = onValue(ref(db, `users/${myUid}/notifications/deleteResult`), async (snapshot) => {
                const results = snapshot.val();
                if (!results) return;
                for (const [responderUid, data] of Object.entries(results)) {
                    await remove(ref(db, `users/${myUid}/notifications/deleteResult/${responderUid}`)).catch(() => {});
                    pendingDeleteRooms.delete(data && data.roomId);
                    const name = (data && data.responderName) || '對方';
                    if (data && data.accepted) {
                        if (currentChat && currentChat.id === data.roomId) messagesDiv.innerHTML = '';
                        alert(`「${name}」已同意，聊天紀錄已刪除。`);
                    } else {
                        alert(`「${name}」拒絕了刪除聊天紀錄的請求。`);
                    }
                }
            });
            unsubscribes.push(unsub);
        }

        backBtn.addEventListener('click', () => {
            chatWindow.style.display = 'none';
            currentChat = null;
            currentGroupInfo = null;
            inviteGroupMemberBtn.style.display = 'none';
            clearChatBtn.style.display = 'none';
            if (currentChatUnsubscribe) { currentChatUnsubscribe(); currentChatUnsubscribe = null; }
        });

        function openChat(roomId, roomName, type) {
            currentChat = { id: roomId, name: roomName, type: type };
            closeSearch(); emojiPanel.style.display = 'none';
            chatWithName.textContent = roomName;
            chatWindow.style.display = 'flex';
            messagesDiv.innerHTML = '';
            currentGroupInfo = null;

            if (type === 'friend') {
                const uids = roomId.split('_');
                currentChat.otherUid = uids[0] === myUid ? uids[1] : uids[0];
                clearChatBtn.style.display = 'block';
                clearChatBtn.innerText = '🗑️ 刪除紀錄';
                inviteGroupMemberBtn.style.display = 'none';
            } else if (type === 'public') {
                inviteGroupMemberBtn.style.display = 'none';
                if (isAdmin) {
                    clearChatBtn.style.display = 'block';
                    clearChatBtn.innerText = '🗑️ 清空紀錄';
                } else {
                    clearChatBtn.style.display = 'none';
                }
            } else if (type === 'group') {
                clearChatBtn.style.display = 'none';
                get(ref(db, `chats/${roomId}/info`)).then((snapshot) => {
                    if (snapshot.exists()) {
                        currentGroupInfo = snapshot.val();
                        if (currentGroupInfo.creatorId === myUid || isAdmin) {
                            inviteGroupMemberBtn.style.display = 'block';
                        } else {
                            inviteGroupMemberBtn.style.display = 'none';
                        }
                    }
                });
            } else {
                clearChatBtn.style.display = 'none';
                inviteGroupMemberBtn.style.display = 'none';
            }

            if (currentChatUnsubscribe) currentChatUnsubscribe();

            const chatRef = ref(db, `chats/${roomId}/messages`);
            const unsubAdded = onChildAdded(query(chatRef, limitToLast(50)), (snapshot) => { displayMessage(snapshot.key, snapshot.val()); });
            const unsubChanged = onChildChanged(chatRef, (snapshot) => {
                const el = document.getElementById(`msg-${snapshot.key}`); if (!el) return;
                const ph = document.createElement('div'); el.replaceWith(ph);
                displayMessage(snapshot.key, snapshot.val());
                const n = document.getElementById(`msg-${snapshot.key}`); if (n) ph.replaceWith(n); else ph.remove();
            });
            const unsubRemoved = onChildRemoved(chatRef, (snapshot) => {
                const el = document.getElementById(`msg-${snapshot.key}`);
                if (el) el.remove();
            });
            const unsubTyping = watchTyping(roomId);
            const unsubRead = watchRead(roomId); markRead();
            unread[roomId] = 0; applyBadges(); clearReply();
            currentChatUnsubscribe = () => { unsubAdded(); unsubChanged(); unsubRemoved(); unsubTyping(); unsubRead(); };
        }

        sendBtn.addEventListener('click', sendMessage);
        messageInput.addEventListener('keypress', (e) => { if (e.key === 'Enter') sendMessage(); });

        fileBtn.addEventListener('click', () => fileInput.click());
        fileInput.addEventListener('change', async (e) => {
            const file0 = e.target.files[0]; const file = file0 ? await compressImage(file0) : null;
            if (!file || !currentChat) return;
            if (isMuted() || (lobbyLocked && !isAdmin && currentChat.type === 'public')) { fileInput.value = ''; toast('目前無法傳送檔案'); return; }
            let type = 'file';
            if (file.type.startsWith('image/')) type = 'image';
            else if (file.type.startsWith('video/')) type = 'video';

            const loadingId = 'loading-' + Date.now();
            const loadingDiv = document.createElement('div');
            loadingDiv.className = 'message me';
            loadingDiv.id = loadingId;
            loadingDiv.innerHTML = `<div class="bubble" style="background:#ddd; color:#555;">正在上傳...</div>`;
            messagesDiv.appendChild(loadingDiv);
            messagesDiv.scrollTop = messagesDiv.scrollHeight;

            try {
                const storagePath = `chats/${currentChat.id}/${Date.now()}_${file.name}`;
                const fileRef = storageRef(storage, storagePath);
                await uploadBytes(fileRef, file);
                const downloadURL = await getDownloadURL(fileRef);

                await push(ref(db, `chats/${currentChat.id}/messages`), {
                    type: type, url: downloadURL, fileName: file.name, senderId: myUid, senderName: myNickname, timestamp: serverTimestamp()
                });
                set(ref(db, `chats/${currentChat.id}/lastMsg`), { s: myUid, ts: Date.now() }).catch(() => {}); loadingDiv.remove(); fileInput.value = '';
            } catch (error) {
                console.error(error);
                let ok = false;
                if (type === 'image') {
                    try {
                        const small = await compressImage(file, 900, 0.6);
                        if (small.size < 700000) {
                            const dataUrl = await new Promise((res, rej) => { const rd = new FileReader(); rd.onload = () => res(rd.result); rd.onerror = rej; rd.readAsDataURL(small); });
                            await push(ref(db, `chats/${currentChat.id}/messages`), { type: 'image', url: dataUrl, fileName: file.name, senderId: myUid, senderName: myNickname, timestamp: serverTimestamp() });
                            set(ref(db, `chats/${currentChat.id}/lastMsg`), { s: myUid, ts: Date.now() }).catch(() => {});
                            ok = true;
                        }
                    } catch (e2) { console.error(e2); }
                }
                if (!ok) alert('上傳失敗：' + (error.code || error.message) + '（請檢查 Firebase Storage 是否已啟用、規則是否允許登入者上傳）');
                loadingDiv.remove(); fileInput.value = '';
            }
        });

        function displayMessage(id, data) {
            if (document.getElementById(`msg-${id}`)) return;
            const isMe = data.senderId === myUid;
            const wrapper = document.createElement('div');
            wrapper.className = `message ${isMe ? 'me' : 'other'}`;
            wrapper.id = `msg-${id}`;
            wrapper.dataset.senderId = data.senderId;
            wrapper.dataset.ts = data.timestamp || '';
            wrapper.dataset.search = ((data.text || '') + ' ' + (data.fileName || '') + ' ' + (data.senderName || '')).toLowerCase();

            if (isAdmin) {
                const delBtn = document.createElement('button');
                delBtn.className = 'delete-btn';
                delBtn.innerHTML = '✕';
                delBtn.title = '管理員刪除訊息';
                delBtn.addEventListener('click', async (e) => {
                    e.stopPropagation();
                    if (!(await confirmAdminPassword(2, '刪除玩家訊息'))) return;
                    if (confirm('管理員權限：確定要刪除這則訊息嗎？')) {
                        remove(ref(db, `chats/${currentChat.id}/messages/${id}`));
                        wrapper.remove();
                    }
                });
                wrapper.appendChild(delBtn);
            }

            if (!isMe && currentChat.type === 'group' && currentGroupInfo && (currentGroupInfo.creatorId === myUid || isAdmin)) {
                const kickBtn = document.createElement('button');
                kickBtn.className = 'kick-btn';
                kickBtn.innerHTML = '🚫';
                kickBtn.title = '將此人踢出群組';
                kickBtn.addEventListener('click', async (e) => {
                    e.stopPropagation();
                    if (currentGroupInfo.creatorId !== myUid && isAdmin) {
                        if (!(await confirmAdminPassword(2, '以管理員身份踢出群組成員'))) return;
                    }
                    if (confirm(`確定要將「${data.senderName}」踢出群組嗎？`)) {
                        if (confirm(`⚠️ 再次確認：踢出後該成員將無法再看到此群組，且需要重新邀請。確定嗎？`)) {
                            try {
                                await remove(ref(db, `chats/${currentChat.id}/info/members/${data.senderId}`));
                                await remove(ref(db, `users/${data.senderId}/groups/${currentChat.id}`));
                                alert(`已將 ${data.senderName} 踢出群組。`);
                            } catch (error) {
                                alert('踢出失敗，請檢查權限。');
                            }
                        }
                    }
                });
                wrapper.appendChild(kickBtn);
            }

            const bubble = document.createElement('div');
            bubble.className = 'bubble';

            if (!isMe && (currentChat.type === 'group' || currentChat.type === 'public') && data.senderName) {
                const nameDiv = document.createElement('div');
                nameDiv.className = 'sender-info';
                const statusIcon = getStatusIcon(data.senderId);
                nameDiv.innerHTML = `<span>${esc(data.senderName)}</span> <span class="sender-status-text">${statusIcon}</span>`;
                wrapper.appendChild(nameDiv);
            }

            if (data.type === 'image') {
                const img = document.createElement('img');
                img.src = data.url;
                img.onclick = () => window.open(data.url, '_blank');
                bubble.appendChild(img);
            } else if (data.type === 'video') {
                const video = document.createElement('video');
                video.src = data.url; video.controls = true;
                bubble.appendChild(video);
            } else if (data.type === 'sticker' && !data.recalled) {
                bubble.classList.add('sticker');
                if (/^data:image\/(png|jpeg|webp|gif);base64,/.test(data.url || '')) {
                    const img = document.createElement('img');
                    img.src = data.url; img.alt = '貼圖';
                    img.dataset.dl = '1'; // 貼圖不顯示「下載圖片」按鈕
                    bubble.appendChild(img);
                } else bubble.textContent = data.text; // 以前傳過的表情貼圖
            } else if (data.type === 'audio' && !data.recalled) {
                const au = document.createElement('audio');
                au.src = data.url; au.controls = true; au.preload = 'metadata';
                bubble.appendChild(au);
                if (data.duration) { const d = document.createElement('div'); d.className = 'time'; d.textContent = '🎤 ' + data.duration + ' 秒'; bubble.appendChild(d); }
            } else if (data.type === 'file') {
                const a = document.createElement('a');
                a.href = data.url; a.target = '_blank'; a.className = 'file-link';
                a.textContent = `📄 ${data.fileName}`;
                bubble.appendChild(a);
            } else {
                bubble.appendChild(linkify(data.text));
            }

            const time = document.createElement('div');
            time.className = 'time';
            if (data.timestamp) {
                const date = new Date(data.timestamp);
                time.textContent = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            }

            decorate(wrapper, bubble, id, data);
            const row = document.createElement('div'); row.className = 'msg-row';
            if (!isMe) {
                const av = document.createElement('div'); av.className = 'avatar msg-av';
                setAvatar(av, data.senderId, data.senderName || (currentChat && currentChat.name));
                row.appendChild(av);
            }
            row.appendChild(bubble);
            wrapper.appendChild(row);
            wrapper.appendChild(time);
            if (isMe && currentChat.type === 'friend') {
                const rc = document.createElement('div'); rc.className = 'receipt';
                setReceipt(rc, data.timestamp); wrapper.appendChild(rc);
            }
            addReactions(wrapper, id, data);
            if (currentChat.type === 'public' && data.senderId) {
                const seen = document.createElement('div');
                seen.className = 'last-seen-line';
                seen.textContent = statusText(data.senderId);
                wrapper.appendChild(seen);
            }
            messagesDiv.appendChild(wrapper);
            messagesDiv.scrollTop = messagesDiv.scrollHeight;
            if (searchQ) applySearch(false);
            if (!isMe) markRead();
            ensureOlder();
        }

        // ---------- 日期分隔線 ----------
        function dayLabel(d) {
            const now = new Date();
            const diff = Math.round((new Date(now).setHours(0,0,0,0) - new Date(d).setHours(0,0,0,0)) / 86400000);
            if (diff === 0) return '今天';
            if (diff === 1) return '昨天';
            const year = d.getFullYear() === now.getFullYear() ? '' : `${d.getFullYear()}年`;
            return `${year}${d.getMonth() + 1}月${d.getDate()}日（${'日一二三四五六'[d.getDay()]}）`;
        }
        const dateObserver = new MutationObserver(refreshDates);
        function refreshDates() {
            dateObserver.disconnect(); // 避免自己觸發自己
            const atBottom = messagesDiv.scrollHeight - messagesDiv.scrollTop - messagesDiv.clientHeight < 80;
            messagesDiv.querySelectorAll('.date-sep').forEach(e => e.remove());
            let last = '';
            messagesDiv.querySelectorAll('.message').forEach(m => {
                const ts = Number(m.dataset.ts);
                if (!ts) return;
                const d = new Date(ts);
                if (d.toDateString() === last) return;
                last = d.toDateString();
                const sep = document.createElement('div');
                sep.className = 'date-sep';
                sep.textContent = dayLabel(d);
                sep.style.cssText = 'align-self:center;flex-shrink:0;background:#0003;color:#fff;border-radius:12px;padding:3px 12px;font-size:13px';
                m.before(sep);
            });
            if (atBottom) messagesDiv.scrollTop = messagesDiv.scrollHeight;
            dateObserver.observe(messagesDiv, { childList: true });
        }
        dateObserver.observe(messagesDiv, { childList: true });

        function updateMessagesStatusUI() {
            const messages = messagesDiv.querySelectorAll('.message');
            messages.forEach(msg => {
                const senderId = msg.dataset.senderId;
                if (!senderId) return;
                const statusSpan = msg.querySelector('.sender-status-text');
                if (statusSpan) statusSpan.textContent = getStatusIcon(senderId);
                const seenLine = msg.querySelector('.last-seen-line');
                if (seenLine) seenLine.textContent = statusText(senderId);
            });
        }

