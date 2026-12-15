/* --- START OF FILE ui.js --- */

/* --- КОНТРОЛЛЕР ИНТЕРФЕЙСА --- */
class UI {
    constructor() {
        /** Выбор панелей в текущей вкладке браузера. */
        this.viewState = history.state?.nebulaGame ?? {};
        this.els = {
            energy: document.getElementById('energyDisplay'),
            eps: document.getElementById('epsDisplay'),
            dust: document.getElementById('dustDisplay'),
            sysName: document.getElementById('systemNameDisplay'),
            sysIcon: document.getElementById('sysIcon'),
            solar: document.getElementById('solarSystem'),
            /** Окно древа исследований. */
            researchModal: document.getElementById('researchModal'),
            /** Контейнер схемы исследований. */
            researchGrid: document.getElementById('researchGrid'),
            /** Кнопка отмеченной цели в панели протоколов. */
            researchPin: document.getElementById('researchPin'),
            /** Число готовых к получению наград в кнопке исследований. */
            researchReadyCount: document.getElementById('researchReadyCount'),
            /** Полотно Прото-Звезды. */
            protoStar: document.getElementById('protoStarSurface'),
            /** Полотно светового отклика Прото-Звезды. */
            protoStarPulse: document.getElementById('protoStarPulse'),
            /** Полотно критической вспышки Прото-Звезды. */
            protoStarFlare: document.getElementById('protoStarFlare'),
            /** Статья о протозвёздах в справке системы. */
            protoStarFact: document.getElementById('protoStarFact'),
            prestigeBtn: document.getElementById('prestigeAlert')
        };

        this.orbitRenderer = new OrbitRenderer(this.els.solar);
        /** Орбита построенных спутников Прото-Звезды. */
        this.protoSatelliteOrbit = new ProtoSatelliteOrbit(document.getElementById('protoOrbitBack'), document.getElementById('protoOrbitFront'));
        /** Растущая установка Прото-Звезды. */
        this.protoInstallation = new ProtoInstallationRenderer(document.getElementById('protoInstallationBack'), document.getElementById('protoInstallationFront'));
        /** Последний показанный процент заряда гарантированного крита. */
        this.protoResonancePercent = null;
        /** Идентификатор последней показанной системы с орбитами. */
        this.orbitSystem = null;
        /** Отрисовщик Прото-Звезды. */
        this.protoStarRenderer = new ProtoStarRenderer(this.els.protoStar, null, this.els.protoStarPulse, this.els.protoStarFlare);
        /** Общее древо исследований. */
        this.researchTree = new ResearchTree(this.els.researchGrid, this.viewState.research, research => {
            this.rememberView({ research });
            this.updateResearch();
        }, id => game.claimResearch(id));
        /** Система, из окна карты которой было открыто древо. */
        this.researchMapOrigin = null;

        this.coronaBars = [];
        this.coronaAnim = null;
        this.coronaActive = false;
        this.ejectionSparks = [];
    }

    init() {
        if (window.location.protocol === 'file:') {
            document.getElementById('whatsNewLink').href = 'whatnew/index.html';
        }
        document.getElementById('gameVersion').textContent = `v${CONFIG.version}`;
        this.watchStarSceneSize();

        // Динамическое внедрение вкладки модификаций
        this.injectSystemTab();

        this.renderShop();
        this.renderUpgrades();
        this.renderVoidShop();
        this.renderMap();
        this.renderModules();
        this.els.researchModal.addEventListener('keydown', event => this.handleResearchKeys(event));
        
        const coreBtn = document.getElementById('coreButton');
        coreBtn.addEventListener('click', event => {
            if(event.detail > 0) {
                game.clickCore(event);
            } else {
                const bounds = coreBtn.getBoundingClientRect();
                game.clickCore({ clientX: bounds.x + bounds.width / 2, clientY: bounds.y + bounds.height / 2 });
            }
        });

        document.querySelectorAll('.modal-overlay').forEach(modal => { modal.inert = true; });
        this.updateResearch();
        this.restoreView();
        
        this.addSettingsButtons();

        // Обновление интерфейса каждые 200 мс
        setInterval(() => this.updateSlow(), 200);
    }

    /**
     * Запоминает выбор интерфейса для восстановления после обновления страницы.
     * @param {object} changes Изменившиеся параметры интерфейса.
     * @returns {void}
     */
    rememberView(changes) {
        if (Object.entries(changes).every(([key, value]) => this.viewState[key] === value)) return;
        Object.assign(this.viewState, changes);
        history.replaceState({ ...history.state, nebulaGame: this.viewState }, '');
    }

    /**
     * Восстанавливает выбранную вкладку, режим покупки и открытое окно.
     * @returns {void}
     */
    restoreView() {
        const { shopTab, buyMult, modal, protoFactOpen } = this.viewState;
        if ([1, 5, 10, -1].includes(buyMult)) game.setBuyMult(buyMult);
        if (['buildings', 'upgrades', 'system'].includes(shopTab)) this.switchTab(shopTab);
        this.els.protoStarFact.open = protoFactOpen === true;
        this.els.protoStarFact.addEventListener('toggle', () => this.rememberView({ protoFactOpen: this.els.protoStarFact.open }));
        if (['infoModal', 'voidModal', 'researchModal'].includes(modal) || (modal === 'mapModal' && game.hasMapAccess())) {
            this.openModal(modal);
        }
    }

