/* --- GAME LOGIC --- */
class Game {
    constructor() {
        this.state = this.getEmptyState();
        this.prod = 0; 
        this.click = 1; 
        this.crit = 0;
        this.critMult = 3;
        this.discount = 1;
        
        // Для отображения в UI: сколько приносит именно текущая система (локально)
        this.currentSystemProd = 0; 

        this.starfield = null;
        this.particles = null;
        this.lastTime = Date.now();
        this.saveBlocked = false;

        this.buyMult = 1;
    }

    getEmptyState() {
        // Инициализируем хранилище данных для каждой системы из конфига
        let systemsData = {};
        
        // Проверяем, загружен ли CONFIG, чтобы избежать ошибок при инициализации до загрузки скрипта
        if (typeof CONFIG !== 'undefined' && CONFIG.systems) {
            CONFIG.systems.forEach(sys => {
                let builds = {};
                // Инициализируем счетчики для каждого уникального здания системы
                if(sys.buildings) {
                    sys.buildings.forEach(b => builds[b.id] = 0);
                }
                
                systemsData[sys.id] = {
                    buildings: builds,
                    visuals: [] // Массив ID купленных визуальных улучшений
                };
            });
        }

        return {
            energy: 0,
            totalEnergy: 0,
            dust: 0,
            
            // Основное хранилище прогресса по системам
            systemsData: systemsData,
            
            // Глобальные данные
            upgrades: [],      // Глобальные технологии
            modules: {},       // Состояние модулей (unlocked, cd)
            activeModules: {}, // Активные эффекты модулей
            stasisBuffer: 0,
            achievements: [], 
            voidUpgrades: {},  // Улучшения Бездны
            artifacts: [],     // Найденные артефакты
            
            currentSystem: 0,
            unlockedSystems: [0],
            /** Состояние ближайшей кометы в забеге. */
            comet: {
                /** Признак первой кометы в забеге. */
                first: true,
                /** Секунды до появления или null до первой постройки. */
                remaining: null
            },
            lastSaveTime: Date.now()
        };
    }

    init() {
        this.load();

        this.lastTime = Date.now();
        this.recalc(this.lastTime);
        // Применяем визуал текущей системы при старте
        const sys = CONFIG.systems[this.state.currentSystem];
        if(ui) {
            ui.init();
            ui.applySystemVisuals(sys);
            ui.updateFast();
        }
        
        if(ui) ui.rebuildOrbits();
        
        // Главный цикл
        requestAnimationFrame((t) => this.loop(t));
        
        setInterval(() => this.save(), 15000);
        setInterval(() => this.checkAchievements(), 1000);
        window.addEventListener('pagehide', () => this.save());
    }

