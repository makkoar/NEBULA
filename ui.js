/* --- START OF FILE ui.js --- */

/* --- КОНТРОЛЛЕР ИНТЕРФЕЙСА --- */
class UI {
    constructor() {
        this.els = {
            energy: document.getElementById('energyDisplay'),
            eps: document.getElementById('epsDisplay'),
            dust: document.getElementById('dustDisplay'),
            sysName: document.getElementById('systemNameDisplay'),
            sysIcon: document.getElementById('sysIcon'),
            solar: document.getElementById('solarSystem'),
            prestigeBtn: document.getElementById('prestigeAlert')
        };
    }

    init() {
        // Динамическое внедрение вкладки модификаций
        this.injectSystemTab();

        this.renderShop();
        this.renderUpgrades();
        this.renderVoidShop();
        this.renderMap();
        this.renderModules();
        this.renderResearch();
        
        const coreBtn = document.getElementById('coreButton');
        if(coreBtn) coreBtn.addEventListener('mousedown', (e) => { game.clickCore(e); e.preventDefault(); });
        
        this.addSettingsButtons();

        // Обновление интерфейса каждые 200 мс
        setInterval(() => this.updateSlow(), 200);
    }

    injectSystemTab() {
        const tabsContainer = document.querySelector('.tabs');
        if (tabsContainer && !document.getElementById('tab-sys')) {
            const btn = document.createElement('button');
            btn.className = 'tab-btn';
            btn.id = 'tab-sys';
            btn.textContent = 'МОДИФИКАЦИИ';
            btn.onclick = () => this.switchTab('system');
            tabsContainer.appendChild(btn);

            const shopSection = document.querySelector('.shop-section');
            const panel = document.createElement('div');
            panel.id = 'systemPanel';
            panel.className = 'panel-content hidden';
            shopSection.appendChild(panel);
        }
    }

    addSettingsButtons() {
        const header = document.querySelector('.header-group:last-child');
        if(!header) return;
        
        const oldTools = header.querySelector('.tools-container');
        if(oldTools) oldTools.remove();

        const div = document.createElement('div');
        div.className = 'tools-container';
        div.style.display = 'flex'; div.style.gap = '5px'; div.style.marginLeft = '10px';

        div.innerHTML = `
            <button class="btn-tool" onclick="game.exportSave()" title="Экспорт сохранения">💾</button>
            <button class="btn-tool" onclick="game.importSavePrompt()" title="Импорт сохранения">📂</button>
        `;
        header.insertBefore(div, header.lastElementChild);
    }

    updateFast() {
        // Обновляется каждый кадр (энергия)
        this.els.energy.textContent = format(game.state.energy, true);
    }

    updateSlow() {
        // Убрали слово "Локально:"
        this.els.eps.textContent = `${format(game.prod)} (${format(game.currentSystemProd)}) / сек`;
        this.els.dust.textContent = format(game.state.dust);
        
        if(document.getElementById('voidDustDisplay')) {
            document.getElementById('voidDustDisplay').textContent = format(game.state.dust);
        }
        
        const pGain = game.getPrestigeGain();
        document.getElementById('prestigePossible').textContent = format(pGain);
        
        if(pGain > 0) this.els.prestigeBtn.classList.remove('hidden');
        else this.els.prestigeBtn.classList.add('hidden');

        this.updateButtons();
    }

    // --- МАГАЗИН И ВКЛАДКИ ---