    /**
     * Увеличивает сцену звезды по размеру центральной области.
     * @returns {void}
     */
    watchStarSceneSize() {
        const scene = document.querySelector('.star-scene');
        const observer = new ResizeObserver(([{ contentRect }]) => {
            // Размер центральной области при окне 1280 × 720.
            const scale = Math.max(1, Math.min(contentRect.width / 610, contentRect.height / 650));
            scene.style.setProperty('--star-scene-scale', scale);
        });
        observer.observe(scene.parentElement);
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
            shopSection.insertBefore(panel, document.getElementById('gameFooter'));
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

    /**
     * Синхронизирует подсветку преобразователей и диска с ходом резонанса.
     * @param {number} now Текущее время в миллисекундах.
     * @returns {void}
     */
    updateProtoResonance(now) {
        const percent = Math.floor((game.getProtoResonance(now) ?? 0) * 100);
        if (percent === this.protoResonancePercent) return;
        this.protoResonancePercent = percent;
        this.protoInstallation.setCharge(percent / 100);
        this.protoStarRenderer.setResonance(percent / 100);
    }

    updateSlow() {
        this.els.eps.textContent = `${format(game.prod)} (${format(game.currentSystemProd)}) / сек`;
        this.els.dust.textContent = format(game.state.dust);
        
        if(document.getElementById('voidDustDisplay')) {
            document.getElementById('voidDustDisplay').textContent = format(game.state.dust);
        }
        
        const pGain = game.getPrestigeGain();
        document.getElementById('prestigePossible').textContent = format(pGain);
        const system = CONFIG.systems[game.state.currentSystem];
        document.getElementById('prestigeSystemBonus').textContent = `${system.name} · Пыль ×${system.dMult}`;
        
        if(pGain > 0) this.els.prestigeBtn.classList.remove('hidden');
        else this.els.prestigeBtn.classList.add('hidden');

        this.updateEarlyGoal(pGain);
        this.updateButtons();
        this.updateResearch();
    }

    /**
     * Показывает ближайшую цель в первом забеге.
     * @param {number} prestigeGain Количество пыли, которое уже можно получить при коллапсе.
     * @returns {void}
     */
    updateEarlyGoal(prestigeGain) {
        const goal = document.getElementById('earlyGoal');
        const state = game.state;
        const proto = CONFIG.systems[0];
        const buildings = state.systemsData[proto.id].buildings;
        const collector = proto.buildings.find(building => building.installation === 'collector');
        const waitingForCollector = buildings[CONFIG.starterSatelliteId] > 0 && !buildings[collector.id];
        const firstLight = CONFIG.research.find(research => research.id === 'r1');
        const afterCollapse = state.dust > 0 || Object.keys(state.voidUpgrades).length > 0;
        goal.hidden = state.unlockedSystems.length > 1 || afterCollapse
            || (!waitingForCollector && state.totalEnergy < firstLight.req.energy) || prestigeGain > 0;
        if (goal.hidden) return;

        const supernova = CONFIG.modules.find(module => module.id === 'm_overcharge');
        const core = proto.visuals.find(visual => visual.id === 's0_v1');
        const choosing = !state.modules[supernova.id]?.unlocked
            && !state.systemsData[proto.id].visuals.includes(core.id)
            && state.totalEnergy < supernova.unlockCost * 2;
        let title;
        let target;
        let current;
        let hint;

        if (waitingForCollector && state.totalEnergy < firstLight.req.energy) {
            title = 'Следующая цель — коллектор';
            target = collector.baseCost;
            current = state.energy;
            hint = `${collector.name} добавит ${format(collector.baseProd)} ⚡/с к обычной добыче.`;
        } else if (choosing) {
            title = 'Первое вложение';
            target = supernova.unlockCost;
            current = state.energy;
            hint = 'Постройки увеличивают добычу. Ядро усиливает её постоянно, Сверхновая — на короткое время.';
        } else {
            title = 'До коллапса';
            target = CONFIG.collapseEnergyBase;
            current = state.totalEnergy;
            hint = 'Учитывается вся выработанная энергия, включая потраченную.';
        }

        goal.querySelector('strong').textContent = title;
        const shownEnergy = Math.min(target, Math.floor(current));
        goal.querySelector('span').textContent = `${shownEnergy.toLocaleString('ru-RU')} / ${target.toLocaleString('ru-RU')} ⚡`;
        const progress = goal.querySelector('progress');
        progress.max = target;
        progress.value = current;
        goal.querySelector('p').textContent = hint;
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
            const showStarterGoal = b.id === CONFIG.starterSatelliteId && count < 2;
            const icon = b.installation ? ProtoInstallationRenderer.icon(b.installation) : b.icon;
            
            let localProd = b.baseProd * sysConfig.eMult;
            sysData.visuals.forEach(vid => {
                const v = sysConfig.visuals.find(vis => vis.id === vid);
                if(v) localProd *= v.mult;
            });

            const div = document.createElement('div');
            div.className = showStarterGoal ? 'item-card starter-target' : 'item-card';
            div.id = `b-${b.id}`;
            div.onclick = () => game.buy('building', b.id);
            div.innerHTML = `
                <div class="item-icon-box" style="color:${b.color}">${icon}</div>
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
            if (showStarterGoal) {
                div.insertAdjacentHTML('beforeend', `
                    <div class="starter-goal">
                        <progress value="0" max="1" aria-label="Прогресс покупки спутника"></progress>
                        <p>${count === 0 ? 'Нажимайте на звезду, чтобы накопить на спутник.' : 'Спутник уже добывает энергию.'}</p>
                        <span class="starter-progress"></span>
                    </div>
                `);
            }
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
                    div.id = `vis-${v.id}`;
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

    /**
     * Обновляет цены, количество покупок и подсказки об условиях строительства.
     * @returns {void}
     */
    updateButtons() {
        const sysId = game.state.currentSystem;
        const sysConfig = CONFIG.systems.find(s => s.id === sysId);
        
        sysConfig.buildings.forEach(b => {
            const el = document.getElementById(`b-${b.id}`);
            if(el) {
                const calc = game.getBuyCalc('building', b);
                const lacksMounts = calc.freeMounts !== undefined && (calc.freeMounts === 0 || calc.count > calc.freeMounts);
                
                el.classList.toggle('disabled', !calc.canAfford);
                
                const costEl = el.querySelector('.item-cost');
                const countBadge = el.querySelector('.item-count');
                const starterGoal = el.querySelector('.starter-goal');
                if (b.mountBuildingId) {
                    const description = el.querySelector('.item-info p');
                    let hint = b.desc;
                    if (calc.freeMounts === 0) hint = 'Нужен свободный коллектор диска.';
                    else if (lacksMounts) hint = `Свободные крепления ${calc.freeMounts} / ${calc.count}.`;
                    if (description.textContent !== hint) description.textContent = hint;
                }
                if (starterGoal) {
                    const progress = starterGoal.querySelector('progress');
                    progress.max = calc.cost;
                    progress.value = game.state.energy;
                    const remaining = Math.ceil(Math.max(0, calc.cost - game.state.energy));
                    starterGoal.querySelector('.starter-progress').textContent = calc.canAfford
                        ? 'Можно купить'
                        : `До покупки ${format(remaining)} ⚡`;
                }

                if (game.buyMult === -1 && calc.count === 0) {
                    const sysData = game.state.systemsData[sysId];
                    const currentCount = sysData.buildings[b.id] || 0;
                    const nextCost = getBuildingPrice(b, currentCount);
                    costEl.textContent = format(nextCost) + ' ⚡';
                    countBadge.textContent = currentCount;
                } else {
                    costEl.textContent = format(calc.cost) + ' ⚡';
                    const currentCount = game.state.systemsData[sysId].buildings[b.id] || 0;
                    if (game.buyMult !== 1 && calc.count > 0 && !lacksMounts) {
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

        if (sysConfig.visuals && sysConfig.visuals.length > 0) {
            const sysData = game.state.systemsData[sysId];

            sysConfig.visuals.forEach(v => {
                const el = document.getElementById(`vis-${v.id}`);
                if (!el || sysData.visuals.includes(v.id)) return;

                const calc = game.getBuyCalc('visual', v);
                if (!calc.canAfford) el.classList.add('disabled');
                else el.classList.remove('disabled');
            });
        }

        const controls = document.getElementById('buyControls');
        if(controls) {
            const isBuildTab = !document.getElementById('buildingsPanel').classList.contains('hidden');
            controls.style.display = isBuildTab ? 'flex' : 'none';
        }
    }

    /**
     * Выбирает вкладку правой панели и запоминает её.
     * @param {string} t Идентификатор вкладки магазина.
     * @returns {void}
     */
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
        
        this.rememberView({ shopTab: t });
        this.updateButtons();
    }

    // --- ВИЗУАЛИЗАЦИЯ (Ядро, Орбиты, 3D Эффекты) ---

    applySystemVisuals(sys) {
        document.documentElement.style.setProperty('--core-color', sys.color);
        document.documentElement.style.setProperty('--core-glow', sys.color);
        this.els.sysName.textContent = sys.name;
        this.els.sysIcon.style.backgroundColor = sys.color;
        game.starfield?.setSystem(sys.id);

        const core = document.getElementById('coreButton');
        const coreWrapper = document.querySelector('.core-wrapper');

        core.className = 'the-core';
        coreWrapper.className = 'core-wrapper';
        core.innerHTML = '';

        const root = document.documentElement;
        const isGiant = sys.id === 1;
        root.style.setProperty('--core-noise-opacity', isGiant ? '0.85' : '0.7');
        root.style.setProperty('--core-noise-speed', isGiant ? '12s' : '14s');

        if (isGiant) {
            coreWrapper.classList.add('wrap-giant');
            core.classList.add('core-giant');
        }

        // Применение классов типов систем
        if (sys.type === 'triple') {
            core.classList.add('sys-triple');
            coreWrapper.classList.add('wrap-triple');
            const tripleOrbit = document.createElement('div');
            tripleOrbit.className = 'triple-orbit';

            const orbitTrack = document.createElement('div');
            orbitTrack.className = 'triple-track';
            tripleOrbit.appendChild(orbitTrack);

            const lagrangeFrame = document.createElement('div');
            lagrangeFrame.className = 'triple-lagrange';
            tripleOrbit.appendChild(lagrangeFrame);

            const orbitTraces = document.createElement('div');
            orbitTraces.className = 'triple-traces';
            tripleOrbit.appendChild(orbitTraces);

            for(let i = 0; i < 3; i++) {
                const star = document.createElement('div');
                star.className = 'triple-star';
                star.style.setProperty('--angle', `${i * 120}deg`);
                tripleOrbit.appendChild(star);
            }

            core.appendChild(tripleOrbit);
        } else if (sys.type === 'blackhole') {
            core.classList.add('sys-blackhole');
            coreWrapper.classList.add('wrap-blackhole');
        } else if (sys.type === 'antimatter') {
            core.classList.add('sys-antimatter');
            coreWrapper.classList.add('wrap-antimatter');
        } else {
            core.classList.add('sys-normal');
        }

        const isProtoStar = sys.id === 0;
        const showProtoStar = isProtoStar && this.protoStarRenderer.start();
        if (!showProtoStar) {
            this.protoStarRenderer.stop();
            this.protoStarRenderer.clearPulses();
        }
        core.classList.toggle('core-proto', showProtoStar);
        this.els.protoStar.hidden = !showProtoStar;
        this.els.protoStarPulse.hidden = !showProtoStar;
        this.els.protoStarFlare.hidden = !showProtoStar;
        this.els.protoStarFact.hidden = !isProtoStar;

        const sysData = game.state.systemsData[sys.id];
        const ownedVisuals = sysData.visuals;

        const flare = document.getElementById('visFlare');
        const ring = document.getElementById('visRing');
        const corona = document.getElementById('visCorona');
        const ejection = document.getElementById('visEjection');
        const isWhiteDwarf = sys.id === 2;

        const hasPulsar = isWhiteDwarf && sys.visuals.some(v => v.target === 'visBinary' && ownedVisuals.includes(v.id));

        const hasFlare = sys.visuals.some(v => v.target === 'visFlare' && ownedVisuals.includes(v.id));
        const hasRing = sys.visuals.some(v => v.target === 'visRing' && ownedVisuals.includes(v.id));
        const hasCorona = sys.visuals.some(v => v.target === 'visCorona' && ownedVisuals.includes(v.id));
        const hasEjection = sys.visuals.some(v => v.target === 'visEjection' && ownedVisuals.includes(v.id));

        if(flare) {
            flare.classList.toggle('active', hasFlare);
            flare.style.setProperty('--flare-opacity', sys.type === 'blackhole' ? '0.8' : '0.6');
        }
        if(ring) {
            ring.classList.toggle('white-dwarf-ring', isWhiteDwarf);
            ring.style.opacity = hasRing ? (sys.type === 'blackhole' ? 0.9 : 0.8) : 0;
        }
        if(corona) this.toggleCorona(hasCorona, sys.color);
        if(ejection) this.toggleEjection(hasEjection, sys.color);
        this.togglePulsar(hasPulsar, sys.color);

        if (sys.type === 'triple') {
            const tripleOrbit = core.querySelector('.triple-orbit');
            if (tripleOrbit) {
                const hasResonance = ownedVisuals.includes('s3_v1');
                const hasLagrange = ownedVisuals.includes('s3_v2');
                const hasBallet = ownedVisuals.includes('s3_v3');

                tripleOrbit.classList.toggle('state-resonance', hasResonance);
                tripleOrbit.classList.toggle('state-lagrange', hasLagrange);
                tripleOrbit.classList.toggle('state-ballet', hasBallet);
            }
        }
    }

    buildCorona() {
        const corona = document.getElementById('visCorona');
        if(!corona || corona.dataset.built) return;

        corona.dataset.built = '1';
        corona.innerHTML = '';

        const glow = document.createElement('div');
        glow.className = 'corona-glow';

        const wave = document.createElement('div');
        wave.className = 'corona-wave-ring';

        const barsWrap = document.createElement('div');
        barsWrap.className = 'corona-bars';

        const bars = [];
        const count = 48;
        for(let i = 0; i < count; i++) {
            const bar = document.createElement('span');
            bar.style.setProperty('--i', i);
            barsWrap.appendChild(bar);
            bars.push(bar);
        }

        corona.appendChild(glow);
        corona.appendChild(wave);
        corona.appendChild(barsWrap);

        this.coronaBars = bars;
    }

    toggleCorona(enabled, color) {
        const corona = document.getElementById('visCorona');
        if(!corona) return;

        this.buildCorona();
        corona.style.setProperty('--corona-color', color || 'var(--core-color)');
        corona.classList.toggle('active', enabled);

        if(enabled) {
            if(!this.coronaActive) this.startCoronaAnimation();
            this.coronaActive = true;
        } else {
            this.coronaActive = false;
            this.stopCoronaAnimation();
        }
    }

    startCoronaAnimation() {
        if(this.coronaAnim) cancelAnimationFrame(this.coronaAnim);
        if(!this.coronaBars || this.coronaBars.length === 0) return;

        const bars = this.coronaBars;
        const offsets = bars.map(() => Math.random() * Math.PI * 2);

        const animate = (time) => {
            const t = time * 0.0016;

            for(let i = 0; i < bars.length; i++) {
                const base = Math.sin(t * 0.9 + i * 0.32 + offsets[i]) * 0.35;

                const prev = (i - 1 + bars.length) % bars.length;
                const next = (i + 1) % bars.length;
                const neighbor = (
                    Math.sin(t * 0.85 + prev * 0.3 + offsets[prev]) +
                    Math.sin(t * 0.85 + next * 0.3 + offsets[next])
                ) * 0.18;

                const slowWave = Math.sin(t * 0.25 + i * 0.08) * 0.28;
                const height = 0.35 + base + neighbor + slowWave;
                const clamped = Math.max(0.14, Math.min(0.95, height));

                bars[i].style.setProperty('--bar-scale', clamped.toFixed(3));
            }

            this.coronaAnim = requestAnimationFrame(animate);
        };

        this.coronaAnim = requestAnimationFrame(animate);
    }

    stopCoronaAnimation() {
        if(this.coronaAnim) cancelAnimationFrame(this.coronaAnim);
        this.coronaAnim = null;

        if(this.coronaBars && this.coronaBars.length > 0) {
            this.coronaBars.forEach(b => b.style.setProperty('--bar-scale', 0.1));
        }
    }

    buildEjection() {
        const ejection = document.getElementById('visEjection');
        if(!ejection || ejection.dataset.built) return;

        ejection.dataset.built = '1';
        ejection.innerHTML = '';

        const plume = document.createElement('div');
        plume.className = 'ejection-plume';

        const arc = document.createElement('div');
        arc.className = 'ejection-arc';

        const jet = document.createElement('div');
        jet.className = 'ejection-jet';

        const rays = document.createElement('div');
        rays.className = 'ejection-rays';

        const sparksWrap = document.createElement('div');
        sparksWrap.className = 'ejection-sparks';

        const sparks = [];
        const count = 42;

        for(let i = 0; i < count; i++) {
            const spark = document.createElement('span');
            const angle = Math.random() * 360;
            const distance = 120 + Math.random() * 120;
            const duration = 2.2 + Math.random() * 1.6;

            spark.style.setProperty('--angle', `${angle}deg`);
            spark.style.setProperty('--dist', `${distance}%`);
            spark.style.setProperty('--dur', `${duration.toFixed(2)}s`);
            spark.style.setProperty('--delay', `${(-Math.random() * duration).toFixed(2)}s`);

            sparksWrap.appendChild(spark);
            sparks.push(spark);
        }

        const rayCount = 28;
        for(let i = 0; i < rayCount; i++) {
            const ray = document.createElement('span');
            const jitter = (Math.random() * 12) - 6;
            ray.style.setProperty('--angle', (i * (360 / rayCount) + jitter).toFixed(2));
            ray.style.setProperty('--scale', (0.35 + Math.random() * 0.45).toFixed(2));
            ray.style.setProperty('--delay', `${(Math.random() * 2.2).toFixed(2)}s`);
            rays.appendChild(ray);
        }

        ejection.appendChild(plume);
        ejection.appendChild(arc);
        ejection.appendChild(jet);
        ejection.appendChild(rays);
        ejection.appendChild(sparksWrap);

        this.ejectionSparks = sparks;
    }

    toggleEjection(enabled, color) {
        const ejection = document.getElementById('visEjection');
        if(!ejection) return;

        this.buildEjection();
        ejection.style.setProperty('--ejection-color', color || 'var(--core-color)');
        ejection.classList.toggle('active', enabled);
    }

    buildPulsar() {
        const pulsar = document.getElementById('visPulsar');
        if(!pulsar || pulsar.dataset.built) return;

        pulsar.dataset.built = '1';
        pulsar.innerHTML = '';

        const beam = document.createElement('div');
        beam.className = 'pulsar-beam';

        pulsar.appendChild(beam);
    }

    togglePulsar(enabled, color) {
        const pulsar = document.getElementById('visPulsar');
        if(!pulsar) return;

        this.buildPulsar();
        pulsar.style.setProperty('--pulsar-color', color || 'var(--core-color)');
        pulsar.classList.toggle('active', enabled);
    }

    /**
     * Обновляет сцену после покупки и отмечает усиление видимой группы.
     * @param {object} building Описание купленной постройки.
     * @param {number} added Количество построек в покупке.
     * @returns {void}
     */
    addOrbitObject(building, added) {
        this.rebuildOrbits(true);
        const { id, installation } = building;
        const system = game.state.currentSystem;
        const total = game.state.systemsData[system].buildings[id];
        const limit = protoInstallationLimits[installation] ?? orbitObjectLimit;
        const reinforced = total - Math.max(limit, total - added);
        if (reinforced <= 0) return;

        const protoSatellite = system === 0 && id === CONFIG.starterSatelliteId && !this.els.protoStar.hidden;
        let models;
        if (installation) models = this.protoInstallation.getModels(installation);
        else if (protoSatellite) models = this.protoSatelliteOrbit.crafts.map(craft => craft.node);
        else models = [...this.els.solar.querySelectorAll(`[data-building="${id}"] .orbit-object`)];
        if (models.length === 0) return;
        const model = models[(total - limit - 1) % models.length];
        flashStructureUpgrade(model);
        const bounds = model.getBoundingClientRect();
        this.floatText(`Усиление +${reinforced}`, false, bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
    }

    /**
     * Синхронизирует орбиты с текущей системой и купленными постройками.
     * @param {boolean} [animate] Показать появление новых построек после покупки.
     * @returns {void}
     */
    rebuildOrbits(animate = false) {
        if (!this.orbitRenderer) return;

        const sysId = game.state.currentSystem;
        if (this.orbitSystem !== sysId) this.orbitRenderer.clear();
        const sysConfig = CONFIG.systems.find(s => s.id === sysId);
        const sysData = game.state.systemsData[sysId];
        const canShowProtoOrbit = sysId === 0 && !this.els.protoStar.hidden;
        const satellites = canShowProtoOrbit ? sysData.buildings.s0_b1 : 0;
        const showEntry = animate && this.orbitSystem === sysId;
        this.protoSatelliteOrbit.setCount(satellites, showEntry);
        const { s0_b2 = 0, s0_b3 = 0, s0_b4 = 0 } = sysId === 0 ? sysData.buildings : {};
        this.protoInstallation.setCounts(s0_b2, s0_b3, s0_b4, showEntry);
        this.protoStarRenderer.setIntakes(s0_b4, showEntry);
        this.orbitSystem = sysId;

        sysConfig.buildings.forEach(b => {
            if (b.installation || (canShowProtoOrbit && b.id === 's0_b1')) return;
            const count = sysData.buildings[b.id] || 0;
            if(count > 0) {
                const orbitSpeedSec = b.orbitSpeed / Math.sqrt(Math.max(1, sysConfig.eMult));
                const visualCount = Math.min(count, orbitObjectLimit);
                const size = (8 + b.orbitRadius / 70) * (1 + .055 * getStructureUpgradeLevel(count, orbitObjectLimit));

                const orbit = this.orbitRenderer.addOrbit({
                    key: b.id,
                    animate: showEntry,
                    radius: b.orbitRadius,
                    tiltX: b.tiltAngle || 75,
                    tiltY: b.tiltAngleY || 0,
                    speed: orbitSpeedSec,
                    objectCount: visualCount,
                    objectSize: size,
                    color: b.color,
                    shape: b.shape || 'circle'
                });
                if (orbit) orbit.dataset.building = b.id;
            }
        });

        this.renderCompanionStar(sysConfig, sysData);
    }

    renderCompanionStar(sysConfig, sysData) {
        const hasBinary = sysConfig.visuals.some(v => v.target === 'visBinary' && sysData.visuals.includes(v.id));
        if (!hasBinary) {
            this.togglePulsar(false);
            return;
        }

        if (sysConfig.id === 2) {
            this.togglePulsar(true, sysConfig.color);
            return;
        }

        this.togglePulsar(false);

        const tiltX = 60;
        const tiltY = -30;
        const binaryDuration = 12;

        this.orbitRenderer.addOrbit({
            key: 'companion',
            radius: 175,
            tiltX,
            tiltY,
            speed: binaryDuration,
            objectCount: 1,
            objectSize: 40,
            color: sysConfig.color,
            shape: 'companion',
            ringClass: 'orbit-ring binary-orbit',
            ringStyle: { opacity: 1 },
            createObject: ({ size, color }) => {
                const star = document.createElement('div');
                star.className = 'companion-star face-camera';
                star.style.width = `${size}px`;
                star.style.height = `${size}px`;
                star.style.boxShadow = `0 0 20px ${color}`;
                star.style.background = `radial-gradient(circle at 30% 30%, #fff, ${color})`;
                star.style.setProperty('--tilt-x', `${-tiltX}deg`);
                star.style.setProperty('--tilt-y', `${-tiltY}deg`);
                star.style.setProperty('--anim-duration', `${binaryDuration}s`);
                return star;
            }
        });
    }
	
    // --- МОДУЛИ ---
    renderModules() {
        const c = document.getElementById('modulesContainer');
        if(!c) return;
        const focusedId = c.contains(document.activeElement) ? document.activeElement.id : '';
        c.replaceChildren();
        
        CONFIG.modules.forEach(m => {
            const mState = game.state.modules[m.id];
            const isUnlocked = mState && mState.unlocked;
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'module-btn';
            btn.id = `btn-${m.id}`;

            if(!isUnlocked) {
                btn.innerHTML = `
                    <span class="module-text">
                        <strong>${m.name}</strong>
                        <span class="module-desc">${m.desc}</span>
                        <span class="module-cost">Цена: ${format(m.unlockCost)} ⚡</span>
                    </span>`;
                btn.onclick = () => game.unlockModule(m.id);
            } else {
                btn.innerHTML = `
                    <span class="active-overlay"></span>
                    <span class="cd-overlay"></span>
                    <span class="module-text">
                        <strong>${m.name}</strong>
                        <span class="module-desc">${m.desc}</span>
                        <span class="module-timer"></span>
                    </span>
                `;
                btn.onclick = () => game.activateModule(m.id);
            }
            c.appendChild(btn);
        });
        this.updateModulesVisuals();
        if (focusedId) document.getElementById(focusedId)?.focus({ preventScroll: true });
    }

    updateModulesVisuals() {
        const now = Date.now();
        CONFIG.modules.forEach(m => {
            const mState = game.state.modules[m.id];
            const el = document.getElementById(`btn-${m.id}`);
            if (!el) return;
            const active = Math.max(0, (game.state.activeModules[m.id] || 0) - now);
            if (!mState?.unlocked) {
                const missing = Math.max(0, Math.ceil(m.unlockCost - game.state.energy));
                el.disabled = missing > 0;
                el.classList.toggle('can-unlock', !el.disabled);
                if (m.id === 'm_overcharge') {
                    const cost = el.querySelector('.module-cost');
                    const label = missing
                        ? `До открытия ${format(missing)} ⚡`
                        : `Открыть за ${format(m.unlockCost)} ⚡`;
                    if (cost.textContent !== label) cost.textContent = label;
                }
                return;
            }

            const cooldown = Math.max(0, mState.cd - now);
            const canUse = !cooldown && (m.id !== 'm_overcharge' || !active);
            el.classList.toggle('active-skill', active > 0);
            el.classList.toggle('cooldown', cooldown > 0);
            el.setAttribute('aria-disabled', String(!canUse));
            el.querySelector('.cd-overlay').style.width = `${Math.min(100, cooldown / (m.cd * 1000) * 100)}%`;

            const timer = el.querySelector('.module-timer');
            const cooldownLabel = cooldown ? `Перезарядка ${(cooldown / 1000).toFixed(1)} с` : 'Готов';
            const label = [active ? `Действует ${(active / 1000).toFixed(1)} с` : '', cooldownLabel].filter(Boolean).join('\n');
            if (timer.textContent !== label) timer.textContent = label;
        });
    }

    // --- КАРТА ---
    renderMap() {
        const grid = document.getElementById('mapGrid');
        grid.innerHTML = '';
        const hasWarp = game.hasMapAccess();

        CONFIG.systems.forEach(sys => {
            const isUnlocked = game.state.unlockedSystems.includes(sys.id);
            const isActive = game.state.currentSystem === sys.id;
            const cost = game.getSystemUnlockCost(sys.id);
            const canUnlock = hasWarp && game.state.dust >= cost;
            
            const art = CONFIG.artifacts.find(a => a.systemId === sys.id);
            const hasArt = art && game.state.artifacts.includes(art.id);
            const hasResearch = CONFIG.research.some(item => getResearchScope(item) === sys.id);

            const div = document.createElement('div');
            div.className = `star-system-card ${isActive ? 'active-sys' : ''} ${!isUnlocked && !canUnlock ? 'locked' : ''}`;
            
            let btnHtml = '';
            if(isActive) btnHtml = '<div style="color:var(--success); font-weight:bold; margin-top:10px;">[ ТЕКУЩАЯ ]</div>';
            else if(isUnlocked) btnHtml = `<button style="margin-top:10px; padding:5px 15px; cursor:pointer;" onclick="game.travelTo(${sys.id})">ПРЫЖОК</button>`;
            else if(hasWarp) btnHtml = `<button style="margin-top:10px; padding:5px 15px; cursor:pointer; border:1px solid var(--gold); color:var(--gold); background:transparent;" onclick="game.unlockSystem(${sys.id})" ${canUnlock ? '' : 'disabled'}>ИЗУЧИТЬ (${cost} ✦)</button>`;
            else btnHtml = '<div style="margin-top:10px; font-size:0.8rem;">НЕИЗВЕСТНО</div>';

            div.innerHTML = `
                <div style="width:40px; height:40px; border-radius:50%; background:${sys.color}; margin:0 auto 10px; box-shadow:0 0 15px ${sys.color}"></div>
                <h3 style="margin:5px 0; color:${sys.color}">${sys.name}</h3>
                <p style="font-size:0.8rem; color:#aaa; margin-bottom:5px;">E x${sys.eMult} | D x${sys.dMult}</p>
                ${hasArt ? `<div style="color:gold; font-size:0.8rem; margin:5px 0;">★ Артефакт найден</div>` : (isUnlocked && art ? `<div style="color:#555; font-size:0.8rem;">Артефакт не найден</div>` : '')}
                ${btnHtml}
                ${hasWarp && hasResearch ? `<button type="button" class="map-research-link" data-system-research="${sys.id}" aria-label="Исследования: ${sys.name}" onclick="ui.openSystemResearch(${sys.id})">Исследования</button>` : ''}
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
                    `<button style="width:100%; padding:5px; background:var(--void); border:none; color:white; font-weight:bold; cursor:pointer;" onclick="game.buy('void', '${u.id}')" ${game.state.dust < cost ? 'disabled' : ''}>
                        УЛУЧШИТЬ (${format(cost)} ✦)
                    </button>` : 
                    `<button style="width:100%; padding:5px; background:transparent; border:1px solid #555; color:#555; cursor:default;">МАКСИМУМ</button>`
                }
            `;
            grid.appendChild(div);
        });
    }

    // --- ИССЛЕДОВАНИЯ ---
    /**
     * Закрывает древо по Escape и удерживает фокус в открытом окне.
     * @param {KeyboardEvent} event Событие клавиатуры.
     * @returns {void}
     */
    handleResearchKeys(event) {
        if (event.key === 'Escape') {
            event.preventDefault();
            this.closeModal('researchModal');
            return;
        }
        if (event.key !== 'Tab') return;
        const controls = [...this.els.researchModal.querySelectorAll('button:not(:disabled), [tabindex="0"]')]
            .filter(control => control.getClientRects().length > 0);
        const first = controls[0];
        const last = controls.at(-1);
        if (event.shiftKey ? event.target === first : event.target === last) {
            event.preventDefault();
            (event.shiftKey ? last : first).focus();
        }
    }

    /**
     * Открывает общее древо с карты и выделяет указанную систему.
     * @param {number} systemId Идентификатор выбранной системы.
     * @returns {void}
     */
    openSystemResearch(systemId) {
        this.closeModal('mapModal');
        this.researchMapOrigin = systemId;
        this.openModal('researchModal');
        this.researchTree.visitSystem(systemId);
    }

    /**
     * Открывает общее древо на отмеченном исследовании.
     * @returns {void}
     */
    openTrackedResearch() {
        const tracked = this.researchTree.getTracked();
        if (!tracked) return;
        this.openModal('researchModal');
        this.researchTree.visitNode(tracked.id);
    }

    /**
     * Обновляет прогресс в древе исследований и на карточке выбранной цели.
     * @returns {void}
     */
    updateResearch() {
        const visible = this.els.researchModal.classList.contains('open');
        this.researchTree.update(game.state, visible ? game.getProtoResonanceDuration() : null, visible);
        const ready = CONFIG.research.filter(item => isResearchRewardReady(item, game.state));
        const badge = this.els.researchReadyCount;
        badge.hidden = ready.length === 0;
        if (badge.textContent !== String(ready.length)) {
            badge.textContent = String(ready.length);
            badge.closest('button').setAttribute('aria-label', ready.length ? `Исследования, готовых наград: ${ready.length}` : 'Исследования');
        }
        const tracked = this.researchTree.getTracked();
        const pin = this.els.researchPin;
        pin.hidden = !tracked;
        if (tracked) {
            const title = pin.querySelector('strong');
            const status = pin.querySelector('span');
            const condition = tracked.condition;
            const progress = condition?.prerequisite ? condition.label
                : condition ? `${condition.label} · ${format(condition.value)} / ${format(condition.max)}`
                    : tracked.done ? 'Изучено' : 'Награда готова';
            if (title.textContent !== tracked.name) title.textContent = tracked.name;
            if (status.textContent !== progress) status.textContent = progress;
        }
        if (document.getElementById('prestigeModal').classList.contains('open')) this.updateCollapseResearch(ready);
    }

    /**
     * Показывает, какие исследования меняются при ближайшем коллапсе.
     * @param {object[]} [ready] Исследования с готовыми наградами.
     * @returns {void}
     */
    updateCollapseResearch(ready = CONFIG.research.filter(item => isResearchRewardReady(item, game.state))) {
        const learned = CONFIG.research.filter(item => game.state.achievements.includes(item.id));
        const lost = learned.filter(item => !item.permanent).map(item => `«${item.name}»`).join(', ');
        const kept = learned.filter(item => item.permanent).map(item => `«${item.name}»`).join(', ');
        const lostText = document.getElementById('collapseLostResearch');
        lostText.hidden = !lost;
        if (lost) lostText.textContent = `• Исследования на забег: ${lost}`;
        document.getElementById('collapseKeptResearch').textContent = kept
            ? `• Постоянные исследования: ${kept}` : '• После первого коллапса можно забрать награду «Анализа комет»';
        const pending = ready.filter(item => !item.permanent).map(item => `«${item.name}»`).join(', ');
        const pendingText = document.getElementById('collapsePendingResearch');
        pendingText.hidden = !pending;
        pendingText.textContent = pending ? `Готовые награды за этот забег: ${pending}. Их можно забрать перед коллапсом.` : '';
    }

    // --- ЭФФЕКТЫ ---
    /**
     * Показывает комету, которую можно поймать.
     * @param {boolean} [isFirst] Первая ли это комета в забеге.
     * @param {boolean} [isRare] Показать редкую комету с повышенной наградой.
     * @returns {void}
     */
    spawnAnomaly(isFirst = false, isRare = false) {
        const [shortest, longest] = CONFIG.comet.flightSeconds;
        const seconds = isFirst ? CONFIG.comet.firstFlightSeconds : shortest + Math.random() * (longest - shortest);
        launchComet(document.getElementById('anomalyContainer'), {
            seconds,
            course: createCometCourse(isFirst),
            warm: isRare,
            label: isRare ? 'Поймать редкую комету' : 'Поймать комету',
            onCatch: ({ x, y }) => {
                const reward = game.getCometCatchReward(isFirst, { rare: isRare });
                game.addEnergy(reward);
                game.trySpawnArtifact();
                game.save();
                const label = isRare ? 'Редкая · ' : '';
                this.floatText(`${label}+${format(reward)}`, true, x, y);
            }
        });
        if (isFirst) this.showNotification('Первая комета уже в пути. Нажмите на её ядро, чтобы получить энергию.', '#a9deff');
    }

    /**
     * Запускает отклик диска при клике по Прото-Звезде.
     * @param {boolean} critical Использовать ли критическую вспышку.
     * @param {boolean} [resonant] Связана ли вспышка с расходом накопленного резонанса.
     * @returns {boolean} Признак того, что отклик обработан рендерером.
     */
    triggerProtoStarPulse(critical, resonant = false) {
        return game.state.currentSystem === 0 && this.protoStarRenderer.triggerPulse(critical, resonant);
    }

    /**
     * Показывает активацию протокола на текущей звезде.
     * @param {string} id Идентификатор протокола.
     * @returns {void}
     */
    triggerProtocolEffect(id) {
        if (game.state.currentSystem === 0 && this.protoStarRenderer.triggerProtocol(id)) return;
        if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

        const core = document.getElementById('coreButton');
        const stars = core.querySelectorAll('.triple-star');
        for (const star of stars.length ? stars : [core]) {
            const light = document.createElement('span');
            light.className = 'protocol-light';
            light.dataset.protocol = id;
            light.setAttribute('aria-hidden', 'true');
            light.addEventListener('animationend', () => light.remove(), { once: true });
            star.appendChild(light);
        }
    }

    triggerShockwave() {
        const el = document.getElementById('coreShockwave');
        el.classList.remove('active');
        void el.offsetWidth;
        el.classList.add('active');
    }

    /**
     * Показывает величину награды рядом с точкой её получения.
     * @param {number|string} txt Награда или готовая подпись.
     * @param {boolean} crit Выделить ли награду.
     * @param {number} x Горизонтальная координата внутри окна.
     * @param {number} y Вертикальная координата внутри окна.
     * @returns {void}
     */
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
    
    /**
     * Выпускает частицы в указанной точке окна.
     * @param {number} x Горизонтальная координата внутри окна.
     * @param {number} y Вертикальная координата внутри окна.
     * @param {string} color Цвет частиц.
     * @param {number} n Количество частиц.
     * @returns {void}
     */
    spawnParticles(x, y, color, n) {
        game.particles?.spawn(x, y, color, n);
    }

    /**
     * Открывает указанное окно игры.
     * @param {string} id Идентификатор окна.
     * @returns {void}
     */
    openModal(id) {
        if(id === 'mapModal' && !game.hasMapAccess()) {
            alert("МОДУЛЬ НЕ НАЙДЕН. ТРЕБУЕТСЯ: Варп-Двигатель (в улучшениях).");
            return;
        }
        if(id === 'mapModal') this.renderMap();
        if(id === 'voidModal') this.renderVoidShop();
        const modal = document.getElementById(id);
        modal.inert = false;
        modal.classList.add('open');
        if(id === 'researchModal') {
            this.updateResearch();
            this.researchTree.restorePosition();
            modal.querySelector('.close-modal').focus();
        }
        if(id === 'prestigeModal') this.updateCollapseResearch();
        this.rememberView({ modal: id === 'prestigeModal' ? null : id });
    }

    /**
     * Закрывает указанное окно игры.
     * @param {string} id Идентификатор окна.
     * @returns {void}
     */
    closeModal(id) {
        const modal = document.getElementById(id);
        modal.inert = true;
        modal.classList.remove('open');
        if (this.viewState.modal === id) this.rememberView({ modal: null });
        if (id === 'researchModal') {
            this.researchTree.setVisible(false);
            const origin = this.researchMapOrigin;
            this.researchMapOrigin = null;
            if (origin === null) document.querySelector('.btn-research').focus();
            else {
                this.openModal('mapModal');
                document.querySelector(`[data-system-research="${origin}"]`)?.focus();
            }
        }
    }
}