    recalc(now = Date.now()) {
        // 1. Базовые глобальные модификаторы (Артефакты, Бездна)
        let artGlobal = 1;
        let artClick = 1;
        let artCritMult = 0;

        CONFIG.artifacts.forEach(art => {
            if(this.state.artifacts.includes(art.id)) {
                if(art.type === 'global') artGlobal *= art.val;
                if(art.type === 'click') artClick *= art.val;
                if(art.type === 'crit_mult') artCritMult += (art.val - 1); 
            }
        });

        // Пассив Бездны
        const vPassiveLvl = this.state.voidUpgrades['v_passive'] || 0;
        let voidGlobal = 1 + (vPassiveLvl * 0.10);

        this.critMult = 3 * (1 + artCritMult);

        // 2. Глобальные Технологии (обычные upgrades)
        let techGlobal = 1;
        this.state.upgrades.forEach(uid => {
            const u = CONFIG.upgrades.find(x => x.id === uid);
            if(u && u.type === 'global') techGlobal *= u.multiplier;
        });
        CONFIG.research.forEach(r => {
            if(r.type === 'global' && this.state.achievements.includes(r.id)) techGlobal *= r.mult;
        });

        let globalMult = techGlobal * artGlobal * voidGlobal * (1 + this.state.dust * 0.01);
        if(this.isActive('m_overcharge', now)) globalMult *= 5;

        // 3. РАСЧЕТ ДОБЫЧИ ПО ВСЕМ СИСТЕМАМ (Галактическая сеть)
        let totalProd = 0;
        this.currentSystemProd = 0;
        
        this.state.unlockedSystems.forEach(sysId => {
            const sysConfig = CONFIG.systems.find(s => s.id === sysId);
            // Защита от ошибок, если система была удалена из конфига
            if (!sysConfig) return;

            // Данные игрока по этой системе
            const sysData = this.state.systemsData[sysId];
            if (!sysData) return;
            
            // А. Считаем сумму добычи зданий в этой системе
            let sysBase = 0;
            sysConfig.buildings.forEach(b => {
                const count = sysData.buildings[b.id] || 0;
                // Тут можно добавить локальные улучшения для зданий, если будут
                sysBase += count * b.baseProd;
            });

            // Б. Применяем множитель самой системы (из конфига)
            let sysMult = sysConfig.eMult;

            // В. Применяем множители от КУПЛЕННЫХ визуальных модификаций этой системы
            sysData.visuals.forEach(vid => {
                const v = sysConfig.visuals.find(x => x.id === vid);
                if(v) sysMult *= v.mult;
            });

            // Итоговая добыча системы (до глобальных бонусов)
            let sysFinal = sysBase * sysMult;
            
            // Сохраняем добычу ТЕКУЩЕЙ системы для отображения в UI (чтобы игрок видел вклад того, где он находится)
            if(sysId === this.state.currentSystem) {
                this.currentSystemProd = sysFinal * globalMult;
            }

            totalProd += sysFinal;
        });

        this.prod = totalProd * globalMult;

        // 5. Сила клика
        let c = 1;
        if(this.state.upgrades.includes('c1')) c *= 2;
        
        CONFIG.research.forEach(r => {
            if(this.state.achievements.includes(r.id) && r.type === 'click') {
                c *= r.mult;
            }
        });
        
        c *= artClick;
        
        const vClickLvl = this.state.voidUpgrades['v_click'] || 0;
        if(vClickLvl > 0) c *= (1 + vClickLvl * 0.50);

        // База клика зависит от общей добычи (5%), но минимум 1
        this.click = (1 + (this.prod * 0.05)) * c; 

        // 6. Шанс крита
        this.crit = 0.05; 
        if(this.state.upgrades.includes('c_crit')) this.crit += 0.1;
        CONFIG.research.forEach(r => {
            if(this.state.achievements.includes(r.id) && r.type === 'crit') this.crit += r.val;
        });
    }

    loop() {
        const now = Date.now();
        this.advanceTime(now);
        ui.updateModulesVisuals();
        requestAnimationFrame(() => this.loop());
    }

    advanceTime(now) {
        if(now < this.lastTime) return;

        let cursor = this.lastTime;
        let anomalyTime = 0;
        while(true) {
            let next = now;
            let expired = false;
            for(const [id, end] of Object.entries(this.state.activeModules)) {
                if(end > cursor) {
                    next = Math.min(next, end);
                    continue;
                }

                delete this.state.activeModules[id];
                expired = true;
                if(id === 'm_stasis') {
                    const reward = this.state.stasisBuffer * 3;
                    this.state.stasisBuffer = 0;
                    this.addEnergy(reward);
                    if(reward > 0) {
                        ui.floatText(`СТАЗИС: +${format(reward)}`, true, window.innerWidth / 2, window.innerHeight / 2);
                    }
                }
            }
            if(expired) this.recalc(cursor);
            if(cursor === now) break;

            const seconds = (next - cursor) / 1000;
            const timeMult = this.isActive('m_warp', cursor) ? 10 : 1;
            const gain = this.prod * seconds * timeMult;
            if(this.isActive('m_stasis', cursor)) {
                this.state.stasisBuffer += gain;
            } else {
                this.addEnergy(gain);
                anomalyTime += seconds;
            }
            cursor = next;
        }
        this.lastTime = now;
        if(anomalyTime > 0) this.handleAnomalies(Math.min(anomalyTime, 5));
    }

    addEnergy(amt) {
        if(!Number.isFinite(amt) || amt <= 0) return;
        const energy = this.state.energy + amt;
        const totalEnergy = this.state.totalEnergy + amt;
        if(!Number.isFinite(energy) || !Number.isFinite(totalEnergy)) return;
        this.state.energy = energy;
        this.state.totalEnergy = totalEnergy;
        ui.updateFast();
    }