    renderShop() {
        const sysId = game.state.currentSystem;
        const sysConfig = CONFIG.systems.find(s => s.id === sysId);
        const sysData = game.state.systemsData[sysId];

        // 1. Постройки
        const pBuild = document.getElementById('buildingsPanel');
        pBuild.innerHTML = '';
        
        sysConfig.buildings.forEach(b => {
            const count = sysData.buildings[b.id] || 0;
            
            let localProd = b.baseProd * sysConfig.eMult;
            sysData.visuals.forEach(vid => {
                const v = sysConfig.visuals.find(vis => vis.id === vid);
                if(v) localProd *= v.mult;
            });

            const div = document.createElement('div');
            div.className = 'item-card';
            div.id = `b-${b.id}`;
            div.onclick = () => game.buy('building', b.id);
            div.innerHTML = `
                <div class="item-icon-box" style="color:${b.color}">${b.icon}</div>
                <div class="item-info">
                    <h3>${b.name}</h3>
                    <p>${b.desc}</p>
                    <span class="prod-stat">Вклад: +${format(localProd)}/сек</span>
                </div>
                <div class="item-meta">
                    <span class="item-cost">---</span>
                    <div class="item-count">${count}</div>
                </div>
            `;
            pBuild.appendChild(div);
        });

        // 2. Модификации
        const pSys = document.getElementById('systemPanel');
        if(pSys) {
            pSys.innerHTML = '';
            if(sysConfig.visuals && sysConfig.visuals.length > 0) {
                sysConfig.visuals.forEach(v => {
                    const isOwned = sysData.visuals.includes(v.id);
                    
                    const div = document.createElement('div');
                    div.className = `item-card ${isOwned ? 'disabled' : ''}`;
                    if(!isOwned) div.onclick = () => game.buy('visual', v.id);
                    
                    div.innerHTML = `
                        <div class="item-icon-box" style="color:${sysConfig.color}; border-color:${sysConfig.color}">★</div>
                        <div class="item-info">
                            <h3 style="color:${sysConfig.color}">${v.name}</h3>
                            <p>${v.desc}</p>
                        </div>
                        <div class="item-meta">
                            <span class="item-cost">${isOwned ? 'КУПЛЕНО' : format(v.cost) + ' ⚡'}</span>
                        </div>
                    `;
                    pSys.appendChild(div);
                });
            } else {
                pSys.innerHTML = '<div style="padding:20px; text-align:center; color:#777;">Нет доступных модификаций.</div>';
            }
        }

        this.updateButtons(); 
    }

    renderUpgrades() {
        const p = document.getElementById('upgradesPanel');
        p.innerHTML = '';
        CONFIG.upgrades.forEach(u => {
            if(game.state.upgrades.includes(u.id)) return;
            const div = document.createElement('div');
            div.className = 'item-card';
            div.id = `u-${u.id}`;
            div.onclick = () => game.buy('upgrade', u.id);
            div.innerHTML = `
                <div class="item-icon-box" style="color:var(--gold); border-color:var(--gold);">${u.icon}</div>
                <div class="item-info">
                    <h3 style="color:var(--gold)">${u.name}</h3>
                    <p>${u.desc}</p>
                </div>
                <div class="item-meta">
                    <span class="item-cost">${format(u.cost)} ⚡</span>
                </div>
            `;
            p.appendChild(div);
        });
    }

    updateButtons() {
        const sysId = game.state.currentSystem;
        const sysConfig = CONFIG.systems.find(s => s.id === sysId);
        
        sysConfig.buildings.forEach(b => {
            const el = document.getElementById(`b-${b.id}`);
            if(el) {
                const calc = game.getBuyCalc('building', b);
                
                if(!calc.canAfford) el.classList.add('disabled');
                else el.classList.remove('disabled');
                
                const costEl = el.querySelector('.item-cost');
                const countBadge = el.querySelector('.item-count');

                if (game.buyMult === -1 && calc.count === 0) {
                    const sysData = game.state.systemsData[sysId];
                    const currentCount = sysData.buildings[b.id] || 0;
                    const nextCost = Math.floor(b.baseCost * Math.pow(1.15, currentCount));
                    costEl.textContent = format(nextCost) + ' ⚡';
                    countBadge.textContent = currentCount;
                } else {
                    costEl.textContent = format(calc.cost) + ' ⚡';
                    const currentCount = game.state.systemsData[sysId].buildings[b.id] || 0;
                    if (game.buyMult !== 1 && calc.count > 0) {
                         countBadge.innerHTML = `${currentCount} <span style="color:var(--success)">+${calc.count}</span>`;
                    } else {
                         countBadge.textContent = currentCount;
                    }
                }
            }
        });
        
        CONFIG.upgrades.forEach(u => {
            if(!game.state.upgrades.includes(u.id)) {
                const el = document.getElementById(`u-${u.id}`);
                if(el) {
                    if(game.state.energy < u.cost) el.classList.add('disabled');
                    else el.classList.remove('disabled');
                }
            }
        });

        const controls = document.getElementById('buyControls');
        if(controls) {
            const isBuildTab = !document.getElementById('buildingsPanel').classList.contains('hidden');
            controls.style.display = isBuildTab ? 'flex' : 'none';
        }
    }

