        // ============================================================
        // 🐠 公共水族缸
        // ============================================================
        let aquariumStarted = false;
        let aquariumAnimId = null;
        let allFishes = {};
        let aqBubbles = [];
        let aqPlants = [];
        let aqBread = null;
        let liveFoods = {}, foodUnsubscribe = null;
        let aquariumUnsubscribe = null;
        let myLastFedAt = 0;

        const aqCtx = aquariumCanvas.getContext('2d');
        aqCtx.imageSmoothingEnabled = false;
        let aqW = 0, aqH = 0;

        function resizeAquarium() {
            const rect = aquariumCanvas.parentElement.getBoundingClientRect();
            const box = aquariumCanvas.parentElement;
            aqW = aquariumCanvas.width = Math.round(Math.max(1800, rect.width * 3));
            aqH = aquariumCanvas.height = Math.max(1, box.clientHeight);
            aquariumCanvas.style.width = aqW + 'px';
            aquariumCanvas.style.height = aqH + 'px';
            aqSyncSlider();
            aqCtx.imageSmoothingEnabled = false;
        }
        window.addEventListener('resize', () => { if (aquariumWindow.style.display === 'flex') resizeAquarium(); });

        function initAquariumScene() {
            resizeAquarium(); aqBubbles = []; aqPlants = []; aqBread = null;
            for (let i = 0; i < 80; i++) aqBubbles.push({ x: Math.random() * aqW, y: Math.random() * aqH, r: 2 + Math.random() * 4, s: 0.5 + Math.random() * 1.2 });
            const plantCount = 30;
            for (let i = 0; i < plantCount; i++) aqPlants.push({ x: 20 + i * (aqW - 40) / (plantCount - 1), h: 50 + Math.random() * (aqH * 0.25), phase: Math.random() * Math.PI * 2 });
        }

        function checkFeedCooldown() {
            const now = new Date();
            const lastFed = new Date(myLastFedAt);

            if (now.getFullYear() === lastFed.getFullYear() &&
                now.getMonth() === lastFed.getMonth() &&
                now.getDate() === lastFed.getDate()) {
                feedFishBtn.disabled = true;
                feedFishBtn.textContent = `⏳ 明天再餵`;
            } else {
                feedFishBtn.disabled = false;
                feedFishBtn.textContent = '🍞 餵飼料';
            }
        }

        function calcFishSize(bornAt) {
            const days = Math.max(0, (Date.now() - (Number(bornAt) || Date.now())) / 86400000);
            return 10 + Math.floor(days / 5) * 5;
        }

        async function ensureMyFishInPublicTank() {
            if (!myUid) return;
            try {
                const snap = await get(ref(db, `aquarium/fishes/${myUid}`));
                const existing = snap.val();

                if (!existing) {
                    const newFish = {
                        ownerName: myNickname,
                        color: `hsl(${Math.random() * 360},70%,60%)`,
                        size: 10,
                        speed: 0.5 + Math.random() * 1.2,
                        dirX: Math.random() < 0.5 ? 1 : -1,
                        dirY: (Math.random() - 0.5) * 0.5,
                        phase: Math.random() * Math.PI * 2,
                        turnCooldown: 0,
                        bornAt: Date.now()
                    };
                    await set(ref(db, `aquarium/fishes/${myUid}`), newFish);
                } else {
                    const newSize = calcFishSize(existing.bornAt || Date.now());
                    if (existing.ownerName !== myNickname || existing.size !== newSize) {
                        await update(ref(db, `aquarium/fishes/${myUid}`), {
                            ownerName: myNickname,
                            size: newSize
                        });
                    }
                }
            } catch (e) { console.warn('建立/更新公共魚失敗', e); }
        }

        function listenPublicTank() {
            if (aquariumUnsubscribe) aquariumUnsubscribe();
            aquariumUnsubscribe = onValue(ref(db, 'aquarium/fishes'), (snapshot) => {
                const previous = allFishes;
                allFishes = snapshot.val() || {};
                for (const [id, fish] of Object.entries(allFishes)) {
                    if (previous[id]) { fish._x = previous[id]._x; fish._y = previous[id]._y; }
                }
                let count = 0;
                for (const uid in allFishes) {
                    const f = allFishes[uid]; count++;
                    if (f._x == null) f._x = Math.random() * (aqW || 300);
                    if (f._y == null) f._y = 60 + Math.random() * Math.max(1, (aqH || 300) - 140);
                    if (f.dirX == null) f.dirX = 1;
                    if (f.dirY == null) f.dirY = 0;

                    if (uid === myUid && f.bornAt) {
                        f.size = calcFishSize(f.bornAt);
                    }
                }
                if (aqFishCount) aqFishCount.textContent = `🐟 ${count} 隻魚`;
            });
        }

        async function loadMyFeedTime() {
            if (!myUid) return;
            try {
                const snap = await get(ref(db, `aquarium/feedLogs/${myUid}`));
                if (snap.exists()) {
                    myLastFedAt = snap.val().lastFedAt || 0;
                } else {
                    myLastFedAt = 0;
                }
                checkFeedCooldown();
            } catch(e) { console.warn(e); }
        }

        feedFishBtn.addEventListener('click', async () => {
            if (feedFishBtn.disabled) return;
            if (liveFoods[myUid]) return;

            try {
                await set(ref(db, `aquarium/foods/${myUid}`), {
                    ownerUid: myUid, x: 0.15 + Math.random() * 0.7,
                    y: 0.2 + Math.random() * 0.5, createdAt: Date.now()
                });
            onDisconnect(ref(db, `aquarium/foods/${myUid}`)).remove().catch(() => {});
            } catch (error) { alert('餵食失敗：' + error.message); return; }

            const now = Date.now();
            myLastFedAt = now;
            checkFeedCooldown();

            try {
                await set(ref(db, `aquarium/feedLogs/${myUid}`), { lastFedAt: now }); addCoins(10);
            } catch(e) { console.warn("無法記錄餵食時間", e); }
        });

        setInterval(checkFeedCooldown, 60000);

        function drawAquarium(t) {
            const g = aqCtx.createLinearGradient(0, 0, 0, aqH);
            g.addColorStop(0, '#0a4d68'); g.addColorStop(1, '#03202e');
            aqCtx.fillStyle = g; aqCtx.fillRect(0, 0, aqW, aqH);

            aqCtx.save(); aqCtx.globalAlpha = 0.08; aqCtx.fillStyle = '#aef';
            for (let i = 0; i < 5; i++) {
                aqCtx.beginPath(); aqCtx.moveTo(aqW * 0.1 + i * aqW * 0.18, 0); aqCtx.lineTo(aqW * 0.18 + i * aqW * 0.18, 0);
                aqCtx.lineTo(aqW * 0.26 + i * aqW * 0.18, aqH); aqCtx.lineTo(aqW * 0.1 + i * aqW * 0.18, aqH); aqCtx.closePath(); aqCtx.fill();
            }
            aqCtx.restore();

            const sg = aqCtx.createLinearGradient(0, aqH - 60, 0, aqH);
            sg.addColorStop(0, '#c2a878'); sg.addColorStop(1, '#8a7350');
            aqCtx.fillStyle = sg; aqCtx.beginPath(); aqCtx.moveTo(0, aqH - 40);
            for (let x = 0; x <= aqW; x += 50) aqCtx.lineTo(x, aqH - 40 + Math.sin(x / 70) * 8);
            aqCtx.lineTo(aqW, aqH); aqCtx.lineTo(0, aqH); aqCtx.closePath(); aqCtx.fill();

            aqCtx.strokeStyle = '#2e8b57'; aqCtx.lineWidth = 6; aqCtx.lineCap = 'round';
            aqPlants.forEach(p => {
                aqCtx.beginPath(); aqCtx.moveTo(p.x, aqH);
                const sway = Math.sin(t / 800 + p.phase) * 15;
                aqCtx.quadraticCurveTo(p.x + sway, aqH - p.h * 0.6, p.x + sway * 1.5, aqH - p.h); aqCtx.stroke();
            });

            aqCtx.fillStyle = 'rgba(200,240,255,0.6)';
            aqBubbles.forEach(b => {
                b.y -= b.s; b.x += Math.sin(t / 300 + b.y / 50) * 0.3;
                if (b.y < -10) { b.y = aqH + 10; b.x = Math.random() * aqW; }
                aqCtx.beginPath(); aqCtx.arc(b.x, b.y, b.r, 0, Math.PI * 2); aqCtx.fill();
            });

            for (const food of Object.values(liveFoods)) {
                aqCtx.save(); aqCtx.font = '26px sans-serif';
                aqCtx.textAlign = 'center'; aqCtx.textBaseline = 'middle';
                aqCtx.fillText('🍞', food.x * aqW, food.y * aqH); aqCtx.restore();
            }

            for (const uid in allFishes) {
                const f = allFishes[uid];
                if (f._x == null) f._x = Math.random() * aqW;
                if (f._y == null) f._y = 60 + Math.random() * Math.max(1, aqH - 140);
                if (f.dirX == null) f.dirX = 1;
                if (f.dirY == null) f.dirY = 0;
                if (f.turnCooldown == null) f.turnCooldown = 0;

                let isChasing = false;
                const food = liveFoods[uid];
                if (food) {
                    isChasing = true;
                    const dx = food.x * aqW - f._x, dy = food.y * aqH - f._y;
                    const distance = Math.hypot(dx, dy);
                    const step = Math.min(4, distance);
                    if (distance > 0) {
                        f._x += dx / distance * step;
                        f._y += dy / distance * step;
                        f.dirX = dx < 0 ? -1 : 1;
                        f.dirY = dy / distance;
                    }
                    if (distance < 10 && uid === myUid && !food._removing) {
                        food._removing = true;
                        remove(ref(db, `aquarium/foods/${uid}`)).catch(error => {
                            food._removing = false; console.warn(error);
                        });
                    }
                }

                if (!isChasing) {
                    f.turnCooldown--;
                    if (f.turnCooldown <= 0) {
                        if (Math.random() < 0.1) f.dirX = Math.random() < 0.5 ? 1 : -1;
                        if (Math.random() < 0.2) f.dirY = (Math.random() - 0.5) * 0.8;
                        f.turnCooldown = 30 + Math.random() * 60;
                    }

                    f._x += (f.speed || 1) * f.dirX;
                    f._y += (f.speed || 1) * f.dirY + Math.sin(t / 500 + (f.phase || 0)) * 0.5;
                }

                if (f._x < 20) { f._x = 20; f.dirX = 1; }
                if (f._x > aqW - 20) { f._x = aqW - 20; f.dirX = -1; }
                if (!isChasing) boatsAffect(f);
                const top = surfaceY() + 25;
                if (f._y < top) { f._y = top; f.dirY = Math.abs(f.dirY) || 0.5; }
                if (f._y > aqH - 50) { f._y = aqH - 50; f.dirY = -Math.abs(f.dirY) || -0.5; }
                if (f.dirX === 0 && f.dirY === 0) f.dirX = 1;

                const s = calcFishSize(f.bornAt) * aqScale();
                aqCtx.save();
                aqCtx.translate(f._x, f._y);
                aqCtx.rotate(Math.atan2(f.dirY || 0, 1) * 0.6 * (f.dirX || 1));
                aqCtx.scale(f.dirX || 1, 1);

                const speciesInfo = tankSpecies.find(item => item.id === f.species);
                const pxArt = FISH_PIXEL_ART[f.species];
                const pxImg = pxArt && FISH_IMG_CACHE[f.species];
                if (pxImg && pxImg.complete && pxImg.naturalWidth > 0) {
                    if (pxArt.flip) aqCtx.scale(-1, 1);
                    const drawH = s * 2.4;
                    const drawW = drawH * (pxImg.naturalWidth / pxImg.naturalHeight);
                    aqCtx.drawImage(pxImg, -drawW / 2, -drawH / 2, drawW, drawH);
                } else if (speciesInfo) {
                    aqCtx.scale(-1, 1);
                    aqCtx.font = `${s * 2.8}px "Segoe UI Emoji", "Apple Color Emoji", sans-serif`;
                    aqCtx.textAlign = 'center'; aqCtx.textBaseline = 'middle';
                    if (speciesInfo.hue != null && 'filter' in aqCtx) aqCtx.filter = `hue-rotate(${speciesInfo.hue}deg)`;
                    aqCtx.fillText(speciesInfo.icon, 0, 0);
                } else {
                const tail = Math.sin(t / 150 + (f.phase || 0)) * 4;
                aqCtx.fillStyle = f.color || '#4af';
                aqCtx.beginPath(); aqCtx.moveTo(-s, 0); aqCtx.lineTo(-s * 1.8, -s * 0.6 + tail); aqCtx.lineTo(-s * 1.8, s * 0.6 + tail); aqCtx.closePath(); aqCtx.fill();

                aqCtx.beginPath(); aqCtx.ellipse(0, 0, s, s * 0.55, 0, 0, Math.PI * 2); aqCtx.fill();

                aqCtx.fillStyle = '#fff'; aqCtx.beginPath(); aqCtx.arc(s * 0.5, -s * 0.15, s * 0.18, 0, Math.PI * 2); aqCtx.fill();
                aqCtx.fillStyle = '#000'; aqCtx.beginPath(); aqCtx.arc(s * 0.55, -s * 0.15, s * 0.08, 0, Math.PI * 2); aqCtx.fill();

                }
                aqCtx.restore();

                if (f.ownerName) {
                    aqCtx.save(); aqCtx.font = 'bold 12px sans-serif'; aqCtx.textAlign = 'center';
                    if (uid === myUid) aqCtx.fillStyle = '#ffe066';
                    else aqCtx.fillStyle = 'rgba(255,255,255,0.85)';
                    aqCtx.fillText(f.ownerName, f._x, f._y - s - 6); aqCtx.restore();
                }
            }
            drawBoats(t);
            aquariumAnimId = requestAnimationFrame(drawAquarium);
        }

        aquariumCanvas.addEventListener('click', e => {
            const r = aquariumCanvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
            const v = boats.find(b => Math.abs(x - b.x) < b.w / 2 && Math.abs(y - b.y) < b.h / 2);
            if (!v) { if (isAdmin) aButton.click(); return; }
            v.until = Date.now() + 5000;
            toast(v.sub ? '🔦 潛水艇開燈，魚兒游過來了！' : '🚤 快艇加速，魚兒快閃！');
        });

        // ===== 船與潛水艇 =====
        const boats = [
            { sub: false, src: 'assets/boat.png', faces: 1, dir: 1, x: 150, y: 0, w: 0, h: 0, until: 0 },
            { sub: true, src: 'assets/submarine.png', faces: -1, dir: -1, x: 600, y: 0, w: 0, h: 0, until: 0 }
        ];
        boats.forEach(b => { b.img = new Image(); b.img.src = b.src; });
        function surfaceY() { return 55 * aqScale(); }
        function boatsAffect(f) {
            for (const b of boats) {
                const dx = f._x - b.x, dy = f._y - b.y, d = Math.hypot(dx, dy) || 1, on = Date.now() < b.until;
                if (b.sub && on) {
                    if (d > b.w * 0.7) { f._x -= dx / d * 2.5; f._y -= dy / d * 2.5; f.dirX = dx > 0 ? -1 : 1; }
                } else {
                    const range = b.w * (on ? 1.8 : 0.8);
                    if (d < range) { const p = on ? 5 : 2; f._x += dx / d * p; f._y += dy / d * p; f.dirX = dx < 0 ? -1 : 1; }
                }
            }
        }
        function drawBoats(t) {
            const c = aqCtx, sy = surfaceY();
            c.save(); c.strokeStyle = 'rgba(190,240,255,.7)'; c.lineWidth = 3; c.beginPath();
            for (let x = 0; x <= aqW; x += 20) c.lineTo(x, sy + Math.sin(x / 40 + t / 400) * 4);
            c.stroke(); c.restore();
            for (const b of boats) {
                if (!b.img.naturalWidth) continue;
                const on = Date.now() < b.until;
                b.w = (b.sub ? 100 : 120) * aqScale(); b.h = b.w * b.img.naturalHeight / b.img.naturalWidth;
                b.x += b.dir * (b.sub ? 0.7 : on ? 4 : 1.3);
                if (b.x > aqW - b.w / 2) { b.x = aqW - b.w / 2; b.dir = -1; }
                if (b.x < b.w / 2) { b.x = b.w / 2; b.dir = 1; }
                b.y = b.sub ? aqH * 0.6 + Math.sin(t / 1500) * aqH * 0.12 : sy - b.h * 0.25 + Math.sin(t / 350) * 3;
                c.save(); c.translate(b.x, b.y);
                if (b.sub && on) { c.fillStyle = 'rgba(255,240,150,.25)'; c.beginPath(); c.moveTo(b.dir * b.w * 0.4, 0); c.lineTo(b.dir * b.w * 1.6, -b.h); c.lineTo(b.dir * b.w * 1.6, b.h); c.fill(); }
                c.fillStyle = 'rgba(255,255,255,.7)';
                for (let i = 1; i <= 5; i++) { const k = (t / 250 + i) % 5; c.beginPath(); c.arc(-b.dir * (b.w * 0.5 + k * 9), (b.sub ? 0 : b.h * 0.3) - (b.sub ? k * 4 : 0), 2 + k * 0.6, 0, Math.PI * 2); c.fill(); }
                c.scale(b.dir * b.faces, 1);
                c.drawImage(b.img, -b.w / 2, -b.h / 2, b.w, b.h);
                c.restore();
            }
        }

        // ===== 下方滑動條 =====
        const aqBox = aquariumCanvas.parentElement;
        aqBox.style.cssText += ';overflow-x:auto;overflow-y:hidden;min-height:0;min-width:0;scrollbar-width:none';
        const aqSlider = document.createElement('input');
        aqSlider.type = 'range'; aqSlider.min = 0; aqSlider.value = 0; aqSlider.setAttribute('aria-label', '左右移動魚缸');
        aqSlider.style.cssText = 'width:100%;height:36px;flex-shrink:0;padding:0 16px;accent-color:#4ac8ff;background:#082b3a';
        aqBox.after(aqSlider);
        function aqSyncSlider() { const box = aquariumCanvas.parentElement; aqSlider.max = Math.max(0, aqW - box.clientWidth); aqSlider.value = box.scrollLeft; }
        aqSlider.oninput = () => { aqBox.scrollLeft = Number(aqSlider.value); };
        aqBox.addEventListener('scroll', () => { aqSlider.value = aqBox.scrollLeft; });

        async function openAquarium() {
            aqFoodsReady = false; AQA.start();
            aquariumWindow.style.display = 'flex';
            if (!aquariumStarted) { initAquariumScene(); aquariumStarted = true; }
            else { resizeAquarium(); }
            await ensureMyFishInPublicTank();
            listenPublicTank();
            if (foodUnsubscribe) foodUnsubscribe();
            foodUnsubscribe = onValue(ref(db, 'aquarium/foods'), snapshot => {
                const nextFoods = snapshot.val() || {};
                if (aqFoodsReady) {
                    for (const k in liveFoods) if (!nextFoods[k]) AQA.munch();
                    for (const k in nextFoods) if (!liveFoods[k]) AQA.plop();
                }
                aqFoodsReady = true;
                liveFoods = nextFoods;
            }, console.error);
            loadMyFeedTime();
            if (!aquariumAnimId) drawAquarium(0);
        }

        function closeAquarium() {
            AQA.stop();
            aquariumWindow.style.display = 'none';
            if (aquariumAnimId) { cancelAnimationFrame(aquariumAnimId); aquariumAnimId = null; }
            if (aquariumUnsubscribe) { aquariumUnsubscribe(); aquariumUnsubscribe = null; }
            if (foodUnsubscribe) { foodUnsubscribe(); foodUnsubscribe = null; }
            liveFoods = {};
            aquariumStarted = false;
        }

        // ---------- 🔊 水族缸音效 ----------
        let aqFoodsReady = false;
        const aqScale = () => Math.max(1, Math.min(aquariumCanvas.parentElement.clientWidth, aqH * 0.65) / 380);

        const AQA = (() => {
          let ac = null, master = null, bus = null, white = null, brown = null, on = false, muted = false, timers = [], ci = 0;
          const R = (a, b) => a + Math.random() * (b - a);
          const later = (fn, ms) => { const t = setTimeout(() => { timers = timers.filter(x => x !== t); if (on) fn(); }, ms); timers.push(t); };
          const CH = [
            [130.81, 196.00, 261.63, 329.63, 493.88],
            [110.00, 164.81, 220.00, 261.63, 392.00],
            [87.31, 130.81, 220.00, 261.63, 329.63],
            [98.00, 146.83, 196.00, 246.94, 293.66]
          ];
          function buffers() {
            const len = ac.sampleRate * 3;
            white = ac.createBuffer(1, len, ac.sampleRate); brown = ac.createBuffer(1, len, ac.sampleRate);
            const w = white.getChannelData(0), b = brown.getChannelData(0); let l = 0;
            for (let i = 0; i < len; i++) { const x = Math.random() * 2 - 1; w[i] = x; l = (l + 0.02 * x) / 1.02; b[i] = l * 3.5; }
          }
          function dest(pan) {
            if (!ac.createStereoPanner) return master;
            const p = ac.createStereoPanner(); p.pan.value = pan; p.connect(master); return p;
          }
          function ambient() {
            const src = ac.createBufferSource(); src.buffer = brown; src.loop = true;
            const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420;
            const g = ac.createGain(); g.gain.value = 0.14;
            const lfo = ac.createOscillator(); lfo.frequency.value = 0.13;
            const lg = ac.createGain(); lg.gain.value = 0.05; lfo.connect(lg); lg.connect(g.gain);
            src.connect(f); f.connect(g); g.connect(master); src.start(); lfo.start();
            const s2 = ac.createBufferSource(); s2.buffer = white; s2.loop = true;
            const f2 = ac.createBiquadFilter(); f2.type = 'bandpass'; f2.frequency.value = 3200; f2.Q.value = 0.5;
            const g2 = ac.createGain(); g2.gain.value = 0.008; s2.connect(f2); f2.connect(g2); g2.connect(master); s2.start();
          }
          function pad(ch, t, dur) {
            ch.forEach((fr, i) => {
              const o = ac.createOscillator(); o.type = i % 2 ? 'sine' : 'triangle'; o.frequency.value = fr; o.detune.value = R(-6, 6);
              const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
              const g = ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.025, t + dur * 0.4); g.gain.linearRampToValueAtTime(0, t + dur + 1);
              o.connect(f); f.connect(g); g.connect(bus); o.start(t); o.stop(t + dur + 1.1);
            });
          }
          function pluck(fr, t, v) {
            const o = ac.createOscillator(), o2 = ac.createOscillator();
            o.type = 'triangle'; o2.type = 'sine'; o.frequency.value = fr; o2.frequency.value = fr * 2;
            const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.2);
            const g2 = ac.createGain(); g2.gain.value = 0.25;
            o.connect(g); o2.connect(g2); g2.connect(g); g.connect(bus);
            o.start(t); o2.start(t); o.stop(t + 2.3); o2.stop(t + 2.3);
          }
          function bar() {
            const t = ac.currentTime + 0.05, ch = CH[ci++ % CH.length];
            pad(ch, t, 8);
            const pat = [0, 1, 2, 3, 4, 3, 2, 1, 2, 3, 4, 3, 2, 1, 0, 1];
            pat.forEach((idx, k) => { if (Math.random() < 0.15) return; pluck(ch[idx] * 2, t + k * 0.5, R(0.035, 0.06)); });
            later(bar, 8000);
          }
          function bubble(t, pan) {
            const o = ac.createOscillator(); o.type = 'sine'; const f = R(500, 1300);
            o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 1.9, t + 0.1);
            const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.06, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
            o.connect(g); g.connect(dest(pan)); o.start(t); o.stop(t + 0.2);
          }
          function bubbles() {
            const n = Math.random() < 0.3 ? (R(2, 5) | 0) : 1;
            for (let i = 0; i < n; i++) bubble(ac.currentTime + i * R(0.07, 0.15), R(-0.8, 0.8));
            later(bubbles, R(500, 2600));
          }
          function swish(pan, vol) {
            const t = ac.currentTime, s = ac.createBufferSource(); s.buffer = white;
            const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.2;
            f.frequency.setValueAtTime(500, t); f.frequency.exponentialRampToValueAtTime(1500, t + 0.25); f.frequency.exponentialRampToValueAtTime(600, t + 0.5);
            const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.15); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
            s.connect(f); f.connect(g); g.connect(dest(pan)); s.start(t, R(0, 2)); s.stop(t + 0.6);
          }
          function swimLoop() {
            swish(R(-1, 1), R(0.03, 0.07));
            const n = Math.max(1, Object.keys(allFishes).length);
            later(swimLoop, R(900, 2800) / Math.sqrt(n));
          }
          function plop() {
            if (!on) return; const t = ac.currentTime, o = ac.createOscillator(); o.type = 'sine';
            o.frequency.setValueAtTime(900, t); o.frequency.exponentialRampToValueAtTime(180, t + 0.2);
            const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
            o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.3);
            for (let i = 0; i < 3; i++) bubble(t + 0.12 + i * 0.09, R(-0.5, 0.5));
          }
          function munch() {
            if (!on) return; const t0 = ac.currentTime, n = 3 + (Math.random() * 2 | 0);
            for (let i = 0; i < n; i++) {
              const t = t0 + i * R(0.08, 0.12), s = ac.createBufferSource(); s.buffer = white;
              const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = R(1200, 2400); f.Q.value = 3;
              const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.22, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
              s.connect(f); f.connect(g); g.connect(master); s.start(t, R(0, 2)); s.stop(t + 0.07);
              const o = ac.createOscillator(); o.type = 'sine';
              o.frequency.setValueAtTime(R(260, 360), t); o.frequency.exponentialRampToValueAtTime(130, t + 0.06);
              const g2 = ac.createGain(); g2.gain.setValueAtTime(0.0001, t); g2.gain.exponentialRampToValueAtTime(0.12, t + 0.005); g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
              o.connect(g2); g2.connect(master); o.start(t); o.stop(t + 0.1);
            }
            bubble(t0 + n * 0.1, R(-0.5, 0.5));
          }
          function start() {
            if (on) return;
            try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
            on = true; if (ac.state === 'suspended') ac.resume();
            buffers();
            master = ac.createGain(); master.gain.value = muted ? 0 : 0.8; master.connect(ac.destination);
            bus = ac.createGain(); bus.connect(master);
            const dl = ac.createDelay(1.5); dl.delayTime.value = 0.42;
            const fb = ac.createGain(); fb.gain.value = 0.45;
            const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2200;
            bus.connect(dl); dl.connect(lp); lp.connect(fb); fb.connect(dl); lp.connect(master);
            ambient(); bar(); later(bubbles, 800); later(swimLoop, 1200);
          }
          function stop() {
            on = false; timers.forEach(clearTimeout); timers = [];
            if (ac) { const a = ac; try { master.gain.setTargetAtTime(0, a.currentTime, 0.2); } catch (e) {} setTimeout(() => a.close().catch(() => {}), 800); ac = null; }
          }
          return {
            start, stop, plop, munch,
            toggle() { muted = !muted; if (master) master.gain.value = muted ? 0 : 0.8; },
            isMuted: () => muted
          };
        })();

        const aqMuteBtn = document.createElement('button');
        aqMuteBtn.className = 'feed-btn'; aqMuteBtn.textContent = '🔊';
        aqMuteBtn.onclick = () => { AQA.toggle(); aqMuteBtn.textContent = AQA.isMuted() ? '🔇' : '🔊'; };
        document.querySelector('#aquarium-window .header-actions').append(aqMuteBtn);

        aquariumEntry.addEventListener('click', openAquarium);
        aquariumBackBtn.addEventListener('click', () => {
            const f = liveFoods[myUid];
            if (f && Date.now() - (f.createdAt || 0) < 60000) { toast('🍞 等魚吃完麵包再離開喔！'); return; }
            if (f) remove(ref(db, `aquarium/foods/${myUid}`)).catch(() => {});
            closeAquarium();
        });