    /**
     * Отсчитывает время до появления кометы.
     * @param {number} dt Прошедшее игровое время в секундах.
     * @returns {void}
     */
    handleAnomalies(dt) {
        const comet = this.state.comet;
        if (comet.remaining === null) return;

        comet.remaining -= dt;
        if (comet.remaining > 0) return;

        const isFirst = comet.first;
        const { intervalMin, intervalMax } = CONFIG.comet;
        comet.first = false;
        comet.remaining = intervalMin + Math.random() * (intervalMax - intervalMin);
        this.save();
        ui.spawnAnomaly(isFirst);
    }

    trySpawnArtifact() {
        const sysId = this.state.currentSystem;
        const art = CONFIG.artifacts.find(a => a.systemId === sysId);
        
        if(art && !this.state.artifacts.includes(art.id)) {
            let chance = 0.20;
            const luckLvl = this.state.voidUpgrades['v_luck'] || 0;
            chance += (luckLvl * 0.10);

            if(Math.random() < chance) {
                this.state.artifacts.push(art.id);
                this.recalc();
                ui.showNotification(`АРТЕФАКТ НАЙДЕН: ${art.name}`, '#bd00ff');
                ui.renderMap();
            }
        }
    }

    clickCore(e, silent = false) {
        let amt = this.click;
        let isCrit = Math.random() < this.crit;
        if(isCrit) amt *= this.critMult;
        
        this.addEnergy(amt);

        if(!silent && e && ui) {
            ui.floatText(amt, isCrit, e.clientX, e.clientY);
            ui.triggerShockwave();
            const color = CONFIG.systems[this.state.currentSystem].color;
            ui.spawnParticles(e.clientX, e.clientY, color, isCrit ? 20 : 6);
        }
    }

    // --- MARKET LOGIC ---
    setBuyMult(n) {
        this.buyMult = n;

        const btns = document.querySelectorAll('.btn-mult');
        btns.forEach(btn => {
            btn.classList.remove('active');
            if (btn.getAttribute('onclick').includes(`(${n})`)) {
                btn.classList.add('active');
            }
        });

        ui.updateButtons();
    }

    getBuyCalc(type, item) {
        // Расчет стоимости для разных типов товаров
        if (type === 'building') {
            const sysId = this.state.currentSystem;
            const sysData = this.state.systemsData[sysId];
            const currentCount = sysData.buildings[item.id] || 0;
            
            let amount = 0;
            let price = 0;
            let tempCost = 0;
            
            // MAX покупка
            if (this.buyMult === -1) {
                tempCost = getBuildingPrice(item, currentCount);
                let tempEnergy = this.state.energy;
                
                // Если не хватает даже на 1
                if (tempEnergy < tempCost) {
                    return { count: 1, cost: tempCost, canAfford: false };
                }

                while (tempEnergy >= tempCost && amount < 1000) {
                    price += tempCost;
                    tempEnergy -= tempCost;
                    amount++;
                    tempCost = getBuildingPrice(item, currentCount + amount);
                }
            } else {
                // Фиксированное количество (1, 5, 10)
                amount = this.buyMult;
                for(let i = 0; i < amount; i++) {
                    price += getBuildingPrice(item, currentCount + i);
                }
            }

            return { 
                count: amount, 
                cost: price, 
                canAfford: this.state.energy >= price 
            };
        }
        
        if (type === 'visual') {
            // Визуальные улучшения покупаются один раз
            return { count: 1, cost: item.cost, canAfford: this.state.energy >= item.cost };
        }

        return { count: 0, cost: 0, canAfford: false };
    }
	
    getVoidCost(id) {
        const u = CONFIG.voidUpgrades.find(x => x.id === id);
        const lvl = this.state.voidUpgrades[id] || 0;
        if(lvl >= u.max) return Infinity;
        return Math.floor(u.baseCost * Math.pow(u.scale, lvl));
    }