    switchTab(t) {
        document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
        
        let activeBtn;
        if (t === 'buildings') activeBtn = document.querySelectorAll('.tab-btn')[0];
        else if (t === 'upgrades') activeBtn = document.querySelectorAll('.tab-btn')[1];
        else if (t === 'system') activeBtn = document.getElementById('tab-sys');
        
        if(activeBtn) activeBtn.classList.add('active');

        document.getElementById('buildingsPanel').classList.add('hidden');
        document.getElementById('upgradesPanel').classList.add('hidden');
        const sysPanel = document.getElementById('systemPanel');
        if(sysPanel) sysPanel.classList.add('hidden');

        if(t === 'buildings') document.getElementById('buildingsPanel').classList.remove('hidden');
        else if(t === 'upgrades') document.getElementById('upgradesPanel').classList.remove('hidden');
        else if(t === 'system' && sysPanel) sysPanel.classList.remove('hidden');
        
        this.updateButtons();
    }

    // --- ВИЗУАЛИЗАЦИЯ (Ядро, Орбиты, 3D Эффекты) ---

    applySystemVisuals(sys) {
        document.documentElement.style.setProperty('--core-color', sys.color);
        document.documentElement.style.setProperty('--core-glow', sys.color);
        this.els.sysName.textContent = sys.name;
        this.els.sysIcon.style.backgroundColor = sys.color;

        const core = document.getElementById('coreButton');
        const coreWrapper = document.querySelector('.core-wrapper');
        
        core.className = 'the-core'; 
        coreWrapper.className = 'core-wrapper'; 
        core.innerHTML = ''; 

        // Применение классов типов систем (blackhole, triple, etc)
        if (sys.type === 'triple') {
            core.classList.add('sys-triple');
            coreWrapper.classList.add('wrap-triple');
            for(let i=0; i<2; i++) {
                let s = document.createElement('div');
                s.className = 'extra-star';
                core.appendChild(s);
            }
        } else if (sys.type === 'blackhole') {
            core.classList.add('sys-blackhole');
            coreWrapper.classList.add('wrap-blackhole');
        } else if (sys.type === 'antimatter') {
            core.classList.add('sys-antimatter');
            coreWrapper.classList.add('wrap-antimatter');
        } else {
            core.classList.add('sys-normal');
        }

        const sysData = game.state.systemsData[sys.id];
        const ownedVisuals = sysData.visuals;

        const flare = document.getElementById('visFlare'); 
        const ring = document.getElementById('visRing');   
        
        // --- ЛОГИКА ДВОЙНОЙ ЗВЕЗДЫ (СПУТНИКА) ---
        let binaryWrap = document.getElementById('visBinaryWrap');
        if (!binaryWrap) {
            binaryWrap = document.createElement('div');
            binaryWrap.id = 'visBinaryWrap';
            binaryWrap.className = 'binary-orbit-wrap';
            coreWrapper.appendChild(binaryWrap);
            
            binaryWrap.innerHTML = `
                <div class="binary-rotator">
                    <div class="binary-star-obj" id="visBinaryObj"></div>
                </div>
            `;
        }
        
        const hasFlare = sys.visuals.some(v => v.target === 'visFlare' && ownedVisuals.includes(v.id));
        const hasRing = sys.visuals.some(v => v.target === 'visRing' && ownedVisuals.includes(v.id));
        const hasBinary = sys.visuals.some(v => v.target === 'visBinary' && ownedVisuals.includes(v.id));

        if(flare) flare.style.opacity = hasFlare ? (sys.type === 'blackhole' ? 0.8 : 0.6) : 0;
        if(ring) ring.style.opacity = hasRing ? (sys.type === 'blackhole' ? 0.9 : 0.8) : 0;
        
        if (binaryWrap) {
            binaryWrap.style.opacity = hasBinary ? 1 : 0;
            const binObj = document.getElementById('visBinaryObj');
            if(binObj) {
                // Обновляем цвет спутника-звезды
                binObj.style.boxShadow = `0 0 20px ${sys.color}`;
                binObj.style.background = `radial-gradient(circle at 30% 30%, #fff, ${sys.color})`;
            }
        }
    }
	
