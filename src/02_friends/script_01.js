        addFriendBtn.addEventListener('click', async () => {
            const targetNickname = addFriendInput.value.trim();
            if (!targetNickname || !myUid) return;
            if (targetNickname === myNickname) return alert('不能加自己！');
            try {
                const snapshot = await get(ref(db, 'users'));
                if (!snapshot.exists()) return alert('找不到使用者');
                const users = snapshot.val();
                let targetUid = null;
                for (const [uid, userData] of Object.entries(users)) {
                    if (userData.nickname === targetNickname) { targetUid = uid; break; }
                }
                if (!targetUid) return alert('找不到該暱稱');
                if (myFriendsData[targetUid]) return alert('已經是好友了');

                await set(ref(db, `users/${targetUid}/requests/${myUid}`), myNickname);
                alert(`已送出邀請給 ${targetNickname}，請等待對方同意！`);
                addFriendInput.value = '';
            } catch (error) { alert('送出邀請失敗'); }
        });

        function loadRequests() {
            const unsub = onValue(ref(db, `users/${myUid}/requests`), (snapshot) => {
                requestList.innerHTML = '';
                const requests = snapshot.val();

                if (!requests || Object.keys(requests).length === 0) {
                    requestSection.style.display = 'none';
                    return;
                }

                requestSection.style.display = 'block';

                for (const [requesterUid, requesterNickname] of Object.entries(requests)) {
                    const div = document.createElement('div');
                    div.className = 'request-item';
                    div.innerHTML = `
                        <div class="avatar" style="width:30px; height:30px; font-size:14px;">${esc(String(requesterNickname).charAt(0))}</div>
                        <span style="flex:1; font-size:14px;">${esc(requesterNickname)}</span>
                        <button class="btn-accept" data-uid="${esc(requesterUid)}" data-name="${esc(requesterNickname)}">同意</button>
                        <button class="btn-reject" data-uid="${esc(requesterUid)}">拒絕</button>
                    `;
                    requestList.appendChild(div);
                }

                document.querySelectorAll('.btn-accept').forEach(btn => {
                    btn.addEventListener('click', async (e) => {
                        const requesterUid = e.target.dataset.uid;
                        const requesterName = e.target.dataset.name;
                        await acceptRequest(requesterUid, requesterName);
                    });
                });

                document.querySelectorAll('.btn-reject').forEach(btn => {
                    btn.addEventListener('click', async (e) => {
                        const requesterUid = e.target.dataset.uid;
                        await remove(ref(db, `users/${myUid}/requests/${requesterUid}`));
                    });
                });
            });
            unsubscribes.push(unsub);
        }

        async function acceptRequest(requesterUid, requesterName) {
            try {
                await set(ref(db, `users/${myUid}/friends/${requesterUid}`), requesterName);
                await set(ref(db, `users/${requesterUid}/friends/${myUid}`), myNickname);
                await remove(ref(db, `users/${myUid}/requests/${requesterUid}`));
                alert('已成為好友！');
            } catch (error) { alert('接受邀請失敗'); }
        }

        function loadFriends() {
            const unsub = onValue(ref(db, `users/${myUid}/friends`), (snapshot) => {
                myFriendsData = snapshot.val() || {};
                updateFriendListUI();
            });
            unsubscribes.push(unsub);
        }

        function updateFriendListUI() {
            friendList.innerHTML = '';
            for (const [friendUid, friendNickname] of Object.entries(myFriendsData)) {
                const isOnline = userStatuses[friendUid] === 'online';

                const div = document.createElement('div');
                div.className = 'list-item';
                div.innerHTML = `
                    <div class="avatar-wrapper">
                        <div class="avatar">${esc(String(friendNickname).charAt(0).toUpperCase())}</div>
                        <div class="status-dot ${isOnline ? 'online' : 'offline'}"></div>
                    </div>
                    <div class="item-info">
                        <div class="item-name">${esc(friendNickname)}</div>
                        <div class="item-status">${esc(statusText(friendUid))}</div>
                    </div>
                    <button class="delete-item-btn" title="刪除好友" data-uid="${esc(friendUid)}">✕</button>
                `;
                const roomId = myUid > friendUid ? `${myUid}_${friendUid}` : `${friendUid}_${myUid}`;
                div.dataset.room = roomId; watchUnread(roomId);
                setAvatar(div.querySelector('.avatar'), friendUid, friendNickname);
                div.addEventListener('click', (e) => {
                    if (e.target.classList.contains('delete-item-btn')) return;
                    openChat(roomId, friendNickname, 'friend');
                });

                const delBtn = div.querySelector('.delete-item-btn');
                delBtn.addEventListener('click', async (e) => {
                    e.stopPropagation();
                    if (confirm(`確定要刪除好友「${friendNickname}」嗎？`)) {
                        if (confirm(`⚠️ 再次確認：刪除後，你們的聊天紀錄將無法復原，且需要重新加好友。確定要刪除嗎？`)) {
                            try {
                                await remove(ref(db, `chats/${roomId}`));
                                await remove(ref(db, `users/${myUid}/friends/${friendUid}`));
                                await remove(ref(db, `users/${friendUid}/friends/${myUid}`));
                                alert('已成功刪除好友及對話紀錄。');
                            } catch (error) {
                                alert('刪除失敗，請檢查權限。');
                            }
                        }
                    }
                });

                friendList.appendChild(div);
            }
        }

        function loadGroups() {
            const unsub = onValue(ref(db, `users/${myUid}/groups`), (snapshot) => {
                groupList.innerHTML = '';
                const groups = snapshot.val();
                if (!groups) return;
                for (const [groupId, groupData] of Object.entries(groups)) {
                    const div = document.createElement('div');
                    div.className = 'list-item';
                    div.innerHTML = `
                        <div class="avatar-wrapper">
                            <div class="avatar group">👥</div>
                        </div>
                        <div class="item-info">
                            <div class="item-name">${esc(groupData.name)}</div>
                        </div>
                        <button class="delete-item-btn" title="刪除/退出群組">✕</button>
                    `;
                    div.dataset.room = groupId; watchUnread(groupId);
                    div.addEventListener('click', (e) => {
                        if (e.target.classList.contains('delete-item-btn')) return;
                        openChat(groupId, groupData.name, 'group');
                    });

                    const delBtn = div.querySelector('.delete-item-btn');
                    delBtn.addEventListener('click', async (e) => {
                        e.stopPropagation();
                        const isRealCreator = groupData.creatorId === myUid;
                        const isCreator = isRealCreator || isAdmin;
                        if (!isRealCreator && isAdmin) {
                            if (!(await confirmAdminPassword(3, '以管理員身份解散他人群組'))) return;
                        }

                        if (confirm(`確定要離開並刪除群組「${groupData.name}」嗎？`)) {
                            if (isCreator) {
                                if (confirm(`👑 警告：你是群主！退出群組將導致該群組「直接解散」，所有成員都會被踢出。確定要解散嗎？`)) {
                                    try {
                                        await remove(ref(db, `chats/${groupId}`));
                                        await remove(ref(db, `users/${myUid}/groups/${groupId}`));
                                        alert('群組已成功解散。');
                                    } catch (error) { alert('解散失敗'); }
                                }
                            } else {
                                if (confirm(`⚠️ 再次確認：你將退出此群組，且看不到之前的對話紀錄。確定要退出嗎？`)) {
                                    try {
                                        await remove(ref(db, `users/${myUid}/groups/${groupId}`));
                                        await remove(ref(db, `chats/${groupId}/info/members/${myUid}`));
                                        alert('已成功退出群組。');
                                    } catch (error) { alert('退出失敗'); }
                                }
                            }
                        }
                    });

                    groupList.appendChild(div);
                }
            });
            unsubscribes.push(unsub);
        }

        createGroupBtn.addEventListener('click', () => {
            groupNameInput.value = '';
            modalOverlay.style.display = 'flex';
        });

        cancelGroupBtn.addEventListener('click', () => modalOverlay.style.display = 'none');

        confirmGroupBtn.addEventListener('click', async () => {
            const groupName = groupNameInput.value.trim();
            if (!groupName) return alert('請輸入群組名稱');

            const newGroupRef = push(ref(db, 'chats'));
            const groupId = newGroupRef.key;

            try {
                await set(ref(db, `chats/${groupId}/info`), {
                    type: 'group',
                    name: groupName,
                    creatorId: myUid,
                    members: { [myUid]: myNickname }
                });
                await set(ref(db, `users/${myUid}/groups/${groupId}`), { name: groupName });

                modalOverlay.style.display = 'none';
                alert('群組建立成功！你是群主，可進入群組邀請好友。');
            } catch (error) { alert('建立群組失敗'); }
        });

        inviteGroupMemberBtn.addEventListener('click', () => {
            inviteFriendList.innerHTML = '';
            if (Object.keys(myFriendsData).length === 0) return alert('你還沒有好友！');

            for (const [friendUid, friendNickname] of Object.entries(myFriendsData)) {
                const label = document.createElement('label');
                label.innerHTML = `<input type="checkbox" value="${esc(friendUid)}" data-name="${esc(friendNickname)}"> ${esc(friendNickname)}`;
                inviteFriendList.appendChild(label);
            }
            inviteModalOverlay.style.display = 'flex';
        });

        cancelInviteBtn.addEventListener('click', () => inviteModalOverlay.style.display = 'none');

        confirmInviteBtn.addEventListener('click', async () => {
            if (!currentChat || currentChat.type !== 'group') return;

            const selectedFriends = Array.from(inviteFriendList.querySelectorAll('input[type="checkbox"]:checked'));
            if (selectedFriends.length === 0) return alert('請至少選擇一位好友');

            const groupId = currentChat.id;

            try {
                for (const cb of selectedFriends) {
                    const friendUid = cb.value;
                    const friendName = cb.dataset.name;

                    await update(ref(db, `chats/${groupId}/info/members`), { [friendUid]: friendName });
                    await set(ref(db, `users/${friendUid}/groups/${groupId}`), { name: currentChat.name });
                }
                inviteModalOverlay.style.display = 'none';
                alert('已成功邀請好友加入群組！');
            } catch (error) {
                console.error(error);
                alert('邀請失敗');
            }
        });

        clearChatBtn.addEventListener('click', async () => {
            if (currentChat.type === 'friend') {
                deleteRecordModalOverlay.style.display = 'flex';
            } else if (currentChat.type === 'public' && isAdmin) {
                if (!(await confirmAdminPassword(3, '清空公共聊天室歷史紀錄'))) return;
                if (confirm('⚠️ 管理員權限：確定要清空公共聊天室的所有歷史紀錄嗎？這無法復原！')) {
                    try {
                        remove(ref(db, `chats/public_lobby/messages`));
                        messagesDiv.innerHTML = '';
                        alert('公共聊天室紀錄已清空！');
                    } catch (error) { alert('清空失敗'); }
                }
            }
        });

        cancelDeleteRecordBtn.addEventListener('click', () => deleteRecordModalOverlay.style.display = 'none');

        const pendingDeleteRooms = new Set();
        confirmDeleteRecordBtn.addEventListener('click', async () => {
            if (!currentChat || currentChat.type !== 'friend') return;
            if (pendingDeleteRooms.has(currentChat.id)) {
                deleteRecordModalOverlay.style.display = 'none';
                return alert('已經送出過請求了，請等待對方回覆。');
            }

            confirmDeleteRecordBtn.disabled = true;
            try {
                await set(ref(db, `users/${currentChat.otherUid}/notifications/deleteRequest/${myUid}`), {
                    roomId: currentChat.id,
                    requesterName: myNickname
                });
                pendingDeleteRooms.add(currentChat.id);
                deleteRecordModalOverlay.style.display = 'none';
                alert('已送出刪除請求，對方回覆後會通知你。');
            } catch (error) {
                console.error(error);
                deleteRecordModalOverlay.style.display = 'none';
                alert('請求失敗：' + (error.message || error));
            } finally {
                confirmDeleteRecordBtn.disabled = false;
            }
        });

        const drOverlay = document.getElementById('delete-request-modal-overlay');
        const drText = document.getElementById('dr-text');
        let latestDeleteRequests = {};
        let activeDeleteReq = null;
        const snoozedDeleteReq = new Set();

