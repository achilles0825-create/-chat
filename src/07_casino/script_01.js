        // ============================================================
        // 🎰 虛擬賭場輪盤（虛擬幣與槍戰共用：shooter/saves/{uid}/money）
        // ============================================================
        (function () {
            const casinoEntry = document.getElementById('casino-entry');
            const casinoWindow = document.getElementById('casino-window');
            const casinoBackBtn = document.getElementById('casino-back-btn');
            const casinoMoneyEl = document.getElementById('casino-money');
            const casinoBalanceEl = document.getElementById('casino-balance');

            const cNumbers = [0,32,15,19,4,21,2,25,17,34,6,27,13,36,11,30,8,23,10,5,24,16,33,1,
                20,14,31,9,22,18,29,7,28,12,35,3,26];
            const cReds = [1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36];
            const cN = cNumbers.length, cStep = 360 / cN;
            const cColorOf = n => n === 0 ? 'green' : cReds.includes(n) ? 'red' : 'black';
            const cFill = { red: '#c8272d', black: '#1a1a1a', green: '#12803c' };
            const cName = { red: '紅', black: '黑', green: '綠' };

            let cMoney = 0, cSpinning = false, cRotation = 0, cMoneyUnsub = null, cBuilt = false;
            const c = id => document.getElementById(id);

            function cPt(r, deg) { const a = (deg - 90) * Math.PI / 180; return [r * Math.cos(a), r * Math.sin(a)]; }
            function cBuildWheel() {
                let s = '<circle r="108" fill="#c49b35"/><circle r="103" fill="#0d0d0b"/>';
                for (let i = 0; i < cN; i++) {
                    const n = cNumbers[i], a0 = i * cStep - cStep / 2, a1 = i * cStep + cStep / 2;
                    const [x0, y0] = cPt(100, a0), [x1, y1] = cPt(100, a1), [x2, y2] = cPt(58, a1), [x3, y3] = cPt(58, a0);
                    s += `<path d="M${x0} ${y0}A100 100 0 0 1 ${x1} ${y1}L${x2} ${y2}A58 58 0 0 0 ${x3} ${y3}Z" fill="${cFill[cColorOf(n)]}" stroke="#0d0d0b" stroke-width=".6"/>`;
                    const [tx, ty] = cPt(86, i * cStep);
                    s += `<text x="${tx}" y="${ty}" transform="rotate(${i * cStep} ${tx} ${ty})" fill="#f3ecd9" font-size="7.5" font-weight="700" text-anchor="middle" dominant-baseline="central">${n}</text>`;
                }
                s += '<circle r="56" fill="#2a2418" stroke="#c49b35" stroke-width="2"/><circle r="8" fill="#c49b35"/>';
                c('c-wheel').innerHTML = s;
                cBuilt = true;
            }

            function cSay(html) { const el = c('c-result'); if (el) el.innerHTML = html; }
            function cSetLocked(v) {
                cSpinning = v;
                casinoBody().querySelectorAll('button,input').forEach(e => e.disabled = v);
            }
            function casinoBody() { return document.getElementById('casino-body'); }

            function cSpin() {
                if (cSpinning || !myUid) return;
                const bet = Math.floor(Number(c('c-bet').value));
                if (!Number.isFinite(bet) || bet < 1) { cSay('請輸入至少 1 枚的下注金額'); return; }
                if (bet > cMoney) { cSay(`虛擬幣不足，目前只有 ${cMoney} 枚`); return; }

                const picked = casinoBody().querySelector('input[name=cc]:checked').value;
                cSetLocked(true);
                cSay('旋轉中…');

                let index = Math.floor(Math.random() * cN);
                const myOdds = allUsersData && allUsersData[myUid] ? allUsersData[myUid].casinoOdds : null;
                if (typeof myOdds === 'number' && myOdds >= 0 && myOdds <= 100) {
                    const win = Math.random() * 100 < myOdds;
                    const pool = [];
                    cNumbers.forEach((n, i) => { if ((cColorOf(n) === picked) === win) pool.push(i); });
                    index = pool[Math.floor(Math.random() * pool.length)];
                }
                const number = cNumbers[index], res = cColorOf(number);
                const target = -index * cStep;
                const delta = (((target - cRotation) % 360) + 360) % 360;
                cRotation += 1800 + delta;
                c('c-wheel').style.transform = `rotate(${cRotation}deg)`;

                runTransaction(ref(db, `shooter/saves/${myUid}/money`), cur => Math.max(0, (Number(cur) || 0) - bet)).catch(() => {});

                setTimeout(() => {
                    let prize = 0;
                    if (picked === res) {
                        prize = res === 'green' ? bet * 36 : bet * 2;
                        runTransaction(ref(db, `shooter/saves/${myUid}/money`), cur => (Number(cur) || 0) + prize).catch(() => {});
                        cSay(`中獎！${number}（${cName[res]}）<br>獲得 ${prize} 枚虛擬幣`);
                    } else {
                        cSay(`結果：${number}（${cName[res]}）<br>這次沒有中獎`);
                    }
                    const row = document.createElement('div');
                    row.innerHTML = `<span class="c-dot" style="background:${cFill[res]};border:1px solid #666"></span>${number}｜押${cName[picked]} ${bet}｜返還 ${prize}`;
                    c('c-history').prepend(row);
                    cSetLocked(false);
                }, 4000);
            }

            function cOpen() {
                if (!myUid) return;
                casinoWindow.style.display = 'flex';
                if (!cBuilt) cBuildWheel();
                if (cMoneyUnsub) cMoneyUnsub();
                cMoneyUnsub = onValue(ref(db, `shooter/saves/${myUid}/money`), snap => {
                    cMoney = Number(snap.val()) || 0;
                    if (casinoMoneyEl) casinoMoneyEl.textContent = `💰 ${cMoney}`;
                    if (casinoBalanceEl) casinoBalanceEl.textContent = cMoney;
                });
            }
            function cClose() {
                if (cSpinning) { toast('旋轉結束後才能離開喔！'); return; }
                casinoWindow.style.display = 'none';
                if (cMoneyUnsub) { cMoneyUnsub(); cMoneyUnsub = null; }
            }

            if (casinoEntry) casinoEntry.addEventListener('click', cOpen);
            if (casinoBackBtn) casinoBackBtn.addEventListener('click', cClose);
            document.addEventListener('click', e => {
                if (!e.target || !e.target.id) return;
                if (e.target.id === 'c-spin') cSpin();
                else if (e.target.id === 'c-half') c('c-bet').value = Math.max(1, Math.floor(Number(c('c-bet').value) / 2));
                else if (e.target.id === 'c-dbl') c('c-bet').value = Math.min(Math.max(cMoney, 1), Math.max(1, Math.floor(Number(c('c-bet').value)) * 2));
                else if (e.target.id === 'c-max') c('c-bet').value = Math.max(cMoney, 1);
                else if (e.target.id === 'c-clear') c('c-history').innerHTML = '';
            });

            onAuthStateChanged(auth, user => { if (!user) cClose(); });
        })();
    