    addOrbitObject(id) {
        this.rebuildOrbits();
    }

    rebuildOrbits() {
        const container = document.getElementById('solarSystem');
        container.innerHTML = '';
        
        const sysId = game.state.currentSystem;
        const sysConfig = CONFIG.systems.find(s => s.id === sysId);
        const sysData = game.state.systemsData[sysId];

        sysConfig.buildings.forEach(b => {
            const count = sysData.buildings[b.id] || 0;
            if(count > 0) {
                // Создаем кольцо орбиты
                const ring = document.createElement('div');
                ring.className = 'orbit-ring';
                const diameter = b.orbitRadius * 2;
                ring.style.width = diameter + 'px';
                ring.style.height = diameter + 'px';
                
                // Контейнер, который будет вращаться
                const satCont = document.createElement('div');
                satCont.className = 'satellite-container';
                
                // Скорость вращения зависит от энергии системы
                const orbitSpeedSec = b.orbitSpeed / Math.sqrt(Math.max(1, sysConfig.eMult));
                satCont.style.animationDuration = orbitSpeedSec + 's';

                // Ограничиваем количество визуальных объектов (макс 8)
                const visualCount = Math.min(count, 8); 
                
                for(let i=0; i<visualCount; i++) {
                    // Обертка для позиционирования угла
                    const satWrapper = document.createElement('div');
                    satWrapper.style.position = 'absolute';
                    satWrapper.style.top = '0'; satWrapper.style.left = '0';
                    satWrapper.style.width = '100%'; satWrapper.style.height = '100%';
                    
                    const angle = (360 / visualCount) * i;
                    satWrapper.style.transform = `rotate(${angle}deg)`;
                    satWrapper.style.pointerEvents = 'none';
                    satWrapper.style.transformStyle = 'preserve-3d'; 

                    // Pivot - точка на краю орбиты
                    const objectPivot = document.createElement('div');
                    objectPivot.style.position = 'absolute';
                    objectPivot.style.top = '50%';
                    objectPivot.style.left = '100%'; 
                    objectPivot.style.width = '0'; 
                    objectPivot.style.height = '0';
                    objectPivot.style.transformStyle = 'preserve-3d';
                    
                    // Центрируем точку привязки
                    objectPivot.style.transform = 'translate(-50%, -50%)';

                    const size = 8 + (b.orbitRadius / 70);
                    
                    // --- ВЫБОР ФОРМЫ ---
                    if (b.shape === 'square' || b.shape === 'cube') {
                        // 3D КУБ
                        // Куб должен стоять вертикально относительно наклона орбиты (-75deg)
                        // Но он не использует анимацию сферы, так как вращается сам по себе
                        objectPivot.style.transform = 'translate(-50%, -50%) rotateX(-75deg)';

                        const cube = document.createElement('div');
                        cube.className = 'cube-wrap';
                        cube.style.width = size + 'px';
                        cube.style.height = size + 'px';
                        cube.style.setProperty('--z-dist', (size/2) + 'px');
                        cube.style.setProperty('--color', b.color); // Для фона граней

                        const faces = ['front', 'back', 'right', 'left', 'top', 'bottom'];
                        faces.forEach(f => {
                            const face = document.createElement('div');
                            face.className = `cube-face face-${f}`;
                            // Цвет задается в visuals.css через переменную --color
                            cube.appendChild(face);
                        });
                        objectPivot.appendChild(cube);

                    } else {
                        // СФЕРА (или плоский треугольник)
                        const sat = document.createElement('div');
                        sat.className = `satellite shape-${b.shape || 'circle'}`;
                        sat.style.width = size + 'px'; 
                        sat.style.height = size + 'px';
                        
                        // Передаем цвет для градиента
                        sat.style.setProperty('--color', b.color);
                        
                        if (b.shape === 'triangle') {
                            // Треугольники остаются плоскими (Billboard)
                            // Им не нужна анимация вращения, только фиксированный наклон
                            sat.style.transform = 'translate(-50%, -50%) rotateX(-75deg)';
                        } else {
                            // СФЕРЫ (Круги)
                            // Добавляем анимацию контр-вращения
                            sat.classList.add('sphere-animation');
                            // Важно: скорость контр-вращения должна совпадать со скоростью орбиты
                            sat.style.animationDuration = orbitSpeedSec + 's';
                        }
                        
                        objectPivot.appendChild(sat);
                    }
                    
                    satWrapper.appendChild(objectPivot);
                    satCont.appendChild(satWrapper);
                }
                
                ring.appendChild(satCont);
                container.appendChild(ring);
            }
        });
    }
	
