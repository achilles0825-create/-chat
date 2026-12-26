        // ===== 壁紙相簿（需已安裝聊天室壁紙功能才會啟用）=====
        (function () {
            const wallPanel = document.getElementById('wall-panel');
            const swBox = document.getElementById('wall-sw-box');
            if (!wallPanel || !swBox) return;

            function albumKey() { return (typeof myUid !== 'undefined' && myUid) ? 'wallalbum_' + myUid : null; }
            function readAlbum() { const k = albumKey(); if (!k) return []; try { return JSON.parse(localStorage.getItem(k)) || []; } catch (e) { return []; } }
            function writeAlbum(list) { const k = albumKey(); if (!k) return; try { localStorage.setItem(k, JSON.stringify(list.slice(0, 12))); } catch (e) { if (window.toast) toast('相簿儲存失敗，可能空間不足'); } }

            const st = document.createElement('style');
            st.textContent = `
#wall-album{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0;padding-top:8px;border-top:1px solid #eee}
#wall-album .alb-item{position:relative;width:34px;height:34px;border-radius:8px;cursor:pointer;flex-shrink:0;border:2px solid transparent;background:#eee;background-size:cover;background-position:center}
#wall-album .alb-item button{position:absolute;top:-6px;right:-6px;width:16px;height:16px;border-radius:50%;border:0;background:#e74c3c;color:#fff;font-size:10px;cursor:pointer;line-height:16px;padding:0}
body.dark #wall-album{border-color:#333c52}`;
            document.head.append(st);

            const albumWrap = document.createElement('div');
            albumWrap.id = 'wall-album';
            swBox.after(albumWrap);
            const addBtn = document.createElement('button');
            addBtn.className = 'wall-act';
            addBtn.textContent = '⭐ 把目前背景加入相簿';
            addBtn.style.cssText = 'width:100%;margin-bottom:8px';
            albumWrap.before(addBtn);

            function wallKeyNow() {
                return (typeof currentChat !== 'undefined' && currentChat && typeof myUid !== 'undefined' && myUid) ? `wallpaper_${myUid}_${currentChat.id}` : null;
            }
            function applyFromAlbum(v) {
                const k = wallKeyNow();
                if (!k) { if (window.toast) toast('請先打開一個聊天室'); return; }
                try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch (e) { if (window.toast) toast('套用失敗'); return; }
                const md = document.getElementById('messages');
                if (md) md.style.background = v ? (v.startsWith('data:image') ? `url("${v}") center/cover no-repeat fixed` : v) : '';
            }

            function renderAlbum() {
                const list = readAlbum();
                albumWrap.innerHTML = '';
                list.forEach((it, idx) => {
                    const d = document.createElement('div');
                    d.className = 'alb-item';
                    d.style.background = it.startsWith('data:image') ? `url("${it}") center/cover` : it;
                    d.title = '點一下套用這個背景';
                    d.onclick = () => applyFromAlbum(it);
                    const del = document.createElement('button');
                    del.textContent = '✕'; del.title = '從相簿移除';
                    del.onclick = (e) => { e.stopPropagation(); const l = readAlbum(); l.splice(idx, 1); writeAlbum(l); renderAlbum(); };
                    d.append(del);
                    albumWrap.append(d);
                });
            }

            addBtn.onclick = () => {
                const k = wallKeyNow();
                if (!k) { if (window.toast) toast('請先打開一個聊天室'); return; }
                let cur; try { cur = localStorage.getItem(k); } catch (e) { cur = null; }
                if (!cur) { if (window.toast) toast('請先選一個背景再加入相簿'); return; }
                const list = readAlbum();
                if (!list.includes(cur)) { list.unshift(cur); writeAlbum(list); }
                renderAlbum();
                if (window.toast) toast('已加入相簿');
            };
            renderAlbum();
        })();

