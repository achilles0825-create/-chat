        // ===== 管理員：帳號管理獨立區域 =====
        function renderAdminAccounts() {
            adminAccountsList.innerHTML = '';
            const users = allUsersData || {};
            const entries = Object.entries(users).filter(([uid]) => uid !== myUid);
            adminAccountsCount.textContent = `(總人數: ${entries.length})`;

            if (entries.length === 0) {
                adminAccountsList.innerHTML = '<div style="text-align:center; padding:20px; color:#888;">目前沒有其他玩家</div>';
                return;
            }

            for (const [uid, userData] of entries) {
                const safeName = userData.nickname || "未知玩家";
                const isOnline = userStatuses[uid] === 'online';
                const bannedUntil = userData.bannedUntil;
                const isBanned = typeof bannedUntil === 'number' && bannedUntil > Date.now();

                const div = document.createElement('div');
                div.className = 'find-list-item';
                div.id = `admin-user-${uid}`;
                div.style.flexDirection = 'column';
                div.style.alignItems = 'stretch';
                div.innerHTML = `
                    <div class="info">
                        <div class="avatar-wrapper">
                            <div class="avatar" style="background:#8e44ad;">${esc(safeName.charAt(0).toUpperCase())}</div>
                            <div class="status-dot ${isOnline ? 'online' : 'offline'}"></div>
                        </div>
                        <div>
                            <div class="item-name">${esc(safeName)}</div>
                            <div class="item-status">${esc(statusText(uid))}</div>
                            <div style="font-size:11px; color:#e74c3c; margin-top:2px;">🔑 帳號: ${esc(safeName)}@chat.app</div>
                            ${isBanned ? `<div class="admin-ban-status">🚫 封禁中，至 ${esc(formatBanUntil(bannedUntil))}</div>` : ''}
                        </div>
                    </div>
                    <div class="find-btn-group" style="margin-top:8px; flex-wrap:wrap;">
                        <button class="admin-delete-btn" data-uid="${esc(uid)}" data-name="${esc(safeName)}">🗑️ 刪除</button>
                        <button class="admin-resetpw-btn" data-uid="${esc(uid)}" data-name="${esc(safeName)}">🔑 強制改密碼</button>
                    </div>
                    <div class="find-btn-group" style="margin-top:6px; flex-wrap:wrap;">
                        <select class="admin-ban-select" data-uid="${esc(uid)}">
                            <option value="1">封禁 1 天</option>
                            <option value="3">封禁 3 天</option>
                            <option value="5">封禁 5 天</option>
                            <option value="7">封禁 7 天</option>
                            <option value="10">封禁 10 天</option>
                            <option value="20">封禁 20 天</option>
                            <option value="30">封禁 30 天</option>
                        </select>
                        <button class="admin-ban-btn" data-uid="${esc(uid)}" data-name="${esc(safeName)}">🚫 封禁</button>
                        ${isBanned ? `<button class="admin-unban-btn" data-uid="${esc(uid)}" data-name="${esc(safeName)}">✅ 解除封禁</button>` : ''}
                    </div>
                `;
                const oddsNow = typeof userData.casinoOdds === 'number' ? userData.casinoOdds : null;
                const oddsRow = document.createElement('div');
                oddsRow.className = 'find-btn-group';
                oddsRow.style.cssText = 'margin-top:6px; flex-wrap:wrap; align-items:center;';
                oddsRow.innerHTML = `
                    <span style="font-size:12px;">🎰 賭博勝率</span>
                    <input type="number" class="admin-odds-input" min="0" max="100" step="1" placeholder="正常" value="${oddsNow === null ? '' : oddsNow}" style="width:70px; padding:6px; border:1px solid #ccc; border-radius:5px; margin:0;">
                    <span style="font-size:12px;">%</span>
                    <button class="admin-odds-save">設定</button>
                    <button class="admin-odds-clear" style="background:#7f8c8d;">恢復正常</button>
                    ${oddsNow !== null ? `<div class="admin-ban-status" style="width:100%; color:#8e44ad;">🎰 目前勝率固定 ${oddsNow}%</div>` : ''}
                `;
                gate(oddsRow.querySelector('.admin-odds-save'), 3);
                gate(oddsRow.querySelector('.admin-odds-clear'), 3);
                oddsRow.querySelector('.admin-odds-save').addEventListener('click', async () => {
                    if (!(await confirmAdminPassword(3, '設定玩家勝率'))) return;
                    const raw = oddsRow.querySelector('.admin-odds-input').value.trim();
                    const val = Number(raw);
                    if (raw === '' || !Number.isFinite(val) || val < 0 || val > 100) { alert('請輸入 0～100 的勝率'); return; }
                    try {
                        await update(ref(db, `users/${uid}`), { casinoOdds: val });
                        alert(`已將「${safeName}」的賭博勝率設為 ${val}%`);
                        renderAdminAccounts();
                    } catch (error) { alert(`設定失敗：\n${error.message}\n\n請確認 Firebase 資料庫規則是否已允許管理員寫入。`); }
                });
                oddsRow.querySelector('.admin-odds-clear').addEventListener('click', async () => {
                    if (!(await confirmAdminPassword(3, '恢復玩家勝率'))) return;
                    try {
                        await update(ref(db, `users/${uid}`), { casinoOdds: null });
                        alert(`已恢復「${safeName}」的正常機率`);
                        renderAdminAccounts();
                    } catch (error) { alert(`設定失敗：\n${error.message}`); }
                });
                div.appendChild(oddsRow);
                adminAccountsList.appendChild(div);
            }

            adminAccountsList.querySelectorAll('.admin-delete-btn').forEach(btn => {
                gate(btn, 4);
                btn.addEventListener('click', async (e) => {
                    if (!(await confirmAdminPassword(4, '刪除玩家帳號'))) return;
                    const targetUid = e.target.dataset.uid;
                    const targetName = e.target.dataset.name;

                    if (!confirm(`⚠️ 管理員權限：確定要徹底刪除玩家「${targetName}」嗎？此操作無法復原！`)) return;

                    try {
                        await remove(ref(db, `users/${targetUid}`));
                        await remove(ref(db, `aquarium/fishes/${targetUid}`));
                        await remove(ref(db, `shooter/saves/${targetUid}`));
                        alert(`已成功刪除玩家「${targetName}」`);

                        const row = document.getElementById(`admin-user-${targetUid}`);
                        if (row) row.remove();
                        adminAccountsCount.textContent = `(總人數: ${adminAccountsList.querySelectorAll('.find-list-item').length})`;
                    } catch (error) {
                        console.error(error);
                        alert(`刪除失敗：\n${error.message}\n\n請確認 Firebase 資料庫規則是否已允許管理員寫入。`);
                    }
                });
            });

            adminAccountsList.querySelectorAll('.admin-resetpw-btn').forEach(btn => {
                gate(btn, 4);
                btn.addEventListener('click', async (e) => {
                    if (!(await confirmAdminPassword(4, '強制玩家重設密碼'))) return;
                    const targetUid = e.target.dataset.uid;
                    const targetName = e.target.dataset.name;

                    if (!confirm(`⚠️ 管理員權限：要求玩家「${targetName}」下次登入後必須重設新密碼，確定嗎？`)) return;

                    try {
                        await set(ref(db, `users/${targetUid}/forcePasswordReset`), true);
                        alert(`已設定「${targetName}」下次登入需重設密碼。\n（如果對方現在正在線上，畫面會立刻跳出重設密碼視窗）`);
                    } catch (error) {
                        console.error(error);
                        alert(`設定失敗：\n${error.message}\n\n請確認 Firebase 資料庫規則是否已允許管理員寫入。`);
                    }
                });
            });

            adminAccountsList.querySelectorAll('.admin-ban-btn').forEach(btn => {
                gate(btn, 4);
                btn.addEventListener('click', async (e) => {
                    if (!(await confirmAdminPassword(4, '封禁玩家'))) return;
                    const targetUid = e.target.dataset.uid;
                    const targetName = e.target.dataset.name;
                    const row = document.getElementById(`admin-user-${targetUid}`);
                    const select = row ? row.querySelector('.admin-ban-select') : null;
                    const days = parseInt((select && select.value) || '1', 10);

                    if (!confirm(`⚠️ 管理員權限：確定要封禁玩家「${targetName}」 ${days} 天嗎？\n（如果對方現在正在線上，會立刻被登出）`)) return;

                    const until = Date.now() + days * 86400000;
                    try {
                        await update(ref(db, `users/${targetUid}`), { bannedUntil: until, banDays: days });
                        alert(`已封禁「${targetName}」 ${days} 天，至 ${formatBanUntil(until)}。`);
                        renderAdminAccounts();
                    } catch (error) {
                        console.error(error);
                        alert(`封禁失敗：\n${error.message}\n\n請確認 Firebase 資料庫規則是否已允許管理員寫入。`);
                    }
                });
            });

            adminAccountsList.querySelectorAll('.admin-unban-btn').forEach(btn => {
                gate(btn, 4);
                btn.addEventListener('click', async (e) => {
                    if (!(await confirmAdminPassword(4, '解除封禁玩家'))) return;
                    const targetUid = e.target.dataset.uid;
                    const targetName = e.target.dataset.name;

                    if (!confirm(`確定要解除「${targetName}」的封禁嗎？`)) return;

                    try {
                        await update(ref(db, `users/${targetUid}`), { bannedUntil: null, banDays: null });
                        alert(`已解除「${targetName}」的封禁。`);
                        renderAdminAccounts();
                    } catch (error) {
                        console.error(error);
                        alert(`解除失敗：\n${error.message}\n\n請確認 Firebase 資料庫規則是否已允許管理員寫入。`);
                    }
                });
            });
        }

        adminAccountsBtn.addEventListener('click', () => {
            if (!isAdmin) return;
            if (!lvlOK(3)) { alert('🔒 帳號管理功能需要 Lv.3 以上管理員權限'); return; }
            adminGatePassword.value = '';
            adminGateError.textContent = '';
            adminGateOverlay.style.display = 'flex';
            adminGatePassword.focus();
        });
        cancelAdminAccountsBtn.addEventListener('click', () => adminAccountsModalOverlay.style.display = 'none');

        function tryOpenAdminAccounts() {
            if (ADMIN_KEYS.includes(adminGatePassword.value) && adminGatePassword.value) {
                adminGateOverlay.style.display = 'none';
                renderAdminAccounts();
                adminAccountsModalOverlay.style.display = 'flex';
            } else {
                adminGateError.textContent = '密碼錯誤，請再試一次。';
            }
        }
        adminGateSubmit.addEventListener('click', tryOpenAdminAccounts);
        adminGatePassword.addEventListener('keydown', (e) => { if (e.key === 'Enter') tryOpenAdminAccounts(); });
        adminGateCancel.addEventListener('click', () => adminGateOverlay.style.display = 'none');

        findFriendBtn.addEventListener('click', () => {
            findFriendList.innerHTML = '';
            let hasUsers = false;

            const users = allUsersData || {};
            const totalPlayers = Object.keys(users).length;
            totalPlayerCount.textContent = `(總人數: ${totalPlayers})`;

            for (const [uid, userData] of Object.entries(users)) {
                if (uid === myUid) continue;
                hasUsers = true;

                const safeName = userData.nickname || "未知玩家";
                const isAlreadyFriend = myFriendsData[uid] ? true : false;
                const isOnline = userStatuses[uid] === 'online';

                const div = document.createElement('div');
                div.className = 'find-list-item';
                div.id = `find-user-${uid}`;
                div.innerHTML = `
                    <div class="info">
                        <div class="avatar-wrapper">
                            <div class="avatar">${esc(safeName.charAt(0).toUpperCase())}</div>
                            <div class="status-dot ${isOnline ? 'online' : 'offline'}"></div>
                        </div>
                        <div>
                            <div class="item-name">${esc(safeName)}</div>
                            <div class="item-status">${esc(statusText(uid))}</div>
                        </div>
                    </div>
                    <div class="find-btn-group">
                        <button class="add-this-friend-btn" data-uid="${esc(uid)}" data-name="${esc(safeName)}" ${isAlreadyFriend ? 'disabled' : ''}>
                            ${isAlreadyFriend ? '✅ 已加' : '➕ 加好友'}
                        </button>
                    </div>
                `;
                findFriendList.appendChild(div);
            }

            if (!hasUsers) {
                findFriendList.innerHTML = '<div style="text-align:center; padding:20px; color:#888;">目前沒有其他玩家</div>';
            }

            document.querySelectorAll('.add-this-friend-btn').forEach(btn => {
                btn.addEventListener('click', async (e) => {
                    const targetUid = e.target.dataset.uid;
                    const targetName = e.target.dataset.name;
                    try {
                        await set(ref(db, `users/${targetUid}/requests/${myUid}`), myNickname);
                        alert(`已送出邀請給 ${targetName}！`);
                        e.target.textContent = '⏳ 已送出';
                        e.target.disabled = true;
                    } catch (error) {
                        alert('送出失敗');
                    }
                });
            });

            findFriendModalOverlay.style.display = 'flex';
        });

        cancelFindBtn.addEventListener('click', () => findFriendModalOverlay.style.display = 'none');