    // --- МОДУЛИ ---
    renderModules() {
        const c = document.getElementById('modulesContainer');
        if(!c) return;
        c.innerHTML = '';
        
        CONFIG.modules.forEach(m => {
            const mState = game.state.modules[m.id];
            const isUnlocked = mState && mState.unlocked;
            
            const btn = document.createElement('div');
            
            if(!isUnlocked) {
                btn.className = 'module-btn';
                btn.style.opacity = 0.6;
                btn.innerHTML = `
                    <div class="module-text">
                        <span style="font-weight:bold">🔒 ${m.name}</span>
                        <div class="module-desc">${m.desc}</div>
                        <span style="font-size:0.75rem; color:var(--gold); margin-top:5px;">
                            Цена: ${format(m.unlockCost)} ⚡
                        </span>
                    </div>`;
                btn.onclick = () => game.unlockModule(m.id);
            } else {
                btn.className = 'module-btn';
                btn.id = `btn-${m.id}`;
                btn.innerHTML = `
                    <div class="active-overlay"></div>
                    <div class="cd-overlay"></div>
                    <div class="module-text">
                        <span style="font-weight:bold">${m.name}</span>
                        <div class="module-desc">${m.desc}</div>
                        <span class="module-timer" style="margin-top:3px; color:#fff;">ГОТОВ</span>
                    </div>
                `;
                btn.onclick = () => game.activateModule(m.id);
            }
            c.appendChild(btn);
        });
    }

    updateModulesVisuals() {
        const now = Date.now();
        CONFIG.modules.forEach(m => {
            const mState = game.state.modules[m.id];
            if(mState && mState.unlocked) {
                const el = document.getElementById(`btn-${m.id}`);
                if(!el) return;

                const isActive = game.isActive(m.id);
                const ov = el.querySelector('.active-overlay');
                
                if(isActive) {
                    el.classList.add('active-skill');
                    if(ov) ov.style.opacity = 0.3;
                } else {
                    el.classList.remove('active-skill');
                    if(ov) ov.style.opacity = 0;
                }

                const cdRem = Math.max(0, mState.cd - now);
                const bar = el.querySelector('.cd-overlay');
                const txt = el.querySelector('.module-timer');
                
                if(cdRem > 0) {
                    el.classList.add('cooldown');
                    const pct = (cdRem / (m.cd * 1000)) * 100;
                    if(bar) bar.style.width = pct + '%';
                    if(txt) txt.textContent = (cdRem/1000).toFixed(1) + 's';
                } else {
                    el.classList.remove('cooldown');
                    if(bar) bar.style.width = '0%';
                    if(txt) txt.textContent = isActive ? 'АКТИВЕН' : 'ГОТОВ';
                }
            }
        });
    }