const tankSpecies=[{"id": "puffer", "icon": "🐡", "name": "河豚"}, {"id": "shark", "icon": "🦈", "name": "鯊魚"}, {"id": "dolphin", "icon": "🐬", "name": "海豚"}, {"id": "whale", "icon": "🐳", "name": "鯨魚"}, {"id": "octopus", "icon": "🐙", "name": "章魚"}, {"id": "turtle", "icon": "🐢", "name": "海龜"}, {"id": "shrimp", "icon": "🦐", "name": "小蝦"}, {"id": "squid", "icon": "🦑", "name": "烏賊"}, {"id": "lobster", "icon": "🦞", "name": "龍蝦"}, {"id": "goldfish", "icon": "🐟", "name": "金魚", "hue": 180}, {"id": "carp", "icon": "🐟", "name": "青魚", "hue": 250}, {"id": "salmon", "icon": "🐟", "name": "鮭魚", "hue": 130}, {"id": "tuna", "icon": "🐟", "name": "鮪魚", "hue": 20}, {"id": "sardine", "icon": "🐟", "name": "沙丁魚", "hue": 300}, {"id": "swordfish", "icon": "🐟", "name": "旗魚", "hue": 60}, {"id": "angelfish", "icon": "🐠", "name": "神仙魚", "hue": 60}, {"id": "whiteshark", "icon": "🦈", "name": "大白鯊", "hue": 0}, {"id": "hammerhead", "icon": "🦈", "name": "錘頭鯊", "hue": 60}, {"id": "whaleshark", "icon": "🦈", "name": "鯨鯊", "hue": 160}, {"id": "tigershark", "icon": "🦈", "name": "虎鯊", "hue": 30}, {"id": "oarfish", "icon": "🐟", "name": "皇帶魚"}, {"id": "stingray", "icon": "🐟", "name": "魟魚"}];

