        import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
        import { getAuth, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, deleteUser, updatePassword, EmailAuthProvider, reauthenticateWithCredential, onAuthStateChanged, setPersistence, browserSessionPersistence } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";
        import { getDatabase, ref, push, onChildAdded, onChildRemoved, onChildChanged, query, limitToLast, orderByKey, endBefore, serverTimestamp, get, set, onValue, remove, update, onDisconnect, runTransaction } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-database.js";
        import { getStorage, ref as storageRef, uploadBytes, getDownloadURL } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-storage.js";

        const firebaseConfig = {
            apiKey: "AIzaSyDDAVwzxqH_rm57bD5jMCEvxMjWf7hTr0A",
            authDomain: "woww-4a8ea.firebaseapp.com",
            databaseURL: "https://woww-4a8ea-default-rtdb.firebaseio.com",
            projectId: "woww-4a8ea",
            storageBucket: "woww-4a8ea.firebasestorage.app",
            messagingSenderId: "287960622524",
            appId: "1:287960622524:web:73a7d802bd908c4669b7b9"
        };

        // admin-key.txt 現在是 4 行，由上到下依序對應 Lv.1（最簡單）～ Lv.4（最高權限）
        let ADMIN_KEYS = [null, null, null, null];
        const adminKeyReady = fetch('admin-key.txt', { cache: 'no-store' }).then(x => x.ok ? x.text() : '').then(t => {
            const lines = t.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
            ADMIN_KEYS = [lines[0] || null, lines[1] || null, lines[2] || null, lines[3] || null];
        }).catch(() => {});

        const app = initializeApp(firebaseConfig);
        const auth = getAuth(app);
        const db = getDatabase(app);
        const storage = getStorage(app);

        function esc(s) {
            return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
        }

        setPersistence(auth, browserSessionPersistence).then(() => {
            console.log("已啟用分頁獨立登入模式");
        }).catch((error) => {
            console.error("設定獨立登入失敗:", error);
        });

        const myNicknameDisplay = document.getElementById('my-nickname-display');
        const authContainer = document.getElementById('auth-container');
        const appContainer = document.getElementById('app-container');
        const nicknameInput = document.getElementById('nickname');
        const passwordInput = document.getElementById('password');
        const loginBtn = document.getElementById('login-btn');
        const registerBtn = document.getElementById('register-btn');
        const logoutBtn = document.getElementById('logout-btn');
        const authError = document.getElementById('auth-error');

        const publicChatItem = document.getElementById('public-chat-item');
        const requestSection = document.getElementById('request-section');
        const requestList = document.getElementById('request-list');
        const groupList = document.getElementById('group-list');
        const friendList = document.getElementById('friend-list');
        const addFriendInput = document.getElementById('add-friend-input');
        const addFriendBtn = document.getElementById('add-friend-btn');

        const chatWindow = document.getElementById('chat-window');
        const backBtn = document.getElementById('back-btn');
        const chatWithName = document.getElementById('chat-with-name');
        const messagesDiv = document.getElementById('messages');
        const messageInput = document.getElementById('message-input');
        const sendBtn = document.getElementById('send-btn');
        const fileInput = document.getElementById('file-input');
        const fileBtn = document.getElementById('file-btn');
        const inviteGroupMemberBtn = document.getElementById('invite-group-member-btn');
        const clearChatBtn = document.getElementById('clear-chat-btn');

        const modalOverlay = document.getElementById('modal-overlay');
        const createGroupBtn = document.getElementById('create-group-btn');
        const cancelGroupBtn = document.getElementById('cancel-group-btn');
        const confirmGroupBtn = document.getElementById('confirm-group-btn');
        const groupNameInput = document.getElementById('group-name-input');

        const inviteModalOverlay = document.getElementById('invite-modal-overlay');
        const inviteFriendList = document.getElementById('invite-friend-list');
        const cancelInviteBtn = document.getElementById('cancel-invite-btn');
        const confirmInviteBtn = document.getElementById('confirm-invite-btn');

        const findFriendBtn = document.getElementById('find-friend-btn');
        const findFriendModalOverlay = document.getElementById('find-friend-modal-overlay');
        const findFriendList = document.getElementById('find-friend-list');
        const cancelFindBtn = document.getElementById('cancel-find-btn');
        const totalPlayerCount = document.getElementById('total-player-count');

        const deleteRecordModalOverlay = document.getElementById('delete-record-modal-overlay');
        const cancelDeleteRecordBtn = document.getElementById('cancel-delete-record-btn');
        const confirmDeleteRecordBtn = document.getElementById('confirm-delete-record-btn');

        const aquariumEntry = document.getElementById('aquarium-entry');
        const aquariumWindow = document.getElementById('aquarium-window');
        const aquariumBackBtn = document.getElementById('aquarium-back-btn');
        const aquariumCanvas = document.getElementById('aquarium-canvas');
        const aqFishCount = document.getElementById('aq-fish-count');
        const feedFishBtn = document.getElementById('feed-fish-btn');

        let myUid = null;
        let myNickname = null;
        let myFriendsData = {};
        let currentChat = null;
        let currentChatUnsubscribe = null;
        let currentGroupInfo = null;
        let unsubscribes = [];
        let isAdmin = false;
        let adminLevel = 0; // 0 = 非管理員, 1~4 = 管理員等級（4 為最高權限）

        function lvlOK(n) { return isAdmin && adminLevel >= n; }
        function gate(btn, n) {
            if (!btn) return;
            // 不改動按鈕文字內容（有些按鈕文字會被其他函式動態覆寫），改用 title 提示所需等級，
            // 滑鼠移上去即可看到這個功能需要 Lv.幾 以上的管理員密碼。
            if (lvlOK(n)) {
                btn.disabled = false; btn.style.opacity = ''; btn.style.cursor = ''; btn.title = `🔑 此功能需要 Lv.${n} 以上管理員密碼`;
            } else {
                btn.disabled = true; btn.style.opacity = '0.4'; btn.style.cursor = 'not-allowed'; btn.title = `🔒 需要 Lv.${n} 以上管理員權限`;
            }
        }

        // ===== 每個管理員操作都要單獨再次輸入「該功能所需等級」的管理員密碼 =====
        // 會先檢查目前帳號等級是否足夠（isAdmin && adminLevel >= n），
        // 再跳出輸入框要求重新輸入一次管理員密碼做二次確認，密碼需符合 Lv.n 以上任一組管理員密碼。
        async function confirmAdminPassword(n, actionLabel) {
            if (!lvlOK(n)) {
                const msg = `🔒「${actionLabel}」需要 Lv.${n} 以上管理員權限，你目前的等級不足。`;
                if (window.toast) window.toast(msg); else alert(msg);
                return false;
            }
            const input = window.prompt(`🔑 此操作「${actionLabel}」需要 Lv.${n} 以上管理員密碼才能執行，請再次輸入管理員密碼確認：`);
            if (input === null) return false; // 使用者按取消
            const ok = ADMIN_KEYS.some((key, idx) => key && (idx + 1) >= n && input === key);
            if (!ok) {
                alert('❌ 管理員密碼錯誤，操作已取消。');
                return false;
            }
            return true;
        }

        let userStatuses = {};
        let allUsersData = {};

        // ===== 禁止註冊（管理員開關）=====
        let registrationDisabled = false;
        const regToggleBtn = document.getElementById('reg-toggle-btn');
        const regClosedNote = document.getElementById('reg-closed-note');
        const adminAccountsBtn = document.getElementById('admin-accounts-btn');
        const adminAccountsModalOverlay = document.getElementById('admin-accounts-modal-overlay');
        const adminAccountsList = document.getElementById('admin-accounts-list');
        const adminAccountsCount = document.getElementById('admin-accounts-count');
        const cancelAdminAccountsBtn = document.getElementById('cancel-admin-accounts-btn');
        const adminGateOverlay = document.getElementById('admin-accounts-gate-overlay');
        const adminGatePassword = document.getElementById('admin-gate-password');
        const adminGateError = document.getElementById('admin-gate-error');
        const adminGateSubmit = document.getElementById('admin-gate-submit');
        const adminGateCancel = document.getElementById('admin-gate-cancel');

        function updateRegistrationUI() {
            registerBtn.disabled = registrationDisabled;
            registerBtn.style.opacity = registrationDisabled ? '0.5' : '';
            registerBtn.style.cursor = registrationDisabled ? 'not-allowed' : '';
            regClosedNote.style.display = registrationDisabled ? 'block' : 'none';
            regToggleBtn.style.display = isAdmin && myUid ? 'inline-block' : 'none';
            regToggleBtn.textContent = registrationDisabled ? '🔒 註冊：已禁止（點擊開放）' : '🔓 註冊：開放中（點擊禁止）';
            regToggleBtn.style.background = registrationDisabled ? '#e74c3c' : '#27ae60';
            gate(regToggleBtn, 2);
            adminAccountsBtn.style.display = isAdmin && myUid ? 'inline-block' : 'none';
        }

        onValue(ref(db, 'settings/registrationDisabled'), (snap) => {
            registrationDisabled = snap.val() === true;
            updateRegistrationUI();
        }, (err) => {
            console.warn('無法讀取註冊開關（請確認資料庫規則）:', err.message);
        });

        regToggleBtn.addEventListener('click', async () => {
            if (!isAdmin || !myUid) return;
            if (!(await confirmAdminPassword(2, '禁止/開放新帳號註冊'))) return;
            const next = !registrationDisabled;
            if (!confirm(next ? '確定要禁止新用戶註冊嗎？' : '確定要重新開放註冊嗎？')) return;
            try {
                await set(ref(db, 'settings/registrationDisabled'), next);
            } catch (e) {
                alert('設定失敗：' + e.message + '\n\n請確認 Firebase 資料庫規則是否已允許管理員寫入 settings。');
            }
        });

        // ===== 管理員強制重設密碼 =====
        const forceResetOverlay = document.getElementById('force-reset-overlay');
        const forceResetNew = document.getElementById('force-reset-new');
        const forceResetConfirm = document.getElementById('force-reset-confirm');
        const forceResetError = document.getElementById('force-reset-error');
        const forceResetSubmit = document.getElementById('force-reset-submit');
        let forceResetUnsub = null;