    // --- КАРТА ---
    renderMap() {
        const grid = document.getElementById('mapGrid');
        grid.innerHTML = '';
        const hasWarp = game.state.upgrades.includes('sys_exp');

        CONFIG.systems.forEach(sys => {
            const isUnlocked = game.state.unlockedSystems.includes(sys.id);
            const isActive = game.state.currentSystem === sys.id;
            const cost = sys.id * 1000; 
            
            const art = CONFIG.artifacts.find(a => a.systemId === sys.id);
            const hasArt = art && game.state.artifacts.includes(art.id);

            const div = document.createElement('div');
            div.className = `star-system-card ${isActive ? 'active-sys' : ''} ${!isUnlocked ? 'locked' : ''}`;
            
            let btnHtml = '';
            if(isActive) btnHtml = '<div style="color:var(--success); font-weight:bold; margin-top:10px;">[ ТЕКУЩАЯ ]</div>';
            else if(isUnlocked) btnHtml = `<button style="margin-top:10px; padding:5px 15px; cursor:pointer;" onclick="game.travelTo(${sys.id})">ПРЫЖОК</button>`;
            else if(hasWarp) btnHtml = `<button style="margin-top:10px; padding:5px 15px; cursor:pointer; border:1px solid var(--gold); color:var(--gold); background:transparent;" onclick="game.unlockSystem(${sys.id}, ${cost})">ИЗУЧИТЬ (${cost} ✦)</button>`;
            else btnHtml = '<div style="margin-top:10px; font-size:0.8rem;">НЕИЗВЕСТНО</div>';

            div.innerHTML = `
                <div style="width:40px; height:40px; border-radius:50%; background:${sys.color}; margin:0 auto 10px; box-shadow:0 0 15px ${sys.color}"></div>
                <h3 style="margin:5px 0; color:${sys.color}">${sys.name}</h3>
                <p style="font-size:0.8rem; color:#aaa; margin-bottom:5px;">E x${sys.eMult} | D x${sys.dMult}</p>
                ${hasArt ? `<div style="color:gold; font-size:0.8rem; margin:5px 0;">★ Артефакт найден</div>` : (isUnlocked && art ? `<div style="color:#555; font-size:0.8rem;">Артефакт не найден</div>` : '')}
                ${btnHtml}
            `;
            grid.appendChild(div);
        });
        
        this.renderArtifactsList();
    }

    renderArtifactsList() {
        const modalBody = document.querySelector('#mapModal .modal-body');
        let artList = document.getElementById('artifactList');
        if(!artList) {
            artList = document.createElement('div');
            artList.id = 'artifactList';
            artList.style.marginTop = '20px';
            artList.style.borderTop = '1px solid #333';
            artList.style.paddingTop = '15px';
            modalBody.appendChild(artList);
        }
        
        let artHtml = '<h4 style="color:var(--gold); font-family:Orbitron; margin-bottom:10px;">АРХИВ АРТЕФАКТОВ</h4>';
        artHtml += '<div style="display:grid; gap:8px;">';
        
        CONFIG.artifacts.forEach(a => {
            const isOwned = game.state.artifacts.includes(a.id);
            const sys = CONFIG.systems[a.systemId];
            
            if(isOwned) {
                artHtml += `
                    <div style="background:rgba(255, 215, 0, 0.1); border:1px solid rgba(255, 215, 0, 0.3); padding:10px; border-radius:4px;">
                        <div style="color:var(--gold); font-weight:bold;">★ ${a.name}</div>
                        <div style="font-size:0.8rem; color:#aaa;">Локация: <span style="color:${sys.color}">${sys.name}</span></div>
                        <div style="font-size:0.85rem; color:#fff; margin-top:4px;">${a.desc}</div>
                    </div>
                `;
            } else {
                artHtml += `
                    <div style="background:rgba(255, 255, 255, 0.03); border:1px dashed #444; padding:10px; border-radius:4px; opacity:0.7;">
                        <div style="color:#777; font-weight:bold;">??? НЕИЗВЕСТНЫЙ СИГНАЛ</div>
                        <div style="font-size:0.8rem; color:#555;">Локация: <span style="color:${sys.color}">${sys.name}</span></div>
                    </div>
                `;
            }
        });
        artHtml += '</div>';
        artList.innerHTML = artHtml;
    }
    
    // --- БЕЗДНА ---
    renderVoidShop() {
        const grid = document.getElementById('voidGrid');
        grid.innerHTML = '';
        CONFIG.voidUpgrades.forEach(u => {
            const current = game.state.voidUpgrades[u.id] || 0;
            const isMax = current >= u.max;
            const cost = Math.floor(u.baseCost * Math.pow(u.scale, current));
            
            let bonusDesc = "";
            if (u.id === 'v_passive') bonusDesc = `(Сейчас: +${(current*10).toFixed(0)}%)`;
            
            const div = document.createElement('div');
            div.className = 'void-item';
            div.innerHTML = `
                <div style="display:flex; justify-content:space-between; color:var(--void); font-family:'Orbitron'">
                    <span>${u.name}</span>
                    <span>Lvl ${current}/${u.max}</span>
                </div>
                <p style="font-size:0.75rem; color:#ccc; margin:5px 0 10px; min-height:40px;">
                    ${u.desc} <br> <span style="color:var(--success)">${bonusDesc}</span>
                </p>
                ${!isMax ? 
                    `<button style="width:100%; padding:5px; background:var(--void); border:none; color:white; font-weight:bold; cursor:pointer;" onclick="game.buy('void', '${u.id}')">
                        УЛУЧШИТЬ (${format(cost)} ✦)
                    </button>` : 
                    `<button style="width:100%; padding:5px; background:transparent; border:1px solid #555; color:#555; cursor:default;">МАКСИМУМ</button>`
                }
            `;
            grid.appendChild(div);
        });
    }

