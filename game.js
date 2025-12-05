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
        this.anomalyTimer = 20; 
        this.autoClickTimer = 0;
        this.stasisBuffer = 0;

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
            achievements: [], 
            voidUpgrades: {},  // Улучшения Бездны
            artifacts: [],     // Найденные артефакты
            
            currentSystem: 0,
            unlockedSystems: [0],
            lastSaveTime: Date.now()
        };
    }

    init() {
        this.load();
        
        // Проверка миграции: если в сохранении старая структура (нет systemsData), делаем сброс с сохранением энергии
        if (!this.state.systemsData || Object.keys(this.state.systemsData).length === 0) {
            console.warn("Save structure mismatch. Migrating to Galactic Network structure...");
            const oldEnergy = this.state.energy || 0;
            const oldDust = this.state.dust || 0;
            const oldVoid = this.state.voidUpgrades || {};
            
            this.state = this.getEmptyState();
            this.state.energy = oldEnergy;
            this.state.dust = oldDust;
            this.state.voidUpgrades = oldVoid;
        }

        // Применяем визуал текущей системы при старте
        const sys = CONFIG.systems[this.state.currentSystem];
        if(ui) {
            ui.init();
            ui.applySystemVisuals(sys);
        }
        
        this.recalc();
        if(ui) ui.rebuildOrbits();
        
        // Главный цикл
        requestAnimationFrame((t) => this.loop(t));
        
        setInterval(() => this.save(), 15000);
        setInterval(() => this.checkAchievements(), 1000);
    }

    recalc() {
        // 1. Базовые глобальные модификаторы (Артефакты, Бездна)
        let artGlobal = 1;
        let artClick = 1;
        let artCritMult = 0;
        let artDiscount = 1;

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

        // 3. РАСЧЕТ ДОБЫЧИ ПО ВСЕМ СИСТЕМАМ (Галактическая сеть)
        let totalProd = 0;
        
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
                // Локальная добыча тоже получает глобальные бонусы в итоговом зачете, 
                // но для UI можем показать "грязный" или "чистый" доход. Покажем полный.
                this.currentSystemProd = sysFinal * techGlobal * artGlobal * voidGlobal * (1 + this.state.dust * 0.01);
            }

            totalProd += sysFinal;
        });

        // 4. Применяем глобальные множители к сумме всех систем
        let g = techGlobal * artGlobal * voidGlobal;

        // Модули (например, Overcharge x5)
        if(this.isActive('m_overcharge')) g *= 5;
        
        // Бонус от Пыли (Престиж)
        g *= (1 + this.state.dust * 0.01);

        this.prod = totalProd * g;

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
        const dt = (now - this.lastTime) / 1000;
        this.lastTime = now;

        // Обработка искажения времени (модуль Warp)
        let timeMult = 1;
        if(this.isActive('m_warp')) timeMult = 10;
        const effectiveDt = dt * timeMult;

        if(dt > 0) { 
            // Логика Стазиса
            if(this.isActive('m_stasis')) {
                this.stasisBuffer += this.prod * effectiveDt;
            } else {
                this.addEnergy(this.prod * effectiveDt);
                this.handleAnomalies(Math.min(dt, 5)); 
                this.handleAutoClick(effectiveDt);
            }
        }

        // Проверка таймеров модулей
        let recalcNeeded = false;
        for(let id in this.state.activeModules) {
            if(now > this.state.activeModules[id]) {
                // Если закончился Стазис
                if(id === 'm_stasis') {
                    const reward = this.stasisBuffer * 3;
                    this.addEnergy(reward);
                    ui.floatText(`СТАЗИС: +${format(reward)}`, true, window.innerWidth/2, window.innerHeight/2);
                    this.stasisBuffer = 0;
                }
                delete this.state.activeModules[id];
                recalcNeeded = true;
            }
        }
        if(recalcNeeded) {
            this.recalc();
            ui.updateModulesVisuals();
        }

        ui.updateModulesVisuals();
        requestAnimationFrame(() => this.loop());
    }

    addEnergy(amt) {
        if(isNaN(amt)) return;
        this.state.energy += amt;
        this.state.totalEnergy += amt;
        ui.updateFast();
    }

    handleAnomalies(dt) {
        this.anomalyTimer -= dt;
        if(this.anomalyTimer <= 0) {
            this.anomalyTimer = 60 + Math.random() * 120; 
            ui.spawnAnomaly();
        }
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

    handleAutoClick(dt) {
        // Если есть автокликер из Бездны (можно добавить позже в конфиг)
        // Пока оставим заглушку или логику, если она была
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
                tempCost = Math.floor(item.baseCost * Math.pow(1.15, currentCount));
                let tempEnergy = this.state.energy;
                
                // Если не хватает даже на 1
                if (tempEnergy < tempCost) {
                    return { count: 1, cost: tempCost, canAfford: false };
                }

                while (tempEnergy >= tempCost && amount < 1000) {
                    price += tempCost;
                    tempEnergy -= tempCost;
                    amount++;
                    tempCost = Math.floor(item.baseCost * Math.pow(1.15, currentCount + amount));
                }
            } else {
                // Фиксированное количество (1, 5, 10)
                amount = this.buyMult;
                for(let i = 0; i < amount; i++) {
                    price += Math.floor(item.baseCost * Math.pow(1.15, currentCount + i));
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
            ui.updateButtons(); 
            ui.renderShop(); // Перерисовать магазин (например, чтобы скрыть купленное улучшение)
        }
    }

    // --- MODULES ---
    unlockModule(id) {
        const m = CONFIG.modules.find(x => x.id === id);
        if(this.state.energy >= m.unlockCost && !this.state.modules[id]) {
            this.state.energy -= m.unlockCost;
            this.state.modules[id] = { unlocked: true, cd: 0 };
            ui.renderModules();
            ui.showNotification(`МОДУЛЬ УСТАНОВЛЕН: ${m.name}`);
        }
    }

    activateModule(id) {
        const now = Date.now();
        const mState = this.state.modules[id];
        const mConf = CONFIG.modules.find(x => x.id === id);
        
        if(!mState || !mState.unlocked || now < mState.cd) return;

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

    isActive(id) {
        return this.state.activeModules[id] && this.state.activeModules[id] > Date.now();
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
        
        // Формула: sqrt(TotalEnergy / 1M)
        let base = Math.sqrt(this.state.totalEnergy / 1000000);
        
        // Бонус от Бездны
        const vLvl = this.state.voidUpgrades['v_dust'] || 0;
        base *= (1 + vLvl * 0.1);

        return Math.floor(base);
    }

    doPrestige() {
        const gain = this.getPrestigeGain();
        
        // Сохраняем то, что должно пережить сброс
        const savedVoid = this.state.voidUpgrades;
        const savedSystems = this.state.unlockedSystems; // Системы остаются открытыми (Галактическая сеть)
        const savedDust = this.state.dust + gain;
        const savedArtifacts = this.state.artifacts; 
        
        // Полный сброс состояния
        this.state = this.getEmptyState();
        
        // Восстанавливаем сохраненное
        this.state.voidUpgrades = savedVoid;
        this.state.unlockedSystems = savedSystems;
        this.state.dust = savedDust;
        this.state.artifacts = savedArtifacts;

        // Стартовый бонус энергии от Бездны
        const startLvl = this.state.voidUpgrades['v_start'] || 0;
        if(startLvl > 0) this.state.energy = startLvl * 5000;

        this.save();
        location.reload();
    }

    // --- TRAVEL & SYSTEM LOGIC ---
    travelTo(sysId) {
        this.state.currentSystem = sysId;
        
        // Затемнение экрана для эффекта перехода
        document.body.style.filter = "brightness(0)";
        setTimeout(() => {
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
                
                // Если открыта панель модификаций, обновить и её
                const sysPanel = document.getElementById('systemPanel');
                if(sysPanel && !sysPanel.classList.contains('hidden')) {
                    ui.renderShop(); // renderShop обновляет и systemPanel
                }
            }
            this.recalc();
            document.body.style.filter = "brightness(1)";
        }, 500);
    }

    unlockSystem(id, cost) {
        if(this.state.dust >= cost) {
            this.state.dust -= cost;
            this.state.unlockedSystems.push(id);
            // systemsData уже инициализирована в getEmptyState, 
            // но на всякий случай можно проверить
            if(!this.state.systemsData[id]) {
                // Инициализация, если вдруг (хотя не должно)
                this.state = this.getEmptyState(); // Опасно, лучше сделать проверку в init
            }
            
            ui.renderMap();
        }
    }

    // --- SAVE / LOAD ---
    save() {
        this.state.lastSaveTime = Date.now();
        localStorage.setItem('nebula_evo_save_v2', btoa(JSON.stringify(this.state)));
    }

    load() {
        const d = localStorage.getItem('nebula_evo_save_v2');
        if(d) {
            try {
                this.importState(atob(d));
            } catch(e) { console.error("Save Corrupt"); }
        }
    }

    importState(jsonStr) {
        try {
            const p = JSON.parse(jsonStr);
            // Объединяем состояния. Глубокое слияние для systemsData важно.
            this.state = { 
                ...this.state, 
                ...p,
                systemsData: { ...this.state.systemsData, ...(p.systemsData || {}) }
            };
        } catch(e) {
            console.error(e);
            alert("Ошибка импорта сохранения.");
        }
    }

    exportSave() {
        this.save();
        const str = localStorage.getItem('nebula_evo_save_v2');
        navigator.clipboard.writeText(str).then(() => {
            alert("Код сохранения скопирован в буфер обмена!");
        }).catch(() => {
            prompt("Скопируйте этот код:", str);
        });
    }

    importSavePrompt() {
        const str = prompt("Вставьте код сохранения (перезапишет текущий прогресс):");
        if(str) {
            this.importState(str);
            this.save();
            location.reload();
        }
    }

    hardReset() {
        if(confirm('ВНИМАНИЕ: Это полностью удалит сохранение. Продолжить?')) {
            localStorage.removeItem('nebula_evo_save_v2');
            location.reload();
        }
    }
}