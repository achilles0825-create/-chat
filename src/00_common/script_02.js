        // ===== 上線狀態同步 =====
        let presence = null;

        function startPresence(uid) {
            if (presence) presence.detach();
            const statusRef = ref(db, `users/${uid}/status`);
            const lastSeenRef = ref(db, `users/${uid}/lastSeen`);
            let connected = false;

            const goOnline = async () => {
                if (!connected || !presence || presence.uid !== uid) return;
                try {
                    // 先登記「斷線時要做什麼」，再寫上線；每次重新連線都要重新登記
                    await onDisconnect(statusRef).set('offline');
                    await onDisconnect(lastSeenRef).set(serverTimestamp());
                    if (presence && presence.uid === uid) await set(statusRef, 'online');
                } catch (e) { console.warn('上線狀態同步失敗', e); }
            };
            const onWake = () => { if (document.visibilityState === 'visible') goOnline(); };
            const offs = [];
            presence = {
                uid, statusRef, lastSeenRef,
                detach() {
                    offs.forEach(off => off());
                    document.removeEventListener('visibilitychange', onWake);
                    window.removeEventListener('pageshow', onWake);
                    window.removeEventListener('online', onWake);
                }
            };
            offs.push(onValue(ref(db, '.info/connected'), snap => {
                connected = snap.val() === true;
                goOnline();
            }));
            // 其他分頁或裝置關閉時會把狀態寫成離線；只要這裡還開著就改回上線
            offs.push(onValue(statusRef, snap => { if (snap.val() === 'offline') goOnline(); }));
            document.addEventListener('visibilitychange', onWake);
            window.addEventListener('pageshow', onWake);
            window.addEventListener('online', onWake);
        }

        // 主動登出：要在 signOut 之前呼叫，否則沒有權限寫入
        function stopPresence() {
            if (!presence) return;
            const { statusRef, lastSeenRef, detach } = presence;
            detach();
            presence = null;
            onDisconnect(statusRef).cancel().catch(() => {});
            onDisconnect(lastSeenRef).cancel().catch(() => {});
            set(statusRef, 'offline').catch(() => {});
            set(lastSeenRef, serverTimestamp()).catch(() => {});
        }

        function listenAllUserStatuses() {
            const unsub = onValue(ref(db, 'users'), (snapshot) => {
                userStatuses = {};
                allUsersData = snapshot.val() || {};
                if (allUsersData) {
                    for (const uid in allUsersData) {
                        userStatuses[uid] = allUsersData[uid].status || 'offline';
                    }
                }
                updateFriendListUI();
                updateMessagesStatusUI();
            });
            unsubscribes.push(unsub);
        }

        function getStatusIcon(uid) {
            return userStatuses[uid] === 'online' ? '🟢' : '⚪';
        }

        function formatLastSeen(uid) {
            const ts = Number(allUsersData[uid] && allUsersData[uid].lastSeen);
            if (!ts) return '最後上線：未知';
            const diff = Math.max(0, Date.now() - ts);
            const min = Math.floor(diff / 60000);
            if (min < 1) return '最後上線：剛剛';
            if (min < 60) return `最後上線：${min} 分鐘前`;
            const hr = Math.floor(min / 60);
            if (hr < 24) return `最後上線：${hr} 小時前`;
            const day = Math.floor(hr / 24);
            if (day < 7) return `最後上線：${day} 天前`;
            const d = new Date(ts);
            return `最後上線：${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`;
        }
        function statusText(uid) {
            return userStatuses[uid] === 'online' ? '🟢 上線中' : '⚪ 離線・' + formatLastSeen(uid);
        }
        setInterval(() => { if (myUid) { updateFriendListUI(); updateMessagesStatusUI(); } }, 60000);