/* ===== 魚的像素圖（程式即時繪製，不需外部圖片） ===== */
const FISH_GW = 40, FISH_GH = 24, FISH_SC = 4;
const FISH_SPEC = {
  puffer:    { k:'puffer', b:'#e7c158', l:'#fff1c0', f:'#d89b3a' },
  shark:     { k:'shark', b:'#5f7fa0', l:'#e4edf5' },
  whiteshark:{ k:'shark', b:'#8d9aa6', l:'#f4f7fa' },
  tigershark:{ k:'shark', b:'#6f8aa0', l:'#dfe8ee', stripes:true },
  whaleshark:{ k:'shark', b:'#35588a', l:'#cfe0ef', dots:true },
  hammerhead:{ k:'shark', b:'#6a7f93', l:'#e6edf2', hammer:true },
  dolphin:   { k:'dolphin', b:'#6aa0cf', l:'#e8f3fb' },
  whale:     { k:'fish', rx:15, ry:8, tail:'fork', tl:8, dorsal:1, vent:0, b:'#3d6ea8', l:'#cfe3f5', f:'#2f5a8c' },
  octopus:   { k:'octopus', b:'#d6567a', l:'#f08aa8' },
  turtle:    { k:'turtle', b:'#3f9a5a', l:'#9ad37a', s:'#b9c96a' },
  shrimp:    { k:'shrimp', b:'#ff9b6a', l:'#ffd0b0' },
  squid:     { k:'squid', b:'#d98aa8', l:'#f3c6d6' },
  lobster:   { k:'lobster', b:'#d8452f', l:'#f08a6a' },
  goldfish:  { k:'fish', rx:10, ry:7, tail:'fan', tl:9, dorsal:5, vent:4, b:'#ff9a2f', l:'#ffd07a', f:'#ff7a1c' },
  carp:      { k:'fish', rx:12, ry:6, tail:'fork', tl:7, dorsal:4, vent:3, b:'#6f8f5a', l:'#c9d6a0', f:'#586d44' },
  salmon:    { k:'fish', rx:12, ry:6, tail:'fork', tl:7, dorsal:3, vent:3, b:'#9fb3c4', l:'#f2b8a0', f:'#6f8296', patches:[{x:17,y:9,r:1,c:'#334'},{x:21,y:10,r:1,c:'#334'},{x:25,y:9,r:1,c:'#334'},{x:19,y:12,r:1,c:'#334'}] },
  tuna:      { k:'fish', rx:13, ry:6, tail:'fork', tl:9, dorsal:4, vent:3, b:'#2f5f8f', l:'#d8e4ee', f:'#f0c53a' },
  sardine:   { k:'fish', rx:11, ry:4, tail:'fork', tl:7, dorsal:2, vent:2, b:'#8fb0c9', l:'#eef4f8', f:'#6a8aa5', patches:[{x:19,y:11,r:1,c:'#34506a'},{x:23,y:11,r:1,c:'#34506a'},{x:15,y:11,r:1,c:'#34506a'}] },
  swordfish: { k:'fish', cx:17, rx:10, ry:5, tail:'fork', tl:8, dorsal:6, vent:2, b:'#4a6fa3', l:'#cfd9e6', f:'#35507a', sword:true },
  angelfish: { k:'fish', cx:20, rx:7, ry:8, tail:'tri', tl:6, dorsal:3, vent:3, b:'#e8e3c8', l:'#ffffff', f:'#d9c36a', stripes:[19,23], sc:'#222' },
  oarfish:   { k:'oar', b:'#cfd6de', l:'#f2f5f8', f:'#e5322d' }
};

