        // ============================================================
        // 🔫 NEXUS 槍戰
        // ============================================================



        const shooterEntry = document.getElementById('shooter-entry');
        const shooterWindow = document.getElementById('shooter-window');
        const shooterCanvas = document.getElementById('shooter-canvas');
        const sctx = shooterCanvas.getContext('2d');
        const shWrap = document.getElementById('sh-wrap');
        const shChannel = document.getElementById('sh-channel');
        const shOnline = document.getElementById('sh-online');
        const shShop = document.getElementById('sh-shop');
        const shAdmin = document.getElementById('sh-admin');
        const shAdminBtn = document.getElementById('sh-admin-btn');
        const shWeapons = document.getElementById('sh-weapons');

        const S_W = 400, S_H = 640;
        const WEAPONS = {
            pistol:{ name:'手槍', rate:200, color:'#00e5ff' },
            shotgun:{ name:'霰彈', rate:480, color:'#f59e0b' },
            machinegun:{ name:'機槍', rate:70, color:'#facc15' },
            laser:{ name:'雷射', rate:120, color:'#ec4899' },
            rocket:{ name:'火箭', rate:650, color:'#ef4444' },
            railgun:{ name:'電磁砲', rate:800, color:'#a855f7' }
        };
        const WORDER = ['pistol','shotgun','machinegun','laser','rocket','railgun'];
        const MAX_BULLETS = 300, MAX_PARTS = 300, MAX_ENEMIES = 12, SLICE_MS = 1200;

        for (let i = 1; i <= 20; i++) { const o = document.createElement('option'); o.value = i; o.textContent = '頻道 ' + i; shChannel.appendChild(o); }

        const G = {
            ch: 1, joinedCh: null, running: false, raf: null, unsubs: [], hb: null, saveTimer: null,
            me: { x: 185, y: 560, w: 30, h: 30, hp: 100, maxHp: 100, inv: 0 },
            remote: {}, bullets: [], enemies: [], boss: null, drops: [], parts: [], stars: [],
            money: 20, score: 0, kills: 0, weapon: 'pistol',
            wl: { pistol:1, shotgun:1, machinegun:1, laser:1, rocket:1, railgun:1 },
            eq: { armor: 0, speed: 3.5, dbl: false },
            fx: { onekill: false, inv: 0, quick: 0 },
            killSet: new Set(), spawned: new Set(), keys: {}, mouse: { x: 200, y: 300 }, shooting: false,
            joy: null, aimId: null, dead: false, respawn: 0, top: 0, lastShot: 0, tick: 0, bossTick: 0,
            lastBoss: 0, dirty: false, shake: 0, fps: 60, frames: 0, fpsT: 0, shopOpen: false, adminOpen: false
        };
        for (let i = 0; i < 70; i++) G.stars.push({ x: Math.random() * S_W, y: Math.random() * S_H, s: Math.random() * 1.8 + .5, v: Math.random() * 1.2 + .3, a: Math.random() * .7 + .3 });

        const sRoot = () => `shooter/rooms/${G.ch}`;

        function sFit() {
            const r = shWrap.getBoundingClientRect();
            const k = Math.min(r.width / S_W, r.height / S_H);
            shooterCanvas.style.width = Math.floor(S_W * k) + 'px';
            shooterCanvas.style.height = Math.floor(S_H * k) + 'px';
        }
        window.addEventListener('resize', () => { if (shooterWindow.style.display === 'flex') sFit(); });

        function sPos(cx, cy) {
            const r = shooterCanvas.getBoundingClientRect();
            return { x: (cx - r.left) * (S_W / r.width), y: (cy - r.top) * (S_H / r.height) };
        }

        async function sLoadSave() {
            try {
                const d = (await get(ref(db, `shooter/saves/${myUid}`))).val();
                if (d) {
                    G.money = Number(d.money) || 0;
                    if (d.wl) for (const k of WORDER) G.wl[k] = Math.max(1, Number(d.wl[k]) || 1);
                    if (d.eq) { G.eq.armor = Number(d.eq.armor) || 0; G.eq.speed = Number(d.eq.speed) || 3.5; G.eq.dbl = !!d.eq.dbl; }
                }
                G.synced = d ? G.money : 0;
            } catch (e) { G.synced = G.money; console.warn('讀取槍戰存檔失敗', e); }
        }
        // 金幣只寫入「增減量」，才不會蓋掉聊天、賭場或管理員給的金幣
        function sSave() {
            if (!myUid || !G.dirty) return;
            G.dirty = false;
            const delta = G.money - G.synced; G.synced = G.money;
            if (delta) runTransaction(ref(db, `shooter/saves/${myUid}/money`), c => Math.max(0, (Number(c) || 0) + delta)).catch(() => {});
            update(ref(db, `shooter/saves/${myUid}`), { wl: G.wl, eq: G.eq }).catch(() => {});
        }

        function sLeaveRoom() {
            G.unsubs.forEach(u => { try { u(); } catch (e) {} });
            G.unsubs = [];
            if (G.joinedCh != null && myUid) {
                const p = ref(db, `shooter/rooms/${G.joinedCh}/players/${myUid}`);
                try { onDisconnect(p).cancel(); } catch (e) {}
                remove(p).catch(() => {});
            }
            G.joinedCh = null;
        }

        function sJoin(ch) {
            sLeaveRoom();
            G.ch = ch; G.joinedCh = ch;
            G.remote = {}; G.bullets = []; G.enemies = []; G.drops = []; G.parts = []; G.boss = null;
            G.killSet = new Set(); G.spawned = new Set(); G.top = 0; G.lastBoss = 0;
            G.me.hp = G.me.maxHp; G.me.x = 185; G.me.y = 560; G.me.inv = 90;
            G.dead = false; G.score = 0; G.kills = 0;
            shOnline.textContent = '👤 1';

            const root = sRoot();
            const mine = ref(db, `${root}/players/${myUid}`);
            onDisconnect(mine).remove();
            sSync();

            G.unsubs.push(onValue(ref(db, `${root}/players`), snap => {
                const data = snap.val() || {};
                const next = {};
                let top = G.score;
                const now = Date.now();
                for (const id in data) {
                    const p = data[id];
                    if (id === myUid) continue;
                    if (p.updatedAt && now - p.updatedAt > 120000) continue;
                    const old = G.remote[id];
                    next[id] = old
                        ? Object.assign(old, { tx: p.x, ty: p.y, hp: p.hp, score: p.score, name: p.name, color: p.color, adm: p.adm })
                        : { x: p.x, y: p.y, tx: p.x, ty: p.y, hp: p.hp, score: p.score, name: p.name, color: p.color, adm: p.adm };
                    if ((p.score || 0) > top) top = p.score || 0;
                }
                G.remote = next;
                G.top = top;
                shOnline.textContent = '👤 ' + (Object.keys(next).length + 1);
            }));

            G.unsubs.push(onValue(ref(db, `${root}/deadEnemies`), snap => {
                const data = snap.val() || {};
                const now = Date.now();
                for (const id in data) {
                    const ts = data[id];
                    if (typeof ts === 'number' && now - ts > 3600000) { remove(ref(db, `${root}/deadEnemies/${id}`)).catch(() => {}); continue; }
                    if (!G.killSet.has(id)) {
                        G.killSet.add(id);
                        G.enemies = G.enemies.filter(e => e.id !== id);
                    }
                }
            }));

            G.unsubs.push(onValue(ref(db, `${root}/boss`), snap => {
                const b = snap.val();
                if (!b || !b.id || !(b.hp > 0)) { G.boss = null; return; }
                if (!G.boss || G.boss.id !== b.id) {
                    G.boss = { id: b.id, x: b.x, y: b.y, w: 80, h: 80, hp: b.hp, maxHp: b.maxHp, atk: 0, remote: b.owner !== myUid };
                } else {
                    G.boss.hp = b.hp; G.boss.maxHp = b.maxHp;
                    if (G.boss.remote) { G.boss.x = b.x; G.boss.y = b.y; }
                }
            }));
        }

        function sSync(force) {
            const now = Date.now();
            if (force !== true && now - (G.lastSync || 0) < 100) return; // 每秒最多 10 次，減少卡頓
            G.lastSync = now;
            if (!G.joinedCh || !myUid) return;
            set(ref(db, `shooter/rooms/${G.joinedCh}/players/${myUid}`), {
                x: Math.round(G.me.x), y: Math.round(G.me.y), hp: Math.max(0, Math.round(G.me.hp)),
                score: G.score, name: myNickname, color: isAdmin ? '#fbbf24' : '#00e5ff', adm: !!isAdmin, updatedAt: Date.now()
            }).catch(() => {});
        }

        function sTrySpawnBoss(level) {
            const id = 'BOSS_' + level;
            if (G.killSet.has(id)) return;
            const now = Date.now();
            if (now - G.lastBoss < 3000) return;
            G.lastBoss = now;
            runTransaction(ref(db, `${sRoot()}/boss`), cur => {
                if (cur && cur.hp > 0) return;
                return { id, level, x: 160, y: 80, hp: 800 + level * 200, maxHp: 800 + level * 200, owner: myUid, bornAt: Date.now() };
            }).catch(() => {});
        }

        function sKill(e, bonusScore) {
            if (G.killSet.has(e.id)) return;
            G.killSet.add(e.id);
            G.score += bonusScore || 1;
            set(ref(db, `${sRoot()}/deadEnemies/${e.id}`), Date.now()).catch(() => {});
        }

        function sParts(x, y, color, n, sp) {
            sp = sp || 1;
            if (G.parts.length > MAX_PARTS) n = Math.min(n, 2);
            for (let i = 0; i < n; i++) {
                const a = Math.random() * 6.283, v = (Math.random() * 3 + 1) * sp;
                G.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: Math.random() * 18 + 10, max: 28, color, size: Math.random() * 3 + 1 });
            }
        }
        function sBeep(freq, dur) {
            try {
                const ac = sBeep.ac || (sBeep.ac = new (window.AudioContext || window.webkitAudioContext)());
                if (ac.state === 'suspended') ac.resume();
                const o = ac.createOscillator(), g = ac.createGain();
                o.type = 'square'; o.frequency.value = freq; g.gain.value = 0.04;
                o.connect(g); g.connect(ac.destination);
                o.start(); g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur); o.stop(ac.currentTime + dur);
            } catch (e) {}
        }

        function sPushBullet(b) {
            if (G.fx.onekill) b.dmg = 999999;
            if (G.bullets.length >= MAX_BULLETS) G.bullets.shift();
            G.bullets.push(b);
        }
        function sShoot() {
            const now = Date.now();
            const w = G.weapon, cfg = WEAPONS[w], lv = G.wl[w];
            const rate = G.fx.quick > 0 ? cfg.rate / 5 : cfg.rate;
            if (now - G.lastShot < rate) return;
            G.lastShot = now;
            const cx = G.me.x + G.me.w / 2, cy = G.me.y + G.me.h / 2;
            let dx = G.mouse.x - cx, dy = G.mouse.y - cy;
            const len = Math.hypot(dx, dy) || 1;
            const vx = dx / len, vy = dy / len;
            const multi = G.eq.dbl ? 2 : 1;
            sBeep(w === 'rocket' || w === 'railgun' ? 140 : 480, 0.06);
            for (let m = 0; m < multi; m++) {
                const off = (m - (multi - 1) / 2) * 12;
                const ox = cx - vy * off, oy = cy + vx * off;
                if (w === 'pistol') sPushBullet({ x: ox, y: oy, vx: vx * (8 + lv * .6), vy: vy * (8 + lv * .6), dmg: 18 + lv * 4, color: cfg.color, size: 4, type: w });
                else if (w === 'shotgun') for (let i = -2; i <= 2; i++) { const s = i * .15; sPushBullet({ x: ox, y: oy, vx: (vx + s) * (6 + lv * .5), vy: (vy + s) * (6 + lv * .5), dmg: 10 + lv * 2, color: cfg.color, size: 3, type: w }); }
                else if (w === 'machinegun') sPushBullet({ x: ox, y: oy, vx: (vx + (Math.random() - .5) * .1) * (10 + lv * .5), vy: (vy + (Math.random() - .5) * .1) * (10 + lv * .5), dmg: 12 + lv * 2, color: cfg.color, size: 3, type: w });
                else if (w === 'laser') sPushBullet({ x: ox, y: oy, vx: vx * 13, vy: vy * 13, dmg: 8 + lv * 2, color: cfg.color, size: 4, type: w, pierce: true });
                else if (w === 'rocket') sPushBullet({ x: ox, y: oy, vx: vx * 6, vy: vy * 6, dmg: 50 + lv * 15, color: cfg.color, size: 7, type: w, splash: true });
                else if (w === 'railgun') sPushBullet({ x: ox, y: oy, vx: vx * 20, vy: vy * 20, dmg: 90 + lv * 25, color: cfg.color, size: 8, type: w, pierce: true, life: 6 });
            }
            sParts(cx + vx * 14, cy + vy * 14, cfg.color, 3);
            if (w === 'rocket' || w === 'railgun') G.shake = Math.max(G.shake, 4);
        }

        function sRand(slice, salt) { const x = Math.sin(slice * 12.9898 + salt * 78.233) * 43758.5453; return x - Math.floor(x); }
        function sMakeEnemy(slice) {
            const r = sRand(slice, 2);
            let type = 'normal', h = 50, s = 1.3, w = 26;
            if (r < .25) { type = 'fast'; s = 2.4; h = 30; w = 22; }
            else if (r < .45) { type = 'tank'; s = .8; h = 160; w = 36; }
            else if (r < .6) { type = 'shooter'; s = 1.1; }
            return { id: 'E_' + slice, x: sRand(slice, 3) * (S_W - w), y: -40, w, h: w, type, hp: h, maxHp: h, speed: s, cd: 70 };
        }
        function sEnemyDied(e) {
            sParts(e.x + e.w / 2, e.y + e.h / 2, '#ef4444', 10);
            sKill(e, 1);
            G.kills++; G.money += 1; G.dirty = true;
            if (Math.random() < .25) G.drops.push({ x: e.x, y: e.y, kind: Math.random() < .5 ? 'heal' : 'coin' });
        }

        function sUpdate() {
            const me = G.me;
            G.tick++;
            for (const id in G.remote) { const r = G.remote[id]; r.x += (r.tx - r.x) * .3; r.y += (r.ty - r.y) * .3; }
            G.stars.forEach(s => { s.y += s.v; if (s.y > S_H) s.y = 0; });

            if (G.dead) {
                if (--G.respawn <= 0) {
                    me.hp = me.maxHp; me.x = 185; me.y = 560; me.inv = 120; G.dead = false;
                    G.bullets = []; G.enemies = []; G.score = 0; G.kills = 0; sSync();
                }
                return;
            }

            const slice = Math.floor(Date.now() / SLICE_MS);
            if (G.enemies.length < MAX_ENEMIES) {
                for (let s = slice; s > slice - 3; s--) {
                    if (G.spawned.has(s)) continue;
                    G.spawned.add(s);
                    if (G.killSet.has('E_' + s)) continue;
                    if (G.enemies.length >= MAX_ENEMIES) break;
                    const en = sMakeEnemy(s), k = 1 + Math.min(2, G.top / 200);
                    en.hp = en.maxHp = Math.round(en.maxHp * k);
                    G.enemies.push(en);
                }
            }
            if (G.spawned.size > 400) G.spawned = new Set(Array.from(G.spawned).sort((a, b) => b - a).slice(0, 150));

            const bl = Math.floor(G.top / 40);
            if (!G.boss && bl > 0) sTrySpawnBoss(bl);

            let mx = 0, my = 0;
            const K = G.keys;
            if (K.KeyA || K.ArrowLeft) mx -= 1;
            if (K.KeyD || K.ArrowRight) mx += 1;
            if (K.KeyW || K.ArrowUp) my -= 1;
            if (K.KeyS || K.ArrowDown) my += 1;
            if (G.joy) { mx += G.joy.dx; my += G.joy.dy; }
            const ml = Math.hypot(mx, my);
            let moved = false;
            if (ml > 0) {
                const sp = G.eq.speed;
                const k = ml > 1 ? 1 / ml : 1;
                me.x += mx * k * sp; me.y += my * k * sp; moved = true;
            }
            me.x = Math.max(0, Math.min(S_W - me.w, me.x));
            me.y = Math.max(0, Math.min(S_H - me.h, me.y));
            if (moved || G.tick % 6 === 0) sSync();

            let aim = null, best = Infinity;
            if (G.auto) for (const t of G.boss ? [...G.enemies, G.boss] : G.enemies) {
                const d = Math.hypot(t.x - me.x, t.y - me.y);
                if (t.y + t.h > 0 && d < best) { best = d; aim = t; }
            }
            if (aim) { G.mouse.x = aim.x + aim.w / 2; G.mouse.y = aim.y + aim.h / 2; }
            if ((G.shooting || aim) && !G.shopOpen && !G.adminOpen) sShoot();

            for (let i = G.parts.length - 1; i >= 0; i--) { const p = G.parts[i]; p.x += p.vx; p.y += p.vy; if (--p.life <= 0) G.parts.splice(i, 1); }

            const targets = [{ x: me.x, y: me.y }];
            for (const id in G.remote) targets.push({ x: G.remote[id].x, y: G.remote[id].y });
            for (const e of G.enemies) {
                let t = targets[0], md = Infinity;
                for (const tp of targets) { const d = (tp.x - e.x) ** 2 + (tp.y - e.y) ** 2; if (d < md) { md = d; t = tp; } }
                const dx = t.x - e.x, dy = t.y - e.y, dist = Math.hypot(dx, dy) || 1;
                e.x += dx / dist * e.speed; e.y += dy / dist * e.speed;
                if (e.type === 'shooter' && --e.cd <= 0) {
                    if (G.bullets.length < MAX_BULLETS) G.bullets.push({ x: e.x + 10, y: e.y + 10, vx: dx / dist * 4, vy: dy / dist * 4, enemy: true, dmg: 10, color: '#ef4444', size: 4 });
                    e.cd = 70;
                }
                if (me.inv === 0 && e.x < me.x + me.w && e.x + e.w > me.x && e.y < me.y + me.h && e.y + e.h > me.y) {
                    me.hp -= Math.max(3, 14 - G.eq.armor); me.inv = 30; G.shake = Math.max(G.shake, 5);
                    sParts(me.x + 15, me.y + 15, '#ef4444', 8); sBeep(110, 0.05);
                }
            }

            const B = G.boss;
            if (B) {
                if (!B.remote) {
                    let t = { x: me.x, y: me.y }, md = (me.x - B.x) ** 2 + (me.y - B.y) ** 2;
                    for (const id in G.remote) { const r = G.remote[id]; const d = (r.x - B.x) ** 2 + (r.y - B.y) ** 2; if (d < md) { md = d; t = { x: r.x, y: r.y }; } }
                    const dx = t.x - B.x, dy = t.y - B.y, dist = Math.hypot(dx, dy) || 1;
                    B.x += dx / dist * 1; B.y += dy / dist * 1;
                    if (++G.bossTick % 12 === 0) {
                        const bid = B.id, bx = Math.round(B.x), by = Math.round(B.y);
                        runTransaction(ref(db, `${sRoot()}/boss`), cur => { if (!cur || cur.id !== bid) return; cur.x = bx; cur.y = by; return cur; }).catch(() => {});
                    }
                }
                B.atk++;
                const rage = B.hp < B.maxHp / 2;
                if (B.atk % (rage ? 40 : 30) === 0 && G.bullets.length < MAX_BULLETS) {
                    const bx = B.x + 40, by = B.y + 40, base = Math.atan2(me.y + 15 - by, me.x + 15 - bx);
                    for (const off of rage ? [-.5, -.25, 0, .25, .5] : [0])
                        G.bullets.push({ x: bx, y: by, vx: Math.cos(base + off) * 5, vy: Math.sin(base + off) * 5, enemy: true, dmg: rage ? 12 : 18, color: '#ef4444', size: 6 });
                }
            }

        for (let i = G.bullets.length - 1; i >= 0; i--) {
                const b = G.bullets[i];
                if (b.life != null && --b.life <= 0) { G.bullets.splice(i, 1); continue; }
                b.x += b.vx; b.y += b.vy;
                if (b.x < -40 || b.x > S_W + 40 || b.y < -40 || b.y > S_H + 40) { G.bullets.splice(i, 1); continue; }

                if (b.enemy) {
                    if (me.inv === 0 && b.x > me.x && b.x < me.x + me.w && b.y > me.y && b.y < me.y + me.h) {
                        me.hp -= Math.max(3, (b.dmg || 10) - G.eq.armor); me.inv = 25; G.shake = Math.max(G.shake, 3);
                        sParts(me.x + 15, me.y + 15, '#ef4444', 6); sBeep(110, 0.05);
                        G.bullets.splice(i, 1);
                    }
                    continue;
                }

                if (B && b.x > B.x && b.x < B.x + B.w && b.y > B.y && b.y < B.y + B.h) {
                    sParts(b.x, b.y, '#a855f7', 4);
                    if (!b.pierce) G.bullets.splice(i, 1);
                    const hb = { id: B.id, x: B.x, y: B.y }, dmg = b.dmg || 15, root = sRoot();
                    runTransaction(ref(db, `${root}/boss`), cur => {
                        if (!cur || cur.id !== hb.id) return;
                        cur.hp = Math.max(0, cur.hp - dmg); return cur;
                    }).then(res => {
                        const cur = res && res.snapshot ? res.snapshot.val() : null;
                        if (res && res.committed && cur && cur.hp <= 0) {
                            sParts(hb.x + 40, hb.y + 40, '#a855f7', 30, 2); G.shake = 12;
                            G.killSet.add(hb.id);
                            G.score += 40; G.money += 50; G.dirty = true;
                            set(ref(db, `${root}/deadEnemies/${hb.id}`), Date.now()).catch(() => {});
                            remove(ref(db, `${root}/boss`)).catch(() => {});
                            if (G.boss && G.boss.id === hb.id) G.boss = null;
                        }
                    }).catch(() => {});
                    continue;
                }

                let consumed = false;
                for (let j = G.enemies.length - 1; j >= 0; j--) {
                    const e = G.enemies[j];
                    if (b.x > e.x && b.x < e.x + e.w && b.y > e.y && b.y < e.y + e.h) {
                        e.hp -= b.dmg || 15;
                        sParts(b.x, b.y, '#f59e0b', 3);
                        if (b.splash) {
                            sParts(b.x, b.y, '#ef4444', 14, 2); G.shake = Math.max(G.shake, 7); sBeep(90, 0.15);
                            for (const en of G.enemies) if (Math.hypot(en.x - b.x, en.y - b.y) < 90) en.hp -= (b.dmg || 15) * .8;
                        }
                        if (e.hp <= 0) { G.enemies.splice(j, 1); sEnemyDied(e); }
                        if (!b.pierce) { G.bullets.splice(i, 1); consumed = true; break; }
                    }
                }
                if (consumed) continue;
            }

            for (let j = G.enemies.length - 1; j >= 0; j--) if (G.enemies[j].hp <= 0) { const e = G.enemies[j]; G.enemies.splice(j, 1); sEnemyDied(e); }

            for (let i = G.drops.length - 1; i >= 0; i--) {
                const d = G.drops[i];
                d.y += .5;
                if (me.x < d.x + 16 && me.x + me.w > d.x && me.y < d.y + 16 && me.y + me.h > d.y) {
                    if (d.kind === 'heal') me.hp = Math.min(me.maxHp, me.hp + 25); else { G.money += 3; G.dirty = true; }
                    sBeep(660, 0.08); sParts(me.x + 15, me.y + 15, '#38bdf8', 8);
                    G.drops.splice(i, 1);
                } else if (d.y > S_H + 30) G.drops.splice(i, 1);
            }

            if (me.hp > me.maxHp) me.hp = me.maxHp;
            if (me.hp <= 0) { G.dead = true; G.respawn = 180; sSync(true); }
            if (me.inv > 0) me.inv--;
            if (G.fx.inv > 0) { me.inv = Math.max(me.inv, 2); G.fx.inv--; }
            if (G.fx.quick > 0) G.fx.quick--;
        }

        function sDraw() {
            const c = sctx;
            c.save();
            if (G.shake > 0) { c.translate((Math.random() - .5) * G.shake, (Math.random() - .5) * G.shake); G.shake *= .85; if (G.shake < .4) G.shake = 0; }
            c.clearRect(-10, -10, S_W + 20, S_H + 20);
            c.fillStyle = '#050811'; c.fillRect(-10, -10, S_W + 20, S_H + 20);
            c.fillStyle = '#fff';
            for (const s of G.stars) { c.globalAlpha = s.a; c.beginPath(); c.arc(s.x, s.y, s.s, 0, 6.283); c.fill(); }
            c.globalAlpha = 1;
            c.strokeStyle = 'rgba(30,41,59,.4)'; c.lineWidth = 1;
            for (let x = 0; x < S_W; x += 40) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, S_H); c.stroke(); }
            for (let y = 0; y < S_H; y += 40) { c.beginPath(); c.moveTo(0, y); c.lineTo(S_W, y); c.stroke(); }

            for (const p of G.parts) { c.globalAlpha = Math.max(0, p.life / p.max); c.fillStyle = p.color; c.beginPath(); c.arc(p.x, p.y, p.size, 0, 6.283); c.fill(); }
            c.globalAlpha = 1;

            for (const d of G.drops) {
                const col = d.kind === 'heal' ? '#22c55e' : '#facc15';
                c.shadowColor = col; c.shadowBlur = 10; c.fillStyle = col; c.fillRect(d.x, d.y, 16, 16); c.shadowBlur = 0;
                c.fillStyle = '#000'; c.font = 'bold 11px sans-serif'; c.textAlign = 'center'; c.fillText(d.kind === 'heal' ? '+' : '$', d.x + 8, d.y + 12); c.textAlign = 'left';
            }

            for (const id in G.remote) {
                const r = G.remote[id];
                c.fillStyle = r.color || '#a855f7'; c.fillRect(r.x, r.y, 30, 30);
                c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.strokeRect(r.x, r.y, 30, 30);
                c.fillStyle = r.adm ? '#fbbf24' : '#fff'; c.font = '10px sans-serif'; c.textAlign = 'center';
                c.fillText((r.adm ? '👑' : '') + (r.name || '?'), r.x + 15, r.y - 8); c.textAlign = 'left';
                c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(r.x, r.y - 5, 30, 3);
                c.fillStyle = '#22c55e'; c.fillRect(r.x, r.y - 5, 30 * Math.max(0, (r.hp || 0) / 100), 3);
            }

            const me = G.me;
            if (!G.dead && (me.inv % 6 < 3 || me.inv === 0)) {
                const cx = me.x + 15, cy = me.y + 15, dx = G.mouse.x - cx, dy = G.mouse.y - cy, l = Math.hypot(dx, dy) || 1;
                const glow = isAdmin ? '#fbbf24' : '#00e5ff';
                c.fillStyle = glow; c.fillRect(me.x, me.y, me.w, me.h);
                c.strokeStyle = '#fff'; c.lineWidth = 2; c.strokeRect(me.x, me.y, me.w, me.h);
                c.strokeStyle = '#fff';
                c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + dx / l * 22, cy + dy / l * 22); c.stroke();
                c.fillStyle = '#facc15'; c.font = '10px sans-serif'; c.textAlign = 'center';
                c.fillText((isAdmin ? '👑' : '') + (myNickname || ''), cx, me.y - 8); c.textAlign = 'left';
            }

            for (const b of G.bullets) {
                c.fillStyle = b.enemy ? '#ef4444' : b.color;
                c.fillRect(b.x - (b.size || 4) / 2, b.y - (b.size || 4) / 2, b.size || 4, b.size || 4);
            }

            for (const e of G.enemies) {
                c.fillStyle = e.type === 'fast' ? '#f97316' : e.type === 'tank' ? '#991b1b' : e.type === 'shooter' ? '#a855f7' : '#ec4899';
                c.fillRect(e.x, e.y, e.w, e.h);
                c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(e.x, e.y - 6, e.w, 4);
                c.fillStyle = '#22c55e'; c.fillRect(e.x, e.y - 6, e.w * Math.max(0, e.hp / e.maxHp), 4);
            }

            const B = G.boss;
            if (B) {
                c.fillStyle = '#a855f7'; c.fillRect(B.x, B.y, B.w, B.h);
                c.strokeStyle = '#c084fc'; c.lineWidth = 3; c.strokeRect(B.x, B.y, B.w, B.h);
                c.fillStyle = 'rgba(15,23,42,.85)'; c.fillRect(60, 52, 280, 14);
                c.fillStyle = '#a855f7'; c.fillRect(60, 52, 280 * Math.max(0, B.hp / B.maxHp), 14);
                c.strokeStyle = '#fff'; c.lineWidth = 1; c.strokeRect(60, 52, 280, 14);
                c.fillStyle = '#fff'; c.font = 'bold 11px sans-serif'; c.textAlign = 'center'; c.fillText('霸主 BOSS', 200, 48); c.textAlign = 'left';
            }

            c.fillStyle = 'rgba(10,15,29,.9)'; c.fillRect(0, 0, S_W, 36);
            c.fillStyle = '#7f1d1d'; c.fillRect(8, 9, 110, 16);
            c.fillStyle = '#22c55e'; c.fillRect(8, 9, 110 * Math.max(0, me.hp / me.maxHp), 16);
            c.strokeStyle = '#fff'; c.lineWidth = 1; c.strokeRect(8, 9, 110, 16);
            c.fillStyle = '#fff'; c.font = 'bold 11px sans-serif';
            c.fillText('HP ' + Math.max(0, Math.floor(me.hp)), 14, 21);
            c.fillText('分 ' + G.score, 128, 21);
            c.fillText('$' + G.money, 188, 21);
            c.fillText(WEAPONS[G.weapon].name + ' Lv' + G.wl[G.weapon], 245, 21);
            c.fillStyle = '#64748b'; c.font = '10px sans-serif'; c.fillText('FPS ' + G.fps, 352, 21);

            const lb = [{ n: myNickname || '我', s: G.score, me: true }];
            for (const id in G.remote) lb.push({ n: G.remote[id].name || '?', s: G.remote[id].score || 0 });
            lb.sort((a, b) => b.s - a.s);
            c.fillStyle = 'rgba(10,15,30,.6)'; c.fillRect(S_W - 118, 42, 112, 14 + Math.min(3, lb.length) * 14);
            c.font = '10px sans-serif';
            lb.slice(0, 3).forEach((p, i) => { c.fillStyle = p.me ? '#facc15' : '#cbd5e1'; c.fillText((i + 1) + '. ' + String(p.n).slice(0, 8) + ' ' + p.s, S_W - 112, 58 + i * 14); });

            if (G.joy) {
                c.globalAlpha = .35; c.strokeStyle = '#fff'; c.lineWidth = 2;
                c.beginPath(); c.arc(G.joy.ox, G.joy.oy, 34, 0, 6.283); c.stroke();
                c.beginPath(); c.arc(G.joy.ox + G.joy.dx * 28, G.joy.oy + G.joy.dy * 28, 14, 0, 6.283); c.fill();
                c.globalAlpha = 1;
            }

            if (G.dead) {
                c.fillStyle = 'rgba(0,0,0,.8)'; c.fillRect(0, 0, S_W, S_H);
                c.fillStyle = '#ef4444'; c.font = 'bold 26px sans-serif'; c.textAlign = 'center';
                c.fillText('陣亡', S_W / 2, S_H / 2 - 10);
                c.fillStyle = '#fff'; c.font = '14px sans-serif';
                c.fillText('重生倒數 ' + Math.ceil(G.respawn / 60) + ' 秒', S_W / 2, S_H / 2 + 20);
                c.textAlign = 'left';
            }
            c.restore();
        }

        function sLoop(t) {
            if (!G.running) { G.raf = null; return; }
            G.acc = Math.min((G.acc || 0) + t - (G.prev || t), 100); G.prev = t;
            try {
                let n = 0;
                while (G.acc >= 16.6) { sUpdate(); G.acc -= 16.6; n++; }
                if (n) { sDraw(); G.frames++; }
                if (t - G.fpsT > 1000) { G.fps = G.frames; G.frames = 0; G.fpsT = t; }
            } catch (e) { console.error('[shooter]', e); }
            G.raf = requestAnimationFrame(sLoop);
        }

        async function openShooter() {
            if (!myUid) return;
            shooterWindow.style.display = 'flex';
            sFit();
            shAdminBtn.style.display = isAdmin ? 'inline-block' : 'none';
            await sLoadSave();
            G.prev = 0; G.acc = 0;
            if (G.moneyUnsub) G.moneyUnsub();
            G.moneyUnsub = onValue(ref(db, `shooter/saves/${myUid}/money`), snap => {
                if (snap.val() === null) return;
                const v = Number(snap.val()) || 0;
                G.money = v + (G.money - G.synced); G.synced = v;
            });
            sRenderWeapons();
            sJoin(parseInt(shChannel.value, 10) || 1);
            G.running = true;
            if (!G.raf) G.raf = requestAnimationFrame(sLoop);
            G.hb = setInterval(sSync, 15000);
            G.saveTimer = setInterval(sSave, 5000);
        }
        function closeShooter() {
            if (shooterWindow.style.display !== 'flex' && !G.running) return;
            G.running = false;
            if (G.raf) { cancelAnimationFrame(G.raf); G.raf = null; }
            if (G.hb) { clearInterval(G.hb); G.hb = null; }
            if (G.saveTimer) { clearInterval(G.saveTimer); G.saveTimer = null; }
            G.dirty = true; sSave();
            if (G.moneyUnsub) { G.moneyUnsub(); G.moneyUnsub = null; }
            sLeaveRoom();
            G.shooting = false; G.keys = {}; G.joy = null;
            G.shopOpen = false; G.adminOpen = false;
            shShop.style.display = 'none'; shAdmin.style.display = 'none';
            shooterWindow.style.display = 'none';
        }

        shooterEntry.addEventListener('click', openShooter);
        const autoBtn = Object.assign(document.createElement('button'), { className: 'sh-btn', textContent: '🎯 自動：關' });
        autoBtn.onclick = () => { G.auto = !G.auto; autoBtn.textContent = G.auto ? '🎯 自動：開' : '🎯 自動：關'; autoBtn.blur(); };
        document.getElementById('sh-shop-btn').before(autoBtn);
        new ResizeObserver(() => { if (shooterWindow.style.display === 'flex') sFit(); }).observe(shWrap);
        document.getElementById('sh-back-btn').addEventListener('click', closeShooter);
        shChannel.addEventListener('change', () => { if (G.running) sJoin(parseInt(shChannel.value, 10) || 1); });

        function sRenderWeapons() {
            shWeapons.innerHTML = '';
            WORDER.forEach((w, i) => {
                const b = document.createElement('button');
                b.innerHTML = '<span>' + (i + 1) + ' ' + WEAPONS[w].name + '</span>';
                if (w === G.weapon) b.className = 'active';
                b.addEventListener('click', () => { G.weapon = w; sRenderWeapons(); });
                shWeapons.appendChild(b);
            });
        }

        function sRenderShop() {
            document.getElementById('sh-money-txt').textContent = G.money;
            const list = document.getElementById('sh-shop-list');
            list.innerHTML = '';
            const items = [
                { name: '急救包 (+30血)', cost: 8, act: () => { G.me.hp = Math.min(G.me.maxHp, G.me.hp + 30); } },
                ...WORDER.map((w, i) => ({ name: `升級${WEAPONS[w].name} Lv.${G.wl[w] + 1}`, cost: [12, 20, 30, 40, 50, 65][i], act: () => { G.wl[w]++; } })),
                { name: `裝甲 +1（現 ${G.eq.armor}）`, cost: 15, act: () => { G.eq.armor++; } },
                { name: `戰術靴 +0.4 速（現 ${G.eq.speed.toFixed(1)}）`, cost: 20, act: () => { G.eq.speed += .4; } },
                { name: G.eq.dbl ? '雙發晶片（已擁有）' : '雙發晶片', cost: 60, disabled: G.eq.dbl, act: () => { G.eq.dbl = true; } }
            ];
            items.forEach(it => {
                const row = document.createElement('div');
                row.className = 'sh-item';
                const left = document.createElement('div'); left.textContent = it.name;
                const btn = document.createElement('button'); btn.textContent = '$' + it.cost;
                btn.disabled = !!it.disabled || G.money < it.cost;
                btn.addEventListener('click', () => {
                    if (G.money < it.cost) return;
                    G.money -= it.cost; it.act(); G.dirty = true; sSave(); sBeep(660, 0.08); sRenderShop();
                });
                row.append(left, btn);
                list.appendChild(row);
            });
        }
        function sToggleShop(force) {
            G.shopOpen = force != null ? force : !G.shopOpen;
            shShop.style.display = G.shopOpen ? 'flex' : 'none';
            if (G.shopOpen) { G.shooting = false; G.adminOpen = false; shAdmin.style.display = 'none'; sRenderShop(); }
        }
        async function sToggleAdmin(force) {
            if (!isAdmin) return;
            const next = force != null ? force : !G.adminOpen;
            if (next && !G.adminOpen) {
                if (!(await confirmAdminPassword(2, '開啟槍戰管理員特權面板'))) return;
            }
            G.adminOpen = next;
            shAdmin.style.display = G.adminOpen ? 'flex' : 'none';
            if (G.adminOpen) { G.shooting = false; G.shopOpen = false; shShop.style.display = 'none'; }
        }
        document.getElementById('sh-shop-btn').addEventListener('click', () => sToggleShop());
        document.getElementById('sh-shop-close').addEventListener('click', () => sToggleShop(false));
        shAdminBtn.addEventListener('click', () => sToggleAdmin());
        document.getElementById('sh-admin-close').addEventListener('click', () => sToggleAdmin(false));

        const sAdminActs = {
            money: () => { G.money += 500; G.dirty = true; },
            heal: () => { G.me.hp = G.me.maxHp; G.me.inv = Math.max(G.me.inv, 60); },
            invincible: () => { G.fx.inv = 60 * 30; },
            killall: () => { const list = G.enemies; G.enemies = []; list.forEach(sEnemyDied); G.shake = 12; },
            upgrade: () => { WORDER.forEach(w => G.wl[w] += 5); G.dirty = true; },
            onekill: () => { G.fx.onekill = !G.fx.onekill; },
            quick: () => { G.fx.quick = 60 * 10; },
            spawnboss: () => { if (G.boss) return; G.lastBoss = 0; sTrySpawnBoss(Math.max(1, Math.floor(G.top / 40) + 1)); },
            clearboss: () => { remove(ref(db, `${sRoot()}/boss`)).catch(() => {}); G.boss = null; },
            clearroom: () => {
                if (!confirm('清空本頻道的 BOSS 與死亡標記？（不會踢人）')) return;
                update(ref(db, sRoot()), { boss: null, deadEnemies: null }).catch(() => {});
                G.boss = null; G.killSet = new Set(); G.spawned = new Set(); G.enemies = [];
            }
        };
        shAdmin.querySelectorAll('[data-sa]').forEach(btn => btn.addEventListener('click', () => {
            if (!isAdmin) return;
            const f = sAdminActs[btn.dataset.sa];
            if (f) { f(); sBeep(660, 0.06); }
        }));

        document.addEventListener('keydown', e => {
            if (shooterWindow.style.display !== 'flex') return;
            const a = document.activeElement;
            if (a && (a.tagName === 'INPUT' || a.tagName === 'SELECT' || a.tagName === 'TEXTAREA')) return;
            G.keys[e.code] = true;
            if (e.code === 'KeyB') sToggleShop();
            if (e.code === 'KeyK') sToggleAdmin();
            if (e.code === 'Escape') { sToggleShop(false); sToggleAdmin(false); }
            const di = ['Digit1','Digit2','Digit3','Digit4','Digit5','Digit6'].indexOf(e.code);
            if (di >= 0 && !G.shopOpen && !G.adminOpen) { G.weapon = WORDER[di]; sRenderWeapons(); }
            if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
        });
        document.addEventListener('keyup', e => { G.keys[e.code] = false; });
        window.addEventListener('blur', () => { G.keys = {}; G.shooting = false; });

        shooterCanvas.addEventListener('mousemove', e => { const p = sPos(e.clientX, e.clientY); G.mouse.x = p.x; G.mouse.y = p.y; });
        shooterCanvas.addEventListener('mousedown', e => { if (e.button === 0 && !G.shopOpen && !G.adminOpen) G.shooting = true; });
        window.addEventListener('mouseup', e => { if (e.button === 0) G.shooting = false; });

        shooterCanvas.addEventListener('touchstart', e => {
            e.preventDefault();
            for (const t of e.changedTouches) {
                const p = sPos(t.clientX, t.clientY);
                if (p.x < S_W * 0.4 && p.y > S_H * 0.45 && !G.joy) G.joy = { id: t.identifier, ox: p.x, oy: p.y, dx: 0, dy: 0 };
                else if (G.aimId == null) { G.aimId = t.identifier; G.mouse.x = p.x; G.mouse.y = p.y; if (!G.shopOpen && !G.adminOpen) G.shooting = true; }
            }
        }, { passive: false });
        shooterCanvas.addEventListener('touchmove', e => {
            e.preventDefault();
            for (const t of e.changedTouches) {
                const p = sPos(t.clientX, t.clientY);
                if (G.joy && t.identifier === G.joy.id) {
                    G.joy.dx = Math.max(-1, Math.min(1, (p.x - G.joy.ox) / 34));
                    G.joy.dy = Math.max(-1, Math.min(1, (p.y - G.joy.oy) / 34));
                } else if (t.identifier === G.aimId) { G.mouse.x = p.x; G.mouse.y = p.y; }
            }
        }, { passive: false });
        const sTouchEnd = e => {
            for (const t of e.changedTouches) {
                if (G.joy && t.identifier === G.joy.id) G.joy = null;
                if (t.identifier === G.aimId) { G.aimId = null; G.shooting = false; }
            }
        };
        shooterCanvas.addEventListener('touchend', sTouchEnd);
        shooterCanvas.addEventListener('touchcancel', sTouchEnd);

        window.addEventListener('beforeunload', () => { G.dirty = true; sSave(); });