    // --- ИССЛЕДОВАНИЯ ---
    renderResearch() {
        const g = document.getElementById('researchGrid');
        if(!g) return;
        
        g.innerHTML = `
            <div style="grid-column: 1/-1; padding: 10px; background: rgba(0,255,157,0.05); border: 1px dashed var(--success); color: #aaa; font-size: 0.8rem; margin-bottom: 15px; text-align: center;">
                Исследования происходят автоматически при выполнении условий.
            </div>
        `;

        CONFIG.research.forEach(r => {
            const done = game.state.achievements.includes(r.id);
            
            let reqText = [];
            if(r.req.energy) reqText.push(`Энергия: ${format(r.req.energy)}`);
            if(r.req.dust) reqText.push(`Пыль: ${format(r.req.dust)}`);
            if(r.req.build_count) reqText.push(`Построек: ${r.req.build_count}`);

            const div = document.createElement('div');
            div.className = `research-item ${done ? 'completed' : ''}`;
            
            div.innerHTML = `
                <div class="res-header">
                    <h4 style="margin:0; color:${done ? 'var(--success)' : '#fff'}">${r.name}</h4>
                    <span class="res-status">${done ? '✓ ИЗУЧЕНО' : '🔒 ОЖИДАНИЕ'}</span>
                </div>
                <div class="res-req">Цель: ${reqText.join(' | ')}</div>
                <div style="font-size: 0.85rem; color: #ccc;">
                    Награда: <span style="color:var(--primary)">${r.reward}</span>
                </div>
            `;
            g.appendChild(div);
        });
    }

    // --- ЭФФЕКТЫ ---
    spawnAnomaly() {
        const cont = document.getElementById('anomalyContainer');
        const el = document.createElement('div');
        el.className = 'anomaly';
        el.innerHTML = '<div class="comet-head"></div><div class="comet-tail"></div>';
        
        const startY = Math.random() * (window.innerHeight - 300) + 150;
        const endY = Math.random() * (window.innerHeight - 300) + 150;
        const angle = Math.atan2(endY - startY, window.innerWidth) * (180/Math.PI);

        el.style.top = startY + 'px';
        el.style.left = '-150px';
        el.style.transform = `rotate(${angle}deg)`;
        el.style.transition = 'left 6s linear, top 6s linear'; 
        
        cont.appendChild(el);
        
        requestAnimationFrame(() => {
            el.style.left = (window.innerWidth + 150) + 'px';
            el.style.top = endY + 'px';
        });

        el.onmousedown = (e) => {
            e.preventDefault();
            e.stopPropagation();
            
            const reward = Math.max(game.prod * 200, game.state.energy * 0.15, 500);
            game.addEnergy(reward);
            game.trySpawnArtifact();

            el.classList.add('exploding');
            this.spawnParticles(e.clientX, e.clientY, '#ffae00', 15);
            this.floatText("+" + format(reward), true, e.clientX, e.clientY);
            setTimeout(() => el.remove(), 500);
        };

        setTimeout(() => { if(el.parentNode) el.remove(); }, 6100);
    }

    triggerShockwave() {
        const el = document.getElementById('coreShockwave');
        el.classList.remove('active');
        void el.offsetWidth;
        el.classList.add('active');
    }