class Starfield {
    constructor() {
        this.c = document.getElementById('starfield');
        this.ctx = this.c.getContext('2d');
        this.stars = [];
        /** Отрисовка рассеянной туманности. */
        this.drawProto = null;
        /** Признак текущей сцены Прото-Звезды. */
        this.protoActive = false;
        /** Время анимации туманности в секундах. */
        this.protoTime = 0;
        /** Отметка предыдущего кадра туманности в миллисекундах. */
        this.protoFrame = null;
        /** Время последней отрисовки туманности в секундах. */
        this.protoPaint = 0;
        /** Настройка уменьшения движения. */
        this.motion = matchMedia('(prefers-reduced-motion: reduce)');
        /** Обработчик браузерного кадра. */
        this.onFrame = timestamp => this.loop(timestamp);
        this.resize();
        window.addEventListener('resize', () => this.resize());
        requestAnimationFrame(this.onFrame);
    }

    resize() {
        this.c.width = window.innerWidth;
        this.c.height = window.innerHeight;
        this.initStars();
        if (this.protoActive) this.drawProto(this.protoTime);
    }

    initStars() {
        this.stars = [];
        const count = getGameStarCount(this.c.width, this.c.height);
        for (let index = 0; index < count; index++) {
            const distant = index >= 150;
            this.stars.push({
                x: Math.random() * this.c.width,
                y: Math.random() * this.c.height,
                s: Math.random() * (distant ? 1.25 : 2),
                a: Math.random() * (distant ? .65 : 1)
            });
        }
    }
    /**
     * Включает фон выбранной системы.
     * @param {number} systemId Идентификатор текущей системы.
     * @returns {void}
     */
    setSystem(systemId) {
        if (systemId === 0 && !this.drawProto) this.drawProto = createProtoNebulaDraw(this.c, true);
        const active = systemId === 0 && Boolean(this.drawProto);
        if (active === this.protoActive) return;

        this.protoActive = active;
        this.protoFrame = null;
        this.protoPaint = this.protoTime;
        if (active) this.drawProto(this.protoTime);
        else this.drawMovingStars();
    }