    buy(type, id) {
        let success = false;
        const sysId = this.state.currentSystem;

        if(type === 'building') {
            // Находим здание в конфиге ТЕКУЩЕЙ системы
            const sysConfig = CONFIG.systems.find(s => s.id === sysId);
            const b = sysConfig.buildings.find(x => x.id === id);
            
            if (b) {
                const calc = this.getBuyCalc('building', b);
                if(calc.canAfford && calc.count > 0) {
                    this.state.energy -= calc.cost;
                    // Обновляем количество в данных системы
                    this.state.systemsData[sysId].buildings[id] = 
                        (this.state.systemsData[sysId].buildings[id] || 0) + calc.count;
                    if (this.state.comet.remaining === null) {
                        this.state.comet.remaining = CONFIG.comet.firstDelay;
                    }

                    ui.addOrbitObject(id); // Обновляем орбиту
                    success = true;
                }
            }
        } 
        else if (type === 'visual') {
            // Покупка модификации звезды
            const sysConfig = CONFIG.systems.find(s => s.id === sysId);
            const v = sysConfig.visuals.find(x => x.id === id);
            const sysData = this.state.systemsData[sysId];
            
            if (v && !sysData.visuals.includes(id)) {
                if (this.state.energy >= v.cost) {
                    this.state.energy -= v.cost;
                    sysData.visuals.push(id);

                    // Сразу применяем визуал
                    ui.applySystemVisuals(sysConfig);
                    ui.rebuildOrbits();
                    ui.showNotification(`МОДИФИКАЦИЯ УСТАНОВЛЕНА: ${v.name}`);
                    success = true;
                }
            }
        }
        else if (type === 'upgrade') {
            const u = CONFIG.upgrades.find(x => x.id === id);
            if(this.state.energy >= u.cost && !this.state.upgrades.includes(id)) {
                this.state.energy -= u.cost;
                this.state.upgrades.push(id);
                if(u.type === 'unlock_map') {
                    alert("СИСТЕМА НАВИГАЦИИ ОНЛАЙН. ДОСТУПНА ЗВЕЗДНАЯ КАРТА.");
                    ui.renderMap();
                }
                ui.renderUpgrades(); 
                success = true;
            }
        } 
        else if (type === 'void') {
            const cost = this.getVoidCost(id);
            const u = CONFIG.voidUpgrades.find(x => x.id === id);
            const currentLvl = this.state.voidUpgrades[id] || 0;
            
            if(currentLvl < u.max && this.state.dust >= cost) {
                this.state.dust -= cost;
                this.state.voidUpgrades[id] = currentLvl + 1;
                ui.renderVoidShop();
                success = true;
            }
        }

        if(success) {
            this.recalc();
            ui.updateFast();
            ui.updateButtons(); 
            ui.renderShop(); // Перерисовать магазин (например, чтобы скрыть купленное улучшение)
        }
    }

    // --- MODULES ---
    unlockModule(id) {
        const m = CONFIG.modules.find(x => x.id === id);
        if(m && this.state.energy >= m.unlockCost && !this.state.modules[id]) {
            this.state.energy -= m.unlockCost;
            this.state.modules[id] = { unlocked: true, cd: 0 };
            ui.updateFast();
            ui.renderModules();
            ui.showNotification(`МОДУЛЬ УСТАНОВЛЕН: ${m.name}`);
        }
    }

    activateModule(id) {
        const now = Date.now();
        const mState = this.state.modules[id];
        const mConf = CONFIG.modules.find(x => x.id === id);
        
        if(!mConf || !mState || !mState.unlocked || now < mState.cd) return;
        this.advanceTime(now);

        let activated = false;
        
        if(id === 'm_overcharge' || id === 'm_warp' || id === 'm_stasis') {
            this.state.activeModules[id] = now + (mConf.duration * 1000);
            activated = true;
        } else if (id === 'm_repair') {
            const gain = this.prod * 300; // 5 минут добычи
            if(gain > 0) {
                this.addEnergy(gain);
                ui.floatText(`+${format(gain)}`, true, window.innerWidth/2, window.innerHeight/2);
                activated = true;
            }
        }

        if(activated) {
            mState.cd = now + (mConf.cd * 1000);
            this.recalc();
            ui.renderModules();
            ui.triggerShockwave();
        }
    }

    isActive(id, now = Date.now()) {
        return (this.state.activeModules[id] || 0) > now;
    }

