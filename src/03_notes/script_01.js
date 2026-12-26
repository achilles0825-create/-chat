        // ===== 個人備忘錄（需重新輸入自己密碼才能打開）=====
        const notesEntry = document.getElementById('notes-entry');
        const notesGateOverlay = document.getElementById('notes-gate-overlay');
        const notesGatePassword = document.getElementById('notes-gate-password');
        const notesGateError = document.getElementById('notes-gate-error');
        const notesGateSubmit = document.getElementById('notes-gate-submit');
        const notesGateCancel = document.getElementById('notes-gate-cancel');
        const notesEditorOverlay = document.getElementById('notes-editor-overlay');
        const notesEditorTextarea = document.getElementById('notes-editor-textarea');
        const notesEditorStatus = document.getElementById('notes-editor-status');
        const notesEditorClose = document.getElementById('notes-editor-close');
        const notesEditorSave = document.getElementById('notes-editor-save');

        notesEntry.addEventListener('click', () => {
            if (!myUid) return;
            notesGatePassword.value = '';
            notesGateError.textContent = '';
            notesGateOverlay.style.display = 'flex';
            notesGatePassword.focus();
        });
        notesGateCancel.addEventListener('click', () => notesGateOverlay.style.display = 'none');

        async function tryOpenNotes() {
            const pwd = notesGatePassword.value;
            if (!pwd) { notesGateError.textContent = '請輸入密碼'; return; }
            notesGateSubmit.disabled = true;
            try {
                const cred = EmailAuthProvider.credential(getFakeEmail(myNickname), pwd);
                await reauthenticateWithCredential(auth.currentUser, cred);
                notesGateOverlay.style.display = 'none';
                notesEditorStatus.textContent = '載入中…';
                notesEditorOverlay.style.display = 'flex';
                try {
                    const snap = await get(ref(db, `users/${myUid}/memo`));
                    notesEditorTextarea.value = snap.exists() ? snap.val() : '';
                    notesEditorStatus.textContent = '';
                } catch (e) {
                    notesEditorStatus.textContent = '讀取失敗：' + e.message;
                }
            } catch (error) {
                console.error(error);
                if (error.code === 'auth/wrong-password' || error.code === 'auth/invalid-credential') {
                    notesGateError.textContent = '密碼錯誤，請再試一次。';
                } else {
                    notesGateError.textContent = '驗證失敗：' + error.message;
                }
            } finally {
                notesGateSubmit.disabled = false;
            }
        }
        notesGateSubmit.addEventListener('click', tryOpenNotes);
        notesGatePassword.addEventListener('keydown', (e) => { if (e.key === 'Enter') tryOpenNotes(); });

        notesEditorClose.addEventListener('click', () => notesEditorOverlay.style.display = 'none');
        notesEditorSave.addEventListener('click', async () => {
            notesEditorSave.disabled = true;
            notesEditorStatus.textContent = '儲存中…';
            try {
                await set(ref(db, `users/${myUid}/memo`), notesEditorTextarea.value);
                notesEditorStatus.textContent = '已儲存！';
            } catch (e) {
                notesEditorStatus.textContent = '儲存失敗：' + e.message;
            } finally {
                notesEditorSave.disabled = false;
            }
        });