function makeFishGrid(id) {
  const o = FISH_SPEC[id]; if (!o) return null;
  const W = FISH_GW, H = FISH_GH;
  let g = Array.from({ length: H }, () => Array(W).fill(null));
  const OUT = '#12202e', WH = '#ffffff', BK = '#111111';
  const px = (x, y, c) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && x < W && y >= 0 && y < H) g[y][x] = c; };
  const ell = (cx, cy, rx, ry, c) => { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const dx = (x - cx) / rx, dy = (y - cy) / ry; if (dx * dx + dy * dy <= 1) g[y][x] = c; } };
  const inPoly = (x, y, p) => { let r = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const xi = p[i][0], yi = p[i][1], xj = p[j][0], yj = p[j][1]; if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) r = !r; } return r; };
  const poly = (p, c) => { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (inPoly(x + .5, y + .5, p)) g[y][x] = c; };
  const line = (x0, y0, x1, y1, c, th) => { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) || 1; for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n; px(x, y, c); if (th) px(x, y + 1, c); } };
  const paintOn = (cx, cy, r, c, base) => { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const dx = x - cx, dy = y - cy; if (dx * dx + dy * dy <= r * r && g[y][x] === base) g[y][x] = c; } };
  const belly = (cx, cy, ry, c, from) => { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (g[y][x] === o.b && y > cy + ry * (from || .3)) g[y][x] = c; };
  const outline = () => { const m = g.map(r => r.slice()); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!g[y][x]) { if ((y > 0 && g[y - 1][x]) || (y < H - 1 && g[y + 1][x]) || (x > 0 && g[y][x - 1]) || (x < W - 1 && g[y][x + 1])) m[y][x] = OUT; } g = m; };
  const eye = (x, y, big) => { px(x, y, WH); px(x + 1, y, BK); if (big) { px(x, y - 1, WH); px(x + 1, y - 1, WH); px(x, y + 1, WH); px(x + 1, y + 1, BK); } };

  if (o.k === 'fish') {
    const cx = o.cx || 22, cy = 12, rx = o.rx, ry = o.ry, tl = o.tl, tc = o.yTail ? o.f : o.f;
    const tx = cx - rx;
    if (o.tail === 'fork') poly([[tx + 3, cy], [tx - tl, cy - tl * .65], [tx - tl + 3, cy], [tx - tl, cy + tl * .65]], tc);
    else if (o.tail === 'tri') poly([[tx + 3, cy - 2], [tx - tl, cy - tl * .7], [tx - tl, cy + tl * .7], [tx + 3, cy + 2]], tc);
    else ell(tx - tl / 2 + 1, cy, tl / 2 + 2, Math.min(tl * .6, 9), tc);
    if (o.dorsal > 0) poly([[cx - 6, cy - ry + 1], [cx - 1, cy - ry - o.dorsal], [cx + 5, cy - ry + 1]], o.f);
    if (o.vent > 0) poly([[cx - 3, cy + ry - 1], [cx - 6, cy + ry + o.vent], [cx + 3, cy + ry - 1]], o.f);
    if (o.sword) poly([[cx + rx - 1, cy - 1], [cx + rx + 7, cy], [cx + rx - 1, cy + 1]], '#cfd9e6');
    ell(cx, cy, rx, ry, o.b);
    if (o.l) belly(cx, cy, ry, o.l, .35);
    if (o.stripes) for (const sx of o.stripes) for (let y = 0; y < H; y++) for (let x = sx; x < sx + 2; x++) if (g[y][x] === o.b || g[y][x] === o.l) g[y][x] = o.sc;
    if (o.patches) for (const p of o.patches) paintOn(p.x, p.y, p.r, p.c, o.b);
    px(cx + rx - 2, cy + 1, o.l || o.b);
    outline();
    eye(cx + rx - 4, cy - 2, ry >= 8);
  } else if (o.k === 'shark') {
    const ham = !!o.hammer;
    poly([[8, 12], [0, 3], [4, 12], [0, 21]], o.b);
    ell(20, 12, ham ? 13 : 15, 5, o.b);
    if (!ham) poly([[31, 9], [38, 13], [31, 15]], o.b);
    poly([[16, 8], [21, 1], [25, 8]], o.b);
    poly([[19, 15], [14, 21], [24, 16]], o.b);
    belly(20, 12, 5, o.l, .15);
    if (ham) { for (let y = 5; y <= 19; y++) for (let x = 31; x <= 35; x++) g[y][x] = o.b; }
    if (o.stripes) for (let x = 12; x < 28; x += 4) for (let y = 7; y < 12; y++) if (g[y][x] === o.b) g[y][x] = '#3d5568';
    if (o.dots) for (const [x, y] of [[14, 9], [18, 11], [22, 9], [26, 11], [16, 13], [24, 13], [20, 8]]) if (g[y][x] === o.b) g[y][x] = '#e8f0f8';
    for (let y = 9; y < 13; y++) px(26, y, '#2a3d52');
    outline();
    if (ham) { px(35, 6, WH); px(36, 6, BK); px(35, 18, WH); px(36, 18, BK); } else eye(30, 10);
  } else if (o.k === 'dolphin') {
    poly([[8, 12], [2, 6], [5, 12], [2, 18]], o.b);
    ell(18, 12, 13, 5, o.b);
    poly([[28, 10], [37, 12], [28, 14]], o.b);
    poly([[14, 8], [19, 2], [23, 8]], o.b);
    poly([[19, 15], [14, 21], [23, 16]], o.b);
    belly(18, 12, 5, o.l, .15);
    outline(); eye(26, 10);
  } else if (o.k === 'octopus') {
    ell(20, 9, 9, 7, o.b);
    for (let i = 0; i < 6; i++) { const x0 = 11 + i * 3.4; for (let y = 14; y < 23; y++) { const x = x0 + Math.sin((y + i) * .9) * 1.6; px(x, y, o.b); px(x + 1, y, o.b); } }
    for (const [x, y] of [[16, 5], [20, 4], [24, 5], [22, 7]]) px(x, y, o.l);
    outline(); eye(15, 9, true); eye(22, 9, true);
  } else if (o.k === 'turtle') {
    ell(20, 11, 11, 8, o.b);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (g[y][x] === o.b && y > 12) g[y][x] = null;
    ell(20, 12, 11, 4, o.b);
    for (const [x, y] of [[15, 8], [20, 7], [25, 8], [17, 11], [23, 11]]) paintOn(x, y, 2, o.l, o.b);
    poly([[14, 15], [9, 22], [19, 17]], o.s);
    poly([[27, 15], [31, 22], [22, 17]], o.s);
    poly([[10, 12], [4, 14], [10, 15]], o.s);
    ell(33, 11, 4, 3, o.s);
    outline(); eye(34, 10);
  } else if (o.k === 'shrimp') {
    poly([[3, 14], [0, 9], [6, 14], [0, 20], [3, 14]], o.b);
    for (let i = 0; i <= 10; i++) { const t = i / 10; ell(6 + t * 24, 15 - Math.sin(t * Math.PI * .9) * 8, 2.4 + t * 1.8, 2.2 + t * 1.6, i % 2 ? o.b : o.l); }
    line(33, 10, 39, 6, o.b); line(33, 12, 39, 14, o.b);
    for (let x = 12; x < 28; x += 3) px(x, 20, o.l);
    outline(); eye(32, 10);
  } else if (o.k === 'squid') {
    poly([[2, 12], [12, 6], [24, 6], [24, 18], [12, 18]], o.b);
    poly([[2, 12], [8, 3], [12, 6]], o.l);
    poly([[2, 12], [8, 21], [12, 18]], o.l);
    ell(26, 12, 3, 5, o.b);
    for (const y of [9, 11, 13, 15]) line(29, y, 38, y + (y - 12) * .6, o.l);
    outline(); eye(25, 10, true);
  } else if (o.k === 'lobster') {
    poly([[9, 12], [2, 7], [2, 17]], o.l);
    ell(18, 12, 10, 4, o.b);
    for (let x = 12; x < 26; x += 3) for (let y = 8; y < 17; y++) if (g[y][x] === o.b) g[y][x] = o.l;
    line(27, 10, 32, 7, o.b, true); line(27, 14, 32, 17, o.b, true);
    ell(34, 6, 4, 3, o.b); ell(34, 18, 4, 3, o.b); px(37, 6, null); px(37, 18, null);
    for (let x = 14; x < 25; x += 3) line(x, 16, x - 1, 20, o.b);
    line(28, 11, 39, 3, o.l); line(28, 13, 39, 21, o.l);
    outline(); eye(27, 10);
  } else if (o.k === 'puffer') {
    poly([[12, 12], [5, 8], [5, 16]], o.f);
    ell(21, 12, 10, 10, o.b);
    belly(21, 12, 10, o.l, .25);
    for (let a = 0; a < 6.283; a += .55) { const x = 21 + Math.cos(a) * 11.5, y = 12 + Math.sin(a) * 11.5; if (Math.cos(a) > -.5) px(x, y, o.f); }
    poly([[20, 12], [14, 16], [20, 17]], o.f);
    outline(); eye(27, 8, true); px(31, 13, '#a0522d');
  } else if (o.k === 'oar') {
    ell(20, 12, 17, 3.2, o.b);
    for (let x = 4; x < 34; x++) { px(x, 8, o.f); if (x % 2 === 0) px(x, 7, o.f); if (x % 3 === 0) px(x, 6, o.f); }
    poly([[3, 12], [0, 8], [0, 16]], o.f);
    belly(20, 12, 3, o.l, 0);
    outline(); eye(31, 11);
  }
  return g;
}

