// ---------- Toast（取代 alert）----------
const toastBox = document.body.appendChild(Object.assign(document.createElement('div'), { id: 'toast-box' }));
window.toast = (m, ms = 2600) => {
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = m;
  toastBox.append(t); setTimeout(() => t.remove(), ms);
};
window.alert = m => toast(String(m));

// ---------- 樣式（含深色模式）----------
const st = document.createElement('style');
st.textContent = `
#toast-box{position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:99999;display:flex;flex-direction:column;gap:8px;pointer-events:none}
.toast{background:#273246;color:#fff;padding:10px 18px;border-radius:20px;font-size:15px;box-shadow:0 4px 12px #0005;max-width:90vw}
.badge{background:#e74c3c;color:#fff;border-radius:12px;min-width:22px;height:22px;padding:0 6px;font-size:13px;font-weight:bold;display:flex;align-items:center;justify-content:center}
.quote{border-left:3px solid #4a86e8;background:#0001;padding:4px 8px;border-radius:4px;font-size:13px;opacity:.85}
.msg-tools{display:none;gap:4px;margin-top:2px}.message:hover .msg-tools{display:flex}
.msg-tools button{border:0;background:#0002;border-radius:10px;padding:2px 8px;cursor:pointer;font-size:12px}
.edited{font-size:10px;opacity:.6}.recalled{font-style:italic;opacity:.6}
#typing-bar{font-size:13px;color:#fff;padding:2px 16px;min-height:18px;background:#0002}
#reply-bar{display:none;background:#e8eefc;padding:6px 14px;font-size:13px;justify-content:space-between;align-items:center}
#emoji-panel{display:none;position:absolute;bottom:70px;left:10px;right:10px;background:#fff;border-radius:12px;padding:8px;box-shadow:0 4px 14px #0004;flex-wrap:wrap;gap:2px;z-index:12;max-height:160px;overflow:auto}
#emoji-panel span{font-size:26px;cursor:pointer;padding:3px}
body.dark{background:#10141c}
body.dark .container,body.dark #sidebar{background:#1b2130;color:#e5e9f0}
body.dark .list-item{border-color:#2a3246}body.dark .list-item:hover{background:#252d40}
body.dark .item-name{color:#e5e9f0}body.dark .sidebar-section{background:#232b3d;color:#9aa5b8}
body.dark .add-friend-box{background:#1f2636;border-color:#2a3246}
body.dark #chat-window{background:#151a26}body.dark .other .bubble{background:#2a3246;color:#e5e9f0}
body.dark #input-area{background:#1b2130}body.dark #message-input{background:#2a3246;color:#fff;border-color:#3a4560}
body.dark .modal-box{background:#1f2636;color:#e5e9f0}`;
document.head.append(st);

const darkBtn = document.createElement('button');
darkBtn.style.cssText = 'background:none;border:1px solid #fff;color:#fff;padding:3px 8px;border-radius:5px;cursor:pointer;font-size:12px';
const applyDark = on => { document.body.classList.toggle('dark', on); darkBtn.textContent = on ? '☀️' : '🌙'; };
try { applyDark(localStorage.getItem('dark') === '1'); } catch (e) { applyDark(false); }
darkBtn.onclick = () => { const on = !document.body.classList.contains('dark'); applyDark(on); try { localStorage.setItem('dark', on ? '1' : '0'); } catch (e) {} };
document.getElementById('logout-btn').before(darkBtn);

// ---------- 防洗版：5 秒內最多 5 則 ----------
const sendTimes = [];
function canSend() {
  if (isMuted()) return false;
  if (lobbyLocked && !isAdmin && currentChat && currentChat.type === 'public') { toast('🔒 公共聊天室目前已鎖定'); return false; }
  const n = Date.now();
  while (sendTimes.length && n - sendTimes[0] > 5000) sendTimes.shift();
  if (sendTimes.length >= 5) { toast('發太快了，休息一下 🐢'); return false; }
  sendTimes.push(n); return true;
}

// ---------- 跨遊戲金幣 ----------
let chatCoinToday = 0;
function addCoins(n) {
  if (!myUid) return;
  if (typeof G !== 'undefined' && G.running) { G.money += n; G.dirty = true; return; }
  runTransaction(ref(db, `shooter/saves/${myUid}/money`), c => (Number(c) || 0) + n).catch(() => {});
}

