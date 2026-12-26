        // ===== 管理員封禁帳號 =====
        let banUnsub = null;
        function formatBanUntil(ts) {
            const d = new Date(ts);
            return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
        }
        function watchBanStatus(uid) {
            if (banUnsub) banUnsub();
            banUnsub = onValue(ref(db, `users/${uid}/bannedUntil`), (snap) => {
                const until = snap.val();
                if (typeof until === 'number' && until > Date.now()) {
                    const days = Math.max(1, Math.ceil((until - Date.now()) / 86400000));
                    showError(`🚫 您的帳號已被管理員封禁，將於 ${formatBanUntil(until)}（約 ${days} 天後）解除封禁。`);
                    stopPresence();
                    signOut(auth);
                }
            });
        }

        function watchForcePasswordReset(uid) {
            if (forceResetUnsub) forceResetUnsub();
            forceResetUnsub = onValue(ref(db, `users/${uid}/forcePasswordReset`), (snap) => {
                if (snap.val() === true) {
                    forceResetError.textContent = '';
                    forceResetNew.value = ''; forceResetConfirm.value = '';
                    forceResetOverlay.style.display = 'flex';
                } else {
                    forceResetOverlay.style.display = 'none';
                }
            });
        }

        forceResetSubmit.addEventListener('click', async () => {
            const p1 = forceResetNew.value, p2 = forceResetConfirm.value;
            forceResetError.textContent = '';
            if (p1.length < 6) { forceResetError.textContent = '密碼至少需要 6 個字元'; return; }
            if (p1 !== p2) { forceResetError.textContent = '兩次輸入的密碼不一致'; return; }
            forceResetSubmit.disabled = true;
            try {
                await updatePassword(auth.currentUser, p1);
                await set(ref(db, `users/${myUid}/forcePasswordReset`), false);
                forceResetOverlay.style.display = 'none';
                alert('密碼已更新成功！');
            } catch (error) {
                console.error(error);
                if (error.code === 'auth/requires-recent-login') {
                    forceResetError.textContent = '這個操作需要你最近剛登入過，請登出後重新登入再試一次。';
                } else {
                    forceResetError.textContent = '更新失敗：' + error.message;
                }
            } finally {
                forceResetSubmit.disabled = false;
            }
        });