function fishGridToURL(g) {
  const c = document.createElement('canvas');
  c.width = FISH_GW * FISH_SC; c.height = FISH_GH * FISH_SC;
  const x = c.getContext('2d');
  for (let yy = 0; yy < FISH_GH; yy++) for (let xx = 0; xx < FISH_GW; xx++) {
    if (g[yy][xx]) { x.fillStyle = g[yy][xx]; x.fillRect(xx * FISH_SC, yy * FISH_SC, FISH_SC, FISH_SC); }
  }
  return c.toDataURL('image/png');
}

const FISH_PIXEL_ART = {};
for (const _id in FISH_SPEC) {
  try { FISH_PIXEL_ART[_id] = { flip: false, src: fishGridToURL(makeFishGrid(_id)) }; }
  catch (e) { console.warn('魚圖產生失敗', _id, e); }
}

/*OVR_START*/
FISH_PIXEL_ART.tigershark = { flip: false, src: "assets/fish/tigershark.png" };
FISH_PIXEL_ART.puffer = { flip: true, src: "assets/fish/puffer.png" };
FISH_PIXEL_ART.shark = { flip: true, src: "assets/fish/shark.png" };
FISH_PIXEL_ART.dolphin = { flip: true, src: "assets/fish/dolphin.png" };
FISH_PIXEL_ART.whale = { flip: true, src: "assets/fish/whale.png" };
FISH_PIXEL_ART.octopus = { flip: false, src: "assets/fish/octopus.png" };
FISH_PIXEL_ART.shrimp = { flip: true, src: "assets/fish/shrimp.png" };
FISH_PIXEL_ART.turtle = { flip: true, src: "assets/fish/turtle.png" };
FISH_PIXEL_ART.squid = { flip: true, src: "assets/fish/squid.png" };
FISH_PIXEL_ART.lobster = { flip: false, src: "assets/fish/lobster.png" };
FISH_PIXEL_ART.goldfish = { flip: true, src: "assets/fish/goldfish.png" };
FISH_PIXEL_ART.carp = { flip: true, src: "assets/fish/carp.png" };
FISH_PIXEL_ART.salmon = { flip: true, src: "assets/fish/salmon.png" };
FISH_PIXEL_ART.tuna = { flip: true, src: "assets/fish/tuna.png" };
FISH_PIXEL_ART.sardine = { flip: true, src: "assets/fish/sardine.png" };
FISH_PIXEL_ART.swordfish = { flip: true, src: "assets/fish/swordfish.png" };
FISH_PIXEL_ART.whiteshark = { flip: true, src: "assets/fish/whiteshark.png" };
FISH_PIXEL_ART.hammerhead = { flip: true, src: "assets/fish/hammerhead.png" };
FISH_PIXEL_ART.whaleshark = { flip: true, src: "assets/fish/whaleshark.png" };
FISH_PIXEL_ART.angelfish = { flip: true, src: "assets/fish/angelfish.png" };
FISH_PIXEL_ART.stingray = { flip: true, src: "assets/fish/stingray.png" };
FISH_PIXEL_ART.oarfish = { flip: false, src: "assets/fish/oarfish.png" };
/*OVR_END*/
const FISH_IMG_CACHE={};
for(const _sid in FISH_PIXEL_ART){const _im=new Image();_im.src=FISH_PIXEL_ART[_sid].src;FISH_IMG_CACHE[_sid]=_im;}

