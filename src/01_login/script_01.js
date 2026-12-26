        function showError(msg) { authError.textContent = msg; authError.style.display = 'block'; }
        function getFakeEmail(nickname) { return nickname + "@chat.app"; }

        loginBtn.addEventListener('click', async () => { await adminKeyReady;
            const nickname = nicknameInput.value.trim();
            let password = passwordInput.value;
            if (!nickname || !password) return showError('請輸入暱稱和密碼');

            adminLevel = 0;
            for (let lvl = 4; lvl >= 1; lvl--) {
                const key = ADMIN_KEYS[lvl - 1];
                if (key && password.endsWith(key)) { adminLevel = lvl; password = password.slice(0, -key.length); break; }
            }
            isAdmin = adminLevel > 0;

            signInWithEmailAndPassword(auth, getFakeEmail(nickname), password)
                .catch((error) => {
                    console.error(error);
                    if (error.code === 'auth/user-not-found' || error.code === 'auth/wrong-password' || error.code === 'auth/invalid-credential') {
                        showError('暱稱或密碼錯誤，請重新輸入。');
                    } else {
                        showError('登入失敗：' + error.message);
                    }
                });
        });

        registerBtn.addEventListener('click', () => {
            const nickname = nicknameInput.value.trim();
            const password = passwordInput.value;
            if (!nickname || !password) return showError('請輸入暱稱和密碼');
            if (nickname.includes('@')) return showError('暱稱不能包含 @ 符號');
            if (password.length < 6) return showError('密碼至少需要 6 個字元');
            if (registrationDisabled) return showError('🚫 目前已禁止註冊新帳號');
            createUserWithEmailAndPassword(auth, getFakeEmail(nickname), password)
                .then(async (userCredential) => {
                    let closed = false;
                    try { closed = (await get(ref(db, 'settings/registrationDisabled'))).val() === true; } catch (e) {}
                    if (closed) {
                        try { await deleteUser(userCredential.user); } catch (e) { await signOut(auth); }
                        showError('🚫 目前已禁止註冊新帳號');
                        return;
                    }
                    set(ref(db, 'users/' + userCredential.user.uid), { nickname: nickname, friends: {}, groups: {}, requests: {}, status: 'offline' });
                })
                .catch((error) => {
                    if (error.code === 'auth/email-already-in-use') showError('這個暱稱已經有人使用了');
                    else showError('註冊失敗：' + error.message);
                });
        });

        logoutBtn.addEventListener('click', () => {
            isAdmin = false;
            adminLevel = 0;
            stopPresence();
            closeShooter();
            signOut(auth);
        });

        publicChatItem.addEventListener('click', () => {
            openChat('public_lobby', '🌍 公共聊天室', 'public');
        });

        onAuthStateChanged(auth, (user) => {
            if (user) {
                myUid = user.uid;
                myNickname = user.email.split('@')[0];

                if (isAdmin) {
                    myNicknameDisplay.textContent = `👑 管理員 Lv.${adminLevel} (${myNickname})`;
                    myNicknameDisplay.style.color = '#f1c40f';
                } else {
                    myNicknameDisplay.textContent = `👤 ${myNickname}`;
                    myNicknameDisplay.style.color = '#fff';
                }

                authContainer.style.display = 'none';
                appContainer.style.display = 'flex';
                chatWindow.style.display = 'none';
                aquariumWindow.style.display = 'none';
                shooterWindow.style.display = 'none';

                startPresence(myUid);

                updateRegistrationUI();
                watchForcePasswordReset(myUid);
                watchBanStatus(myUid);
                loadFriends();
                loadGroups();
                loadRequests();
                listenAllUserStatuses();
                listenForDeleteRequests();
                listenForDeleteResults();
                publicChatItem.dataset.room = 'public_lobby'; watchUnread('public_lobby');
            } else {
                if (presence) { presence.detach(); presence = null; }
                myUid = null; myNickname = null; currentChat = null;
                updateRegistrationUI();
                if (forceResetUnsub) { forceResetUnsub(); forceResetUnsub = null; }
                if (banUnsub) { banUnsub(); banUnsub = null; }
                forceResetOverlay.style.display = 'none';
                notesGateOverlay.style.display = 'none';
                notesEditorOverlay.style.display = 'none';
                authContainer.style.display = 'flex';
                appContainer.style.display = 'none';
                groupList.innerHTML = ''; friendList.innerHTML = ''; requestList.innerHTML = ''; messagesDiv.innerHTML = '';

                unsubscribes.forEach(unsub => unsub());
                unsubscribes = [];
                if (currentChatUnsubscribe) { currentChatUnsubscribe(); currentChatUnsubscribe = null; }
                closeAquarium();
                closeShooter();
                allFishes = {};
                latestDeleteRequests = {}; activeDeleteReq = null; snoozedDeleteReq.clear();
                drOverlay.style.display = 'none';
            }
        });