    // --- RESEARCH ---
    checkAchievements() {
        let changed = false;
        // Простой подсчет общего количества построек во всех системах
        let totalBuilds = 0;
        Object.values(this.state.systemsData).forEach(sys => {
            Object.values(sys.buildings).forEach(count => totalBuilds += count);
        });

        CONFIG.research.forEach(r => {
            if(this.state.achievements.includes(r.id)) return;
            
            let pass = false;
            if(r.req.energy && this.state.totalEnergy >= r.req.energy) pass = true;
            if(r.req.dust && this.state.dust >= r.req.dust) pass = true;
            if(r.req.build_count && totalBuilds >= r.req.build_count) pass = true;

            if(pass) {
                this.state.achievements.push(r.id);
                ui.showNotification(`ИССЛЕДОВАНИЕ: ${r.name}`);
                changed = true;
            }
        });

        if(changed) {
            this.recalc();
            ui.renderResearch();
        }
    }

    // --- PRESTIGE ---
    getPrestigeGain() {
        if(this.state.totalEnergy < 1000000) return 0;
        const system = CONFIG.systems[this.state.currentSystem];
        return Math.floor(Math.sqrt(this.state.totalEnergy / 1000000) * system.dMult);
    }

    doPrestige() {
        const gain = this.getPrestigeGain();
        if(gain <= 0) return;
        
        const nextState = this.getEmptyState();
        nextState.voidUpgrades = this.state.voidUpgrades;
        nextState.unlockedSystems = this.state.unlockedSystems;
        nextState.dust = this.state.dust + gain;
        nextState.artifacts = this.state.artifacts;
        if(this.hasMapAccess()) nextState.upgrades.push('sys_exp');
        nextState.energy = (nextState.voidUpgrades.v_start || 0) * 5000;
        nextState.systemsData[nextState.currentSystem].buildings[CONFIG.starterSatelliteId] = 1;
        nextState.comet.remaining = CONFIG.comet.firstDelay;

        this.replaceSave(nextState);
    }

    // --- TRAVEL & SYSTEM LOGIC ---
    hasMapAccess() {
        return this.state.upgrades.includes('sys_exp') || this.state.unlockedSystems.length > 1;
    }

    getSystemUnlockCost(id) {
        return id * 1000;
    }

    travelTo(sysId) {
        if(!this.state.unlockedSystems.includes(sysId)) return;
        this.advanceTime(Date.now());
        this.state.currentSystem = sysId;
        this.recalc();
        
        // Затемнение экрана для эффекта перехода
        document.body.style.filter = "brightness(0)";
        setTimeout(() => {
            if(this.state.currentSystem !== sysId) return;
            if(ui) {
                const sys = CONFIG.systems[sysId];
                
                // 1. Применяем визуал (цвета, звезда, купленные улучшения)
                ui.applySystemVisuals(sys);
                
                // 2. Перестраиваем орбиты (постройки новой системы)
                ui.rebuildOrbits();
                
                // 3. Обновляем UI
                ui.renderMap();
                ui.renderShop(); 
                ui.updateButtons();
            }
            document.body.style.filter = "";
        }, 500);
    }

    unlockSystem(id) {
        if(!this.hasMapAccess() || !this.state.systemsData[id] || this.state.unlockedSystems.includes(id)) return;
        const cost = this.getSystemUnlockCost(id);
        if(this.state.dust < cost) return;

        this.state.dust -= cost;
        this.state.unlockedSystems.push(id);
        this.recalc();
        ui.updateSlow();
        ui.renderMap();
    }

    save() {
        if(this.saveBlocked) return;
        try {
            this.writeSave(this.state);
        } catch {
            this.saveBlocked = true;
            ui.showNotification('Не удалось сохранить игру. Скопируйте код текущего прогресса через экспорт.');
        }
    }

    load() {
        try {
            const code = localStorage.getItem('nebula_evo_save_v2');
            if(code) this.state = this.decodeSave(code);
        } catch {
            this.saveBlocked = true;
            ui.showNotification('Не удалось загрузить сохранение. Автосохранение приостановлено.');
        }
    }