const aTools=document.createElement('div');aTools.className='a-tools';const aLabel=document.createElement('label');aLabel.textContent='🧬 我的品種：';const aSelect=document.createElement('select');for(const bio of [{id:'original',icon:'',name:'原本彩色魚'},...tankSpecies]){const o=document.createElement('option');o.value=bio.id;o.textContent=bio.icon+' '+bio.name;aSelect.append(o);}aLabel.append(aSelect);const aColorLabel=document.createElement('label');aColorLabel.textContent='🎨 換色 ';const aColor=document.createElement('input');aColor.type='color';aColor.value='#44aaff';aColorLabel.append(aColor);const aHint=document.createElement('span');aHint.textContent='每5天大小增加5，無上限。圖示品種配色固定。';aHint.style.fontSize='11px';aTools.append(aLabel,aColorLabel,aHint);aquariumWindow.insertBefore(aTools,aquariumCanvas.parentElement);
async function aSave(data){if(!myUid)return;try{await ensureMyFishInPublicTank();await update(ref(db,`aquarium/fishes/${myUid}`),data);}catch(e){alert('更新失敗：'+e.message);}}
aSelect.onchange=()=>aSave({species:aSelect.value});aColor.onchange=()=>aSave({color:aColor.value});
let aOwnUnsub=null,aFeedUnsub=null;
onAuthStateChanged(auth,user=>{if(aOwnUnsub)aOwnUnsub();if(aFeedUnsub)aFeedUnsub();if(!user)return;aOwnUnsub=onValue(ref(db,`aquarium/fishes/${user.uid}`),snap=>{const f=snap.val()||{};aSelect.value=tankSpecies.some(b=>b.id===f.species)?f.species:'original';if(/^#[0-9a-f]{6}$/i.test(f.color||''))aColor.value=f.color;},console.error);aFeedUnsub=onValue(ref(db,`aquarium/feedLogs/${user.uid}`),snap=>{myLastFedAt=Number(snap.val()?.lastFedAt)||0;checkFeedCooldown();},console.error);});
const aOverlay=document.createElement('div');aOverlay.id='a-overlay';aOverlay.innerHTML='<section class="a-panel" role="dialog" aria-modal="true" aria-label="魚群設定"><h3>⚙️ 魚群設定</h3><div id="a-grid"></div><footer><button type="button">關閉</button></footer></section>';document.body.append(aOverlay);const aGrid=document.getElementById('a-grid'),aButton=document.createElement('button');aButton.className='feed-btn';aButton.textContent='⚙️ 魚群設定';aButton.style.cssText='display:none;background:#5268b5';document.querySelector('#aquarium-window .header-actions').append(aButton);
let aUnsub=null,aData={},aBusy=false;const aDay=86400000;
function aAge(f){return Math.max(0,Math.floor((Date.now()-(Number(f.bornAt)||Date.now()))/aDay));}
function aClose(){aOverlay.style.display='none';if(aUnsub){aUnsub();aUnsub=null;}}
function aAccess(){aButton.style.display=auth.currentUser&&isAdmin?'inline-block':'none';if(!auth.currentUser||!isAdmin)aClose();}onAuthStateChanged(auth,aAccess);loginBtn.addEventListener('click',aAccess);logoutBtn.addEventListener('click',aClose);
async function aRun(fn){if(!isAdmin||!myUid||aBusy)return;aBusy=true;aGrid.querySelectorAll('button,input').forEach(b=>b.disabled=true);try{await fn();}catch(e){alert(e.message);}finally{aBusy=false;aRender();}}
function aBtn(text,cls,fn){const b=document.createElement('button');b.type='button';b.textContent=text;b.className=cls;b.disabled=aBusy;b.onclick=()=>aRun(fn);return b;}
async function aSetAge(uid,days){if(!Number.isInteger(days)||days<0||days>36500)throw Error('請輸入0～36500的整數天數');const r=ref(db,`aquarium/fishes/${uid}`);if(!(await get(r)).exists())throw Error('魚已不存在');const bornAt=Date.now()-days*aDay;await update(r,{bornAt,size:calcFishSize(bornAt)});}
async function aShift(uid,n){const snap=await get(ref(db,`aquarium/fishes/${uid}`));if(!snap.exists())throw Error('魚已不存在');await aSetAge(uid,Math.max(0,Math.min(36500,aAge(snap.val())+n)));}
function aRender(){if(aGrid.contains(document.activeElement)&&document.activeElement.matches('input')&&!aBusy)return;aGrid.replaceChildren();if(!Object.keys(aData).length){aGrid.textContent='目前沒有魚';return;}for(const [uid,f] of Object.entries(aData)){const card=document.createElement('article');card.className='a-card';const name=document.createElement('p');name.textContent='魚主人：'+(f.ownerName||'未命名玩家');name.style.fontWeight='bold';const age=document.createElement('p');age.textContent='魚齡：'+aAge(f)+' 天';const bio=tankSpecies.find(b=>b.id===f.species),type=document.createElement('p');type.textContent='品種：'+(bio?bio.icon+' '+bio.name:'原本彩色魚');const reset=aBtn('取消今日餵食，允許重新餵食','a-reset',async()=>{if(confirm('取消餵食並允許重新餵食？'))await update(ref(db),{[`aquarium/feedLogs/${uid}`]:null,[`aquarium/foods/${uid}`]:null});});const label=document.createElement('p');label.textContent='調整魚齡';const row=document.createElement('div');row.className='a-row';const input=document.createElement('input');input.type='number';input.min='0';input.max='36500';input.step='1';input.value=String(aAge(f));input.disabled=aBusy;input.setAttribute('aria-label','魚齡天數');input.onchange=()=>{const days=Number(input.value);if(input.value.trim()===''||!Number.isInteger(days)||days<0||days>36500){alert('請輸入0～36500的整數天數');input.value=String(aAge(f));return;}if(days!==aAge(f))aRun(()=>aSetAge(uid,days));};input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();input.blur();}};const unit=document.createElement('span');unit.textContent='天';row.append(aBtn('−1 天','',()=>aShift(uid,-1)),input,unit,aBtn('＋1 天','',()=>aShift(uid,1)));const del=aBtn('🗑️ 刪除這隻魚','a-delete',async()=>{if(confirm('確定刪除這隻魚？原資料無法復原。'))await update(ref(db),{[`aquarium/fishes/${uid}`]:null,[`aquarium/foods/${uid}`]:null});});card.append(name,age,type,reset,label,row,del);aGrid.append(card);}}
aButton.onclick=async()=>{if(!isAdmin||!myUid)return;if(!(await confirmAdminPassword(3,'開啟水族缸管理面板')))return;aClose();aOverlay.style.display='flex';aGrid.textContent='載入中…';aUnsub=onValue(ref(db,'aquarium/fishes'),snap=>{aData=snap.val()||{};aRender();},e=>{aGrid.textContent=e.message;});};aOverlay.querySelector('footer button').onclick=aClose;aOverlay.onclick=e=>{if(e.target===aOverlay)aClose();};document.addEventListener('keydown',e=>{if(e.key==='Escape')aClose();});aAccess();