    /**
     * Отрисовывает звёздное поле для остальных систем.
     * @returns {void}
     */
    drawMovingStars() {
        this.ctx.clearRect(0,0,this.c.width,this.c.height);
        this.ctx.fillStyle = '#fff';
        this.stars.forEach(s => {
            s.x -= s.s * 0.15;
            if(s.x < 0) s.x = this.c.width;
            this.ctx.globalAlpha = s.a;
            this.ctx.beginPath(); this.ctx.arc(s.x, s.y, s.s, 0, 6.28); this.ctx.fill();
        });
        this.ctx.globalAlpha = 1;
    }

    /**
     * Обновляет фон системы в браузерном кадре.
     * @param {number} timestamp Время кадра в миллисекундах.
     * @returns {void}
     */
    loop(timestamp) {
        if (this.protoActive) {
            if (!this.motion.matches && this.protoFrame !== null) {
                this.protoTime += Math.min(timestamp - this.protoFrame, 100) / 1000;
                const step = 1 / 24;
                const sincePaint = this.protoTime - this.protoPaint;
                if (sincePaint >= step) {
                    this.drawProto(this.protoTime);
                    this.protoPaint = this.protoTime - sincePaint % step;
                }
            }
            this.protoFrame = timestamp;
        } else {
            this.drawMovingStars();
        }
        requestAnimationFrame(this.onFrame);
    }
}

class ParticleSystem {
    constructor() {
        this.c = document.getElementById('fxCanvas');
        this.ctx = this.c.getContext('2d');
        this.p = [];
        this.resize();
        window.addEventListener('resize', () => this.resize());
        this.loop();
    }
    /**
     * Подгоняет полотно частиц под размер окна.
     * @returns {void}
     */
    resize() {
        this.c.width = window.innerWidth;
        this.c.height = window.innerHeight;
    }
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
        this.ctx.clearRect(0, 0, this.c.width, this.c.height);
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