    decodeSave(code) {
        const text = code.trim();
        const saved = JSON.parse(text.startsWith('{') ? text : atob(text));
        const invalid = () => new Error('В сохранении обнаружены некорректные данные.');
        const record = (value = {}) => {
            if(!value || typeof value !== 'object' || Array.isArray(value)) throw invalid();
            return value;
        };
        const number = (value = 0) => {
            if(!Number.isFinite(value) || value < 0) throw invalid();
            return value;
        };
        const count = (value, max = Number.MAX_SAFE_INTEGER) => {
            const result = number(value);
            if(!Number.isSafeInteger(result)) throw invalid();
            return Math.min(result, max);
        };
        const ids = (value = [], items) => {
            if(!Array.isArray(value)) throw invalid();
            return items.filter(item => value.includes(item.id)).map(item => item.id);
        };
        record(saved);
        if(!Object.hasOwn(saved, 'energy')) throw invalid();

        const state = this.getEmptyState();
        state.energy = number(saved.energy);
        state.totalEnergy = number(saved.totalEnergy ?? state.energy);
        state.dust = number(saved.dust);
        state.upgrades = ids(saved.upgrades, CONFIG.upgrades);
        state.achievements = ids(saved.achievements, CONFIG.research);
        state.artifacts = ids(saved.artifacts, CONFIG.artifacts);
        state.unlockedSystems = ids([0, ...ids(saved.unlockedSystems, CONFIG.systems)], CONFIG.systems);
        if(state.unlockedSystems.includes(saved.currentSystem)) state.currentSystem = saved.currentSystem;

        const systems = record(saved.systemsData);
        for(const system of CONFIG.systems) {
            const data = record(systems[system.id]);
            const buildings = record(data.buildings);
            const target = state.systemsData[system.id];
            target.visuals = ids(data.visuals, system.visuals);
            for(const building of system.buildings) {
                target.buildings[building.id] = count(buildings[building.id]);
            }
        }

        if (Object.hasOwn(saved, 'comet')) {
            const comet = record(saved.comet);
            if (typeof comet.first !== 'boolean') throw invalid();
            state.comet.first = comet.first;
            state.comet.remaining = comet.remaining === null ? null : number(comet.remaining);
        } else if (Object.values(state.systemsData).some(data => Object.values(data.buildings).some(count => count > 0))) {
            state.comet.first = false;
            state.comet.remaining = CONFIG.comet.intervalMin;
        }

        const voidUpgrades = record(saved.voidUpgrades);
        for(const upgrade of CONFIG.voidUpgrades) {
            const level = count(voidUpgrades[upgrade.id], upgrade.max);
            if(level > 0) state.voidUpgrades[upgrade.id] = level;
        }

        const modules = record(saved.modules);
        const activeModules = record(saved.activeModules);
        for(const module of CONFIG.modules) {
            if(!record(modules[module.id]).unlocked) continue;
            state.modules[module.id] = { unlocked: true, cd: number(modules[module.id].cd) };
            const end = number(activeModules[module.id]);
            if(module.duration > 0 && end > 0) state.activeModules[module.id] = end;
        }
        if(state.activeModules.m_stasis) state.stasisBuffer = number(saved.stasisBuffer);
        return state;
    }

    writeSave(state) {
        state.lastSaveTime = Date.now();
        localStorage.setItem('nebula_evo_save_v2', btoa(JSON.stringify(state)));
    }

    replaceSave(state) {
        try {
            this.writeSave(state);
        } catch {
            alert('Не удалось записать сохранение. Текущий прогресс сохранён в открытой игре.');
            return;
        }
        this.state = state;
        this.saveBlocked = true;
        location.reload();
    }

    async exportSave() {
        const code = btoa(JSON.stringify(this.state));
        try {
            await navigator.clipboard.writeText(code);
            alert("Код сохранения скопирован в буфер обмена!");
        } catch {
            prompt("Скопируйте этот код:", code);
        }
    }

    importSavePrompt() {
        const str = prompt("Вставьте код сохранения (перезапишет текущий прогресс):");
        if(!str?.trim()) return;

        let state;
        try {
            state = this.decodeSave(str);
        } catch {
            alert('Не удалось прочитать код сохранения. Текущий прогресс сохранён.');
            return;
        }
        this.replaceSave(state);
    }

    hardReset() {
        if(confirm('ВНИМАНИЕ: Это полностью удалит сохранение. Продолжить?')) {
            try {
                localStorage.removeItem('nebula_evo_save_v2');
            } catch {
                alert('Не удалось удалить сохранение.');
                return;
            }
            this.saveBlocked = true;
            location.reload();
        }
    }
}