    floatText(txt, crit, x, y) {
        const el = document.createElement('div');
        el.className = 'floating-text' + (crit ? ' crit' : '');
        el.textContent = (typeof txt === 'number' ? format(txt) : txt);
        el.style.left = (x + (Math.random()-0.5)*40) + 'px';
        el.style.top = (y - 40) + 'px';
        document.body.appendChild(el);
        setTimeout(() => el.remove(), 1000);
    }
    
    showNotification(msg, color = null) {
        const n = document.createElement('div');
        n.style.position = 'fixed'; n.style.bottom = '20px'; n.style.left = '50%';
        n.style.transform = 'translateX(-50%)'; 
        n.style.background = 'rgba(0, 0, 0, 0.8)';
        n.style.border = '1px solid ' + (color || 'var(--primary)');
        n.style.padding = '10px 20px';
        n.style.color = color || '#fff'; 
        n.style.fontFamily = 'Orbitron'; n.style.zIndex = 1000;
        n.style.borderRadius = '4px';
        n.style.backdropFilter = 'blur(5px)';
        n.textContent = msg;
        document.body.appendChild(n);
        setTimeout(() => n.remove(), 3000);
    }
    
    spawnParticles(x, y, color, n) {
        if(game.particles) game.particles.spawn(x, y, color, n);
    }

    openModal(id) {
        if(id === 'mapModal' && !game.state.upgrades.includes('sys_exp')) {
            alert("МОДУЛЬ НЕ НАЙДЕН. ТРЕБУЕТСЯ: Варп-Двигатель (в улучшениях).");
            return;
        }
        document.getElementById(id).classList.add('open');
    }
    closeModal(id) { document.getElementById(id).classList.remove('open'); }
}

class Starfield {
    constructor() {
        this.c = document.getElementById('starfield');
        this.ctx = this.c.getContext('2d');
        this.stars = [];
        this.resize();
        window.onresize = () => this.resize();
        this.loop();
    }
    resize() { this.c.width=window.innerWidth; this.c.height=window.innerHeight; this.initStars();}
    initStars() {
        this.stars = [];
        for(let i=0; i<150; i++) this.stars.push({
            x:Math.random()*this.c.width, 
            y:Math.random()*this.c.height, 
            s:Math.random()*2,
            a: Math.random()
        });
    }
    loop() {
        this.ctx.clearRect(0,0,this.c.width,this.c.height);
        this.ctx.fillStyle = '#fff';
        this.stars.forEach(s => {
            s.x -= s.s * 0.15;
            if(s.x < 0) s.x = this.c.width;
            this.ctx.globalAlpha = s.a;
            this.ctx.beginPath(); this.ctx.arc(s.x, s.y, s.s, 0, 6.28); this.ctx.fill();
        });
        requestAnimationFrame(()=>this.loop());
    }
}

class ParticleSystem {
    constructor() {
        this.c = document.getElementById('fxCanvas');
        this.ctx = this.c.getContext('2d');
        this.p = [];
        this.resize();
        window.onresize = () => this.resize();
        this.loop();
    }
    resize() { this.c.width=window.innerWidth; this.c.height=window.innerHeight; }
    spawn(x,y,c,n) {
        for(let i=0;i<n;i++) {
            const ang = Math.random()*6.28;
            const spd = Math.random()*5 + 2;
            this.p.push({
                x, y, 
                vx: Math.cos(ang)*spd, 
                vy: Math.sin(ang)*spd, 
                life:1, c
            });
        }
    }
    loop() {
        this.ctx.clearRect(0,0,this.c.width,this.c.height);
        for(let i=this.p.length-1; i>=0; i--) {
            let pt = this.p[i]; 
            pt.x+=pt.vx; pt.y+=pt.vy; 
            pt.life-=0.04;
            if(pt.life<=0) this.p.splice(i,1);
            else { 
                this.ctx.fillStyle=pt.c; 
                this.ctx.globalAlpha=pt.life; 
                this.ctx.beginPath(); 
                this.ctx.arc(pt.x,pt.y,Math.random()*3+1,0,6.28); 
                this.ctx.fill(); 
            }
        }
        requestAnimationFrame(()=>this.loop());
    }
}

/* --- ЗАПУСК ИГРЫ --- */
const game = new Game();
const ui = new UI();

window.onload = () => {
    game.starfield = new Starfield();
    game.particles = new ParticleSystem();
    game.init();
};