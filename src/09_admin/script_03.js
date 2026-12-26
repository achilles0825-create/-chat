        // ===== 管理員工具箱：公告 / 禁言 / 金幣 / 統計 =====
        function isMuted() {
            const t = Number(allUsersData[myUid] && allUsersData[myUid].mutedUntil) || 0;
            if (t <= Date.now()) return false;
            toast('🔇 你被禁言中，至 ' + formatBanUntil(t));
            return true;
        }
        const annBar = document.createElement('div');
        annBar.style.cssText = 'display:none;background:#c0392b;color:#fff;padding:10px 16px;text-align:center;font-weight:bold;white-space:pre-wrap';
        document.querySelector('.top-sticky').append(annBar);
        let annUnsub = null;

        const toolBtn = document.createElement('button');
        toolBtn.textContent = '🧰 管理工具';
        toolBtn.style.cssText = 'display:none;background:#2c3e50;border:0;color:#fff;cursor:pointer';
        document.querySelector('.banner-btns').append(toolBtn);

        const toolBox = document.createElement('div');
        toolBox.style.cssText = 'display:none;position:fixed;inset:0;background:#0009;z-index:200;align-items:center;justify-content:center';
        toolBox.innerHTML = '<div style="background:#fff;color:#222;border-radius:10px;padding:18px;width:92%;max-width:460px;max-height:85vh;overflow:auto"><h3>🧰 管理工具</h3><p id="at-stats" style="margin:8px 0"></p><button id="at-ann">📢 發布公告</button> <button id="at-clear">清除公告</button> <button id="at-cast">📣 全服廣播</button> <button id="at-lock"></button> <button id="at-csv">⬇ 匯出名單</button><p style="margin:10px 0 4px;font-size:12px;color:#888;font-weight:bold">⚙️ 進階管理</p><button id="at-maint"></button> <button id="at-aqreset">🐟 清空水族缸</button> <button id="at-wipeall">🧹 清空大廳全部訊息</button> <button id="at-airdrop">🎁 全員發放金幣</button> <button id="at-backup">📦 匯出資料庫備份</button><input id="at-find" placeholder="搜尋暱稱" style="width:100%;padding:8px;margin-top:10px"><div id="at-list"></div><button id="at-close" style="width:100%;margin-top:12px">關閉</button></div>';
        document.body.append(toolBox);
        const at = id => toolBox.querySelector('#' + id);

        async function adminDo(fn) {
            if (!isAdmin) return;
            try { await fn(); toast('完成 ✅'); setTimeout(renderTools, 300); }
            catch (e) { toast('失敗：' + e.message); }
        }
        function renderTools() {
            const list = Object.entries(allUsersData).filter(([uid, u]) => u.nickname && uid !== myUid && String(u.nickname).includes(at('at-find').value.trim()));
            const now = Date.now();
            const all = Object.entries(allUsersData).filter(([, u]) => u.nickname);
            at('at-stats').textContent = `總人數 ${all.length}｜上線 ${all.filter(([, u]) => u.status === 'online').length}｜封禁 ${all.filter(([, u]) => u.bannedUntil > now).length}｜禁言 ${all.filter(([, u]) => u.mutedUntil > now).length}｜VIP ${all.filter(([, u]) => u.vip).length}`;

            const listDiv = at('at-list');
            const prevUid = listDiv.dataset.selectedUid;
            listDiv.innerHTML = '';

            if (list.length === 0) {
                listDiv.textContent = '（沒有符合的玩家）';
                return;
            }

            // 玩家切換下拉選單（原本的名字欄位，改成可以換玩家）
            const select = document.createElement('select');
            select.id = 'at-player-select';
            select.style.cssText = 'width:100%;padding:10px;margin:8px 0 4px;font-size:15px;border:1px solid #ccc;border-radius:6px';
            for (const [uid, u] of list) {
                const opt = document.createElement('option');
                opt.value = uid;
                const muted = u.mutedUntil > now;
                opt.textContent = (muted ? '🔇 ' : '') + (u.vip ? '👑 ' : '') + u.nickname;
                select.appendChild(opt);
            }
            if (prevUid && list.some(([uid]) => uid === prevUid)) select.value = prevUid;
            listDiv.dataset.selectedUid = select.value;

            const info = document.createElement('p');
            info.style.cssText = 'font-size:12px;color:#888;margin:0 0 8px';

            function curUser() { return { uid: select.value, u: allUsersData[select.value] || {} }; }
            function refreshInfo() {
                const { u } = curUser();
                const bits = [u.status === 'online' ? '🟢 上線' : '⚪ 離線'];
                if (u.mutedUntil > Date.now()) bits.push('🔇 禁言中');
                if (u.bannedUntil > Date.now()) bits.push('🚫 封禁中');
                if (u.vip) bits.push('👑 VIP');
                info.textContent = bits.join('｜');
            }
            select.onchange = () => { listDiv.dataset.selectedUid = select.value; refreshInfo(); };

            const row = document.createElement('div');
            row.style.cssText = 'flex-wrap:wrap;display:flex;gap:6px;align-items:center;padding:8px 0;border-bottom:1px solid #eee';

            const mute = document.createElement('button');
            mute.onclick = async () => {
                if (!(await confirmAdminPassword(2, '禁言/解除禁言玩家'))) return;
                const { uid, u } = curUser();
                const muted = u.mutedUntil > Date.now();
                const m = muted ? 0 : Math.trunc(Number(prompt('禁言幾分鐘？', '60')));
                if (!muted && !(m > 0)) return;
                adminDo(() => set(ref(db, `users/${uid}/mutedUntil`), muted ? null : Date.now() + m * 60000));
            };
            gate(mute, 2);

            const out = document.createElement('button');
            out.textContent = '🚪 登出';
            out.onclick = async () => {
                if (!(await confirmAdminPassword(2, '強制登出玩家'))) return;
                const { uid, u } = curUser();
                if (confirm(`強制登出「${u.nickname}」？`)) adminDo(() => set(ref(db, `users/${uid}/kickAt`), Date.now()));
            };
            gate(out, 2);

            const wipe = document.createElement('button');
            wipe.textContent = '🧹 刪大廳訊息';
            wipe.onclick = async () => {
                if (!(await confirmAdminPassword(3, '刪除玩家在大廳的訊息'))) return;
                const { uid, u } = curUser();
                if (!confirm(`刪除「${u.nickname}」在公共聊天室的所有訊息？無法復原。`)) return;
                adminDo(async () => {
                    const snap = await get(ref(db, 'chats/public_lobby/messages'));
                    const del = {};
                    snap.forEach(c => { if (c.val().senderId === uid) del[c.key] = null; });
                    if (Object.keys(del).length) await update(ref(db, 'chats/public_lobby/messages'), del);
                });
            };
            gate(wipe, 3);

            const coin = document.createElement('button');
            coin.textContent = '💰 金幣';
            coin.onclick = async () => {
                if (!(await confirmAdminPassword(3, '增減玩家金幣'))) return;
                const { uid, u } = curUser();
                const n = Math.trunc(Number(prompt(`給「${u.nickname}」多少金幣？（負數為扣除）`)));
                if (!n || !Number.isFinite(n)) return;
                adminDo(() => runTransaction(ref(db, `shooter/saves/${uid}/money`), c => Math.max(0, (Number(c) || 0) + n)));
            };
            gate(coin, 3);

            const vip = document.createElement('button');
            vip.onclick = async () => {
                if (!(await confirmAdminPassword(2, '設定/取消VIP'))) return;
                const { uid, u } = curUser();
                adminDo(() => set(ref(db, `users/${uid}/vip`), u.vip ? null : true));
            };
            gate(vip, 2);

            const rename = document.createElement('button');
            rename.textContent = '✏️ 改暱稱';
            rename.onclick = async () => {
                if (!(await confirmAdminPassword(2, '修改玩家暱稱'))) return;
                const { uid, u } = curUser();
                const nn = (prompt(`將「${u.nickname}」的顯示暱稱改為？\n（僅變更顯示用暱稱，不影響登入帳號）`, u.nickname) || '').trim();
                if (!nn || nn === u.nickname) return;
                if (nn.includes('@')) { toast('暱稱不能包含 @ 符號'); return; }
                adminDo(() => set(ref(db, `users/${uid}/nickname`), nn.slice(0, 30)));
            };
            gate(rename, 2);

            const resetSocial = document.createElement('button');
            resetSocial.textContent = '🧯 清空社交';
            resetSocial.onclick = async () => {
                if (!(await confirmAdminPassword(3, '清空玩家社交關係'))) return;
                const { uid, u } = curUser();
                if (!confirm(`確定要清空「${u.nickname}」的好友清單與所有邀請紀錄嗎？`)) return;
                adminDo(() => update(ref(db, `users/${uid}`), { friends: null, requests: null }));
            };
            gate(resetSocial, 3);

            const leaveGroups = document.createElement('button');
            leaveGroups.textContent = '🏃 退出所有群組';
            leaveGroups.onclick = async () => {
                if (!(await confirmAdminPassword(3, '讓玩家退出所有群組'))) return;
                const { uid, u } = curUser();
                if (!confirm(`確定要讓「${u.nickname}」退出所有群組嗎？`)) return;
                adminDo(async () => {
                    const gids = Object.keys(u.groups || {});
                    for (const gid of gids) { await remove(ref(db, `chats/${gid}/info/members/${uid}`)); }
                    await set(ref(db, `users/${uid}/groups`), null);
                });
            };
            gate(leaveGroups, 3);

            const resetSave = document.createElement('button');
            resetSave.textContent = '🎮 重置遊戲存檔';
            resetSave.onclick = async () => {
                if (!(await confirmAdminPassword(3, '重置玩家遊戲存檔'))) return;
                const { uid, u } = curUser();
                if (!confirm(`確定要重置「${u.nickname}」的射擊遊戲存檔（含金幣、等級等）嗎？無法復原。`)) return;
                adminDo(() => remove(ref(db, `shooter/saves/${uid}`)));
            };
            gate(resetSave, 3);

            row.append(mute, coin, out, wipe, vip, rename, resetSocial, leaveGroups, resetSave);
            listDiv.append(select, info, row);
            refreshInfo();
            setMuteBtnLabel();
            setVipBtnLabel();

            function setMuteBtnLabel() { mute.textContent = curUser().u.mutedUntil > Date.now() ? '解除禁言' : '🔇 禁言'; }
            function setVipBtnLabel() { vip.textContent = curUser().u.vip ? '👑 取消VIP' : '👑 設為VIP'; }
            select.addEventListener('change', () => { setMuteBtnLabel(); setVipBtnLabel(); });
        }
        function applyToolGates() {
            gate(at('at-ann'), 1); gate(at('at-clear'), 1); gate(at('at-cast'), 1);
            gate(at('at-csv'), 1); gate(at('at-backup'), 1);
            gate(at('at-lock'), 2); gate(at('at-maint'), 2);
            gate(at('at-aqreset'), 3); gate(at('at-wipeall'), 3); gate(at('at-airdrop'), 3);
        }
        toolBtn.onclick = () => { if (!isAdmin) return; renderTools(); applyToolGates(); toolBox.style.display = 'flex'; };
        at('at-close').onclick = () => toolBox.style.display = 'none';
        at('at-ann').onclick = async () => {
            if (!(await confirmAdminPassword(1, '發布公告'))) return;
            const t = (prompt('公告內容') || '').trim();
            if (t) adminDo(() => set(ref(db, 'settings/announcement'), t.slice(0, 200)));
        };
        at('at-clear').onclick = async () => { if (!(await confirmAdminPassword(1, '清除公告'))) return; adminDo(() => set(ref(db, 'settings/announcement'), null)); };

        let lobbyLocked = false, lockUnsub = null, kickUnsub = null, castUnsub = null, maintUnsub = null;
        at('at-cast').onclick = async () => {
            if (!(await confirmAdminPassword(1, '發送即時廣播'))) return;
            const t = (prompt('廣播內容（目前在線的人會立刻看到）') || '').trim();
            if (t) adminDo(() => set(ref(db, 'settings/broadcast'), { text: t.slice(0, 200), id: push(ref(db, 'settings')).key }));
        };
        at('at-find').oninput = renderTools;
        at('at-lock').onclick = async () => { if (!(await confirmAdminPassword(2, '鎖定/解鎖大廳'))) return; adminDo(() => set(ref(db, 'settings/lobbyLocked'), !lobbyLocked)); };
        at('at-csv').onclick = async () => {
            if (!(await confirmAdminPassword(1, '匯出玩家名單 CSV'))) return;
            const q = v => '"' + String(v).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""') + '"';
            const rows = Object.values(allUsersData).filter(u => u.nickname).map(u => [u.nickname, u.status || 'offline', u.lastSeen ? new Date(u.lastSeen).toLocaleString() : ''].map(q).join(','));
            const a = document.createElement('a');
            a.href = URL.createObjectURL(new Blob(['\ufeff暱稱,狀態,最後上線\n' + rows.join('\n')], { type: 'text/csv' }));
            a.download = 'users.csv'; a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 5000);
        };

        let maintenanceMode = false;
        at('at-maint').onclick = async () => {
            if (!(await confirmAdminPassword(2, '切換維護模式'))) return;
            if (!confirm(maintenanceMode ? '確定要解除維護模式嗎？' : '⚠️ 確定要開啟維護模式嗎？目前在線的非管理員將會被立刻登出，且無法再登入。')) return;
            adminDo(() => set(ref(db, 'settings/maintenanceMode'), !maintenanceMode));
        };
        at('at-aqreset').onclick = async () => {
            if (!(await confirmAdminPassword(3, '清空整個水族缸'))) return;
            if (!confirm('⚠️ 確定要清空整個水族缸（所有人的魚）嗎？無法復原。')) return;
            adminDo(() => remove(ref(db, 'aquarium/fishes')));
        };
        at('at-wipeall').onclick = async () => {
            if (!(await confirmAdminPassword(3, '清空公共聊天室全部訊息'))) return;
            if (!confirm('⚠️ 確定要清空公共聊天室「全部」訊息（所有人的）嗎？無法復原。')) return;
            adminDo(() => remove(ref(db, 'chats/public_lobby/messages')));
        };
        at('at-airdrop').onclick = async () => {
            if (!(await confirmAdminPassword(3, '對全部玩家發放金幣'))) return;
            const n = Math.trunc(Number(prompt('要發放多少金幣給「所有玩家」？（負數為統一扣除）')));
            if (!n || !Number.isFinite(n)) return;
            const uids = Object.keys(allUsersData).filter(uid => allUsersData[uid].nickname);
            if (!confirm(`確定要對全部 ${uids.length} 位玩家套用 ${n > 0 ? '+' : ''}${n} 金幣嗎？`)) return;
            adminDo(async () => {
                for (const uid of uids) {
                    await runTransaction(ref(db, `shooter/saves/${uid}/money`), c => Math.max(0, (Number(c) || 0) + n));
                }
            });
        };
        at('at-backup').onclick = async () => {
            if (!(await confirmAdminPassword(1, '下載資料庫完整備份'))) return;
            try {
                const snap = await get(ref(db, '/'));
                const a = document.createElement('a');
                a.href = URL.createObjectURL(new Blob([JSON.stringify(snap.val() || {}, null, 2)], { type: 'application/json' }));
                a.download = `backup_${Date.now()}.json`; a.click();
                setTimeout(() => URL.revokeObjectURL(a.href), 5000);
                toast('✅ 備份已下載');
            } catch (e) { toast('備份失敗：' + e.message); }
        };

        onAuthStateChanged(auth, user => {
            if (lockUnsub) { lockUnsub(); lockUnsub = null; }
            if (kickUnsub) { kickUnsub(); kickUnsub = null; }
            if (castUnsub) { castUnsub(); castUnsub = null; }
            if (maintUnsub) { maintUnsub(); maintUnsub = null; }
            if (user) {
                let lastId;
                castUnsub = onValue(ref(db, 'settings/broadcast'), snap => {
                    const v = snap.val();
                    if (lastId !== undefined && v && v.id !== lastId) toast('📣 全服廣播：' + v.text, 10000);
                    lastId = v ? v.id : null;
                }, () => {});
            }
            if (user) {
                lockUnsub = onValue(ref(db, 'settings/lobbyLocked'), snap => {
                    lobbyLocked = snap.val() === true;
                    at('at-lock').textContent = lobbyLocked ? '🔓 解鎖大廳' : '🔒 鎖定大廳';
                }, () => {});
                let first;
                kickUnsub = onValue(ref(db, `users/${user.uid}/kickAt`), snap => {
                    const v = snap.val();
                    if (first !== undefined && v && v !== first) { toast('你已被管理員登出'); logoutBtn.click(); }
                    first = v;
                }, () => {});
                maintUnsub = onValue(ref(db, 'settings/maintenanceMode'), snap => {
                    maintenanceMode = snap.val() === true;
                    at('at-maint').textContent = maintenanceMode ? '🛠 維護中（點此解除）' : '🛠 開啟維護模式';
                    if (maintenanceMode && !isAdmin) { toast('🛠 系統維護中，請稍後再試'); logoutBtn.click(); }
                }, () => {});
            }
            toolBtn.style.display = user && isAdmin ? 'inline-block' : 'none';
            toolBox.style.display = 'none';
            if (annUnsub) { annUnsub(); annUnsub = null; }
            annBar.style.display = 'none';
            if (!user) return;
            annUnsub = onValue(ref(db, 'settings/announcement'), snap => {
                const t = snap.val();
                annBar.textContent = t ? '📢 ' + t : '';
                annBar.style.display = t ? 'block' : 'none';
            }, () => {});
        });
