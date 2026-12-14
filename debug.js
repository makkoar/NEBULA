class DebugSystem {
    constructor() {
        this.active = false;
        this.secretBuffer = [];
        this.secretTimer = null;
        this.storageKey = 'nebula-debug-toggle-visible';
        this.sessionKey = 'nebula-debug-toggle-session';
        this.domObserver = null;
        this.stylesInjected = false;
        this.toggleEl = null;
        this.panelEl = null;
        this.init();
    }

    init() {
        this.injectStyles();
        this.createDOM();
        this.setupSecretUnlock();
        this.restoreToggleState();
        this.guardToggle();
        window.addEventListener('pageshow', () => this.restoreToggleState());
    }

    injectStyles() {
        if(this.stylesInjected) return;
        const style = document.createElement('style');
        style.innerHTML = `
            #debugToggle {
                position: fixed; bottom: 12px; right: 12px;
                background: linear-gradient(135deg, #ff0055, #ff6f00);
                color: white; border: none;
                width: 36px; height: 36px; border-radius: 50%;
                font-weight: bold; cursor: pointer; z-index: 10000;
                box-shadow: 0 0 14px rgba(255, 0, 85, 0.7);
                transition: transform 0.2s, box-shadow 0.2s, opacity 0.2s;
                opacity: 0;
                pointer-events: none;
            }
            #debugToggle.debug-revealed {
                animation: pulse 1s infinite alternate;
            }
            #debugToggle.visible {
                opacity: 1;
                pointer-events: all;
            }
            #debugToggle:hover { transform: translateY(-2px) scale(1.05); box-shadow: 0 0 16px rgba(255, 111, 0, 0.9); }
            @keyframes pulse { from { box-shadow: 0 0 14px rgba(255,0,85,0.6); } to { box-shadow: 0 0 24px rgba(255,111,0,0.9); } }
            #debugPanel {
                position: fixed; bottom: 50px; right: 10px;
                width: 320px; background: rgba(8, 10, 22, 0.97);
                border: 1px solid rgba(255, 0, 85, 0.4); border-radius: 12px;
                padding: 14px; z-index: 10000;
                display: flex; flex-direction: column; gap: 10px;
                box-shadow: 0 0 20px rgba(0,0,0,0.8);
                font-family: 'Space Mono', monospace;
            }
            .debug-btn {
                background: rgba(255, 255, 255, 0.06);
                border: 1px solid rgba(255, 255, 255, 0.12); color: #eee;
                padding: 9px 10px; cursor: pointer; font-size: 0.82rem;
                text-align: left; transition: 0.2s;
                border-radius: 6px;
                width: 100%;
                display: flex;
                align-items: center;
                gap: 8px;
                line-height: 1.2;
            }
            .debug-btn:hover { background: linear-gradient(135deg, #ff0055, #ff7b00); color: #fff; border-color: #ff4d4d; box-shadow: 0 0 10px rgba(255,75,75,0.3); }
            .debug-section { font-size: 0.7rem; color: #aaa; margin-top: 5px; border-bottom: 1px solid #333; letter-spacing: 1px; }
            .debug-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
            .debug-group { background: rgba(255,255,255,0.02); border: 1px solid rgba(255,255,255,0.05); border-radius: 8px; padding: 8px; display: flex; flex-direction: column; gap: 6px; }
            .debug-header { display: flex; justify-content: space-between; align-items: center; gap: 6px; }
            .debug-actions { display:flex; gap:8px; align-items:center; }
            .debug-icon-btn {
                width: 34px; height: 34px;
                border-radius: 10px;
                border: 1px solid rgba(255,255,255,0.08);
                background: rgba(255,255,255,0.06);
                color: #eee;
                cursor: pointer;
                display: inline-flex;
                align-items: center;
                justify-content: center;
                transition: 0.2s;
                box-shadow: 0 0 8px rgba(0,0,0,0.4);
            }
            .debug-icon-btn:hover { background: linear-gradient(135deg, #ff5da2, #ff7b00); color:#fff; border-color: rgba(255,93,162,0.6); }
            .debug-icon-btn.danger {
                background: linear-gradient(135deg, #ff0055, #ff4d4d);
                border-color: rgba(255,0,85,0.4);
                color: #fff;
            }
            .debug-icon-btn.danger:hover { box-shadow: 0 0 12px rgba(255,0,85,0.6); transform: translateY(-1px); }
            .debug-title { color:#ff5da2; font-weight:bold; letter-spacing: 2px; }
            .debug-sub { color:#8aa; font-size:0.7rem; text-transform: uppercase; }
            .debug-stats { display:grid; grid-template-columns: repeat(2, minmax(0,1fr)); gap:6px; margin-top:6px; }
            .debug-stat { background: rgba(255,255,255,0.03); padding:6px; border-radius:6px; font-size:0.75rem; color:#cfe; border:1px solid rgba(255,255,255,0.04); }
            .debug-stat span { display:block; font-size:0.65rem; color:#8aa; }
            .hidden { display: none !important; }
        `;
        document.head.appendChild(style);
        this.stylesInjected = true;
    }

    createDOM() {
        if(!this.toggleEl) {
            this.toggleEl = document.createElement('button');
            this.toggleEl.id = 'debugToggle';
            this.toggleEl.innerText = 'D';
            this.toggleEl.onclick = () => this.toggleMenu();
        }
        if(!document.body.contains(this.toggleEl)) {
            document.body.appendChild(this.toggleEl);
        }

        if(!this.panelEl) {
            this.panelEl = document.createElement('div');
            this.panelEl.id = 'debugPanel';
            this.panelEl.className = 'hidden';

            this.panelEl.innerHTML = `
                <div class="debug-header">
                    <div>
                        <div class="debug-title">NEBULA DEBUG</div>
                        <div class="debug-sub">быстрые вмешательства</div>
                    </div>
                    <div class="debug-actions">
                        <button class="debug-icon-btn" title="Обновить" onclick="dbg.refreshStats()">⟳</button>
                        <button class="debug-icon-btn danger" title="Скрыть меню" onclick="dbg.hideToggle()">✕</button>
                    </div>
                </div>

                <div class="debug-stats" id="debugStats">
                    <div class="debug-stat"><span>Энергия</span><strong id="dbgEnergy">0</strong></div>
                    <div class="debug-stat"><span>Пыль</span><strong id="dbgDust">0</strong></div>
                    <div class="debug-stat"><span>Общая энергия</span><strong id="dbgTotal">0</strong></div>
                    <div class="debug-stat"><span>Текущая система</span><strong id="dbgSystem">?</strong></div>
                </div>

                <div class="debug-grid">
                    <div class="debug-group">
                        <div class="debug-section">РЕСУРСЫ</div>
                        <button class="debug-btn" onclick="dbg.addEnergy()">+ 1 Qi Энергии</button>
                        <button class="debug-btn" onclick="dbg.addDust()">+ 1000 Пыли</button>
                        <button class="debug-btn" onclick="dbg.skipTime(30)">⏩ +30 мин. симуляции</button>
                    </div>

                    <div class="debug-group">
                        <div class="debug-section">СОБЫТИЯ</div>
                        <button class="debug-btn" onclick="dbg.spawnMeteor()">☄️ Призвать Метеорит</button>
                        <button class="debug-btn" onclick="dbg.simulateArtifactDrop()">☄️★ Комета с Артефактом</button>
                        <button class="debug-btn" onclick="dbg.triggerShockwave()">💥 Ударная волна</button>
                        <button class="debug-btn" onclick="dbg.showProtoCrit()">Крит Прото-Звезды</button>
                        <button class="debug-btn" onclick="dbg.toggleProtoSatelliteModel(this)">Спутники: зонд</button>
                    </div>

                    <div class="debug-group">
                        <div class="debug-section">ПРОГРЕСС</div>
                        <button class="debug-btn" onclick="dbg.unlockMap()">🗺️ Открыть Карту</button>
                        <button class="debug-btn" onclick="dbg.unlockAll()">🔓 Открыть Всё</button>
                        <button class="debug-btn" onclick="dbg.completeResearch()">📑 Завершить Исследования</button>
                    </div>

                    <div class="debug-group">
                        <div class="debug-section">СПОСОБНОСТИ</div>
                        <button class="debug-btn" onclick="dbg.unlockModules()">⚙️ Открыть Модули</button>
                        <button class="debug-btn" onclick="dbg.resetCooldowns()">♻️ Сброс КД модулей</button>
                        <button class="debug-btn" onclick="dbg.grantArtifacts()">🔮 Выдать Артефакты</button>
                    </div>
                </div>
            `;
        }
        if(!document.body.contains(this.panelEl)) {
            document.body.appendChild(this.panelEl);
        }
    }

    toggleMenu() {
        const p = document.getElementById('debugPanel');
        if (p.classList.contains('hidden')) {
            p.classList.remove('hidden');
            this.refreshStats();
            this.persistVisibility(true);
        } else {
            p.classList.add('hidden');
        }
    }

    setupSecretUnlock() {
        const title = document.getElementById('gameTitle');
        const dust = document.querySelector('.dust-badge');
        const toggle = document.getElementById('debugToggle');
        if(!title || !dust || !toggle) return;

        const pushStep = (step) => {
            this.secretBuffer.push(step);
            if(this.secretBuffer.length > 5) this.secretBuffer.shift();
            clearTimeout(this.secretTimer);
            this.secretTimer = setTimeout(() => this.secretBuffer = [], 4000);

            const pattern = ['title','title','title','dust','key'];
            if(this.secretBuffer.length >= pattern.length) {
                const slice = this.secretBuffer.slice(-pattern.length);
                const ok = pattern.every((p, i) => p === slice[i]);
                if(ok) this.revealToggle();
            }
        };

        title.addEventListener('click', () => pushStep('title'));
        dust.addEventListener('click', () => pushStep('dust'));
        window.addEventListener('keydown', (e) => {
            const key = e.key ? e.key.toLowerCase() : '';
            const isDebugKey = key === 'd' || key === 'в' || key === 'l' || key === 'д' || e.code === 'KeyD' || e.code === 'KeyL';
            if(isDebugKey) pushStep('key');
        });
    }

    revealToggle() {
        const toggle = document.getElementById('debugToggle');
        if(!toggle || toggle.classList.contains('visible')) return;
        toggle.classList.add('visible', 'debug-revealed');
        ui.showNotification('DEBUG разблокирован (3x NEBULA → Пыль → D)', '#ff5da2');
        setTimeout(() => toggle.classList.remove('debug-revealed'), 3000);
        this.persistVisibility(true);
    }

    hideToggle() {
        const toggle = document.getElementById('debugToggle');
        const panel = document.getElementById('debugPanel');
        if(panel && !panel.classList.contains('hidden')) panel.classList.add('hidden');
        if(toggle) toggle.classList.remove('visible', 'debug-revealed');
        this.persistVisibility(false);
    }

    restoreToggleState() {
        const toggle = document.getElementById('debugToggle');
        if(!toggle) return;
        const saved = this.getSavedVisibility();
        toggle.classList.toggle('visible', saved);
    }

    guardToggle() {
        if(this.domObserver) this.domObserver.disconnect();
        this.domObserver = new MutationObserver(() => {
            if(!document.getElementById('debugToggle') || !document.getElementById('debugPanel')) {
                this.createDOM();
                this.restoreToggleState();
            }
        });
        this.domObserver.observe(document.body, { childList: true });
    }

    persistVisibility(state) {
        const val = state ? '1' : '0';
        localStorage.setItem(this.storageKey, val);
        sessionStorage.setItem(this.sessionKey, val);
    }

    getSavedVisibility() {
        const sessionVal = sessionStorage.getItem(this.sessionKey);
        const stored = sessionVal !== null ? sessionVal : localStorage.getItem(this.storageKey);
        return stored === '1';
    }

    refreshStats() {
        const energyEl = document.getElementById('dbgEnergy');
        const dustEl = document.getElementById('dbgDust');
        const totalEl = document.getElementById('dbgTotal');
        const sysEl = document.getElementById('dbgSystem');

        if(energyEl) energyEl.textContent = format(game.state.energy, true);
        if(dustEl) dustEl.textContent = format(game.state.dust, true);
        if(totalEl) totalEl.textContent = format(game.state.totalEnergy, true);
        if(sysEl) {
            const sys = CONFIG.systems[game.state.currentSystem];
            sysEl.textContent = sys ? sys.name : '—';
        }
    }

    // --- ФУНКЦИИ ---

    addEnergy() {
        // Добавляем 1 Quintillion (Qi)
        game.addEnergy(1e18);
        ui.showNotification("DEBUG: Energy Added", "#00ff00");
    }

    addDust() {
        game.state.dust += 1000;
        game.recalc();
        ui.updateSlow();
        ui.showNotification("DEBUG: Dust Added", "#bd00ff");
    }

    spawnMeteor() {
        // Принудительно вызываем визуальный эффект аномалии
        ui.spawnAnomaly();
        ui.showNotification("DEBUG: Comet Spawned", "#ffae00");
    }

    triggerShockwave() {
        ui.triggerShockwave();
    }

    /**
     * Показывает критическую вспышку Прото-Звезды для проверки графики.
     * @returns {void}
     */
    showProtoCrit() {
        if (!ui.triggerProtoStarPulse(true)) ui.showNotification('Критическая вспышка доступна у Прото-Звезды.');
    }

    /**
     * Переключает внешний вид построенных спутников Прото-Звезды.
     * @param {HTMLButtonElement} button Кнопка выбора модели.
     * @returns {void}
     */
    toggleProtoSatelliteModel(button) {
        const orbit = ui.protoSatelliteOrbit;
        const model = orbit.model === 'probe' ? 'module' : 'probe';
        orbit.setModel(model);
        button.textContent = model === 'module' ? 'Спутники: модуль' : 'Спутники: зонд';
    }

    skipTime(minutes = 30) {
        const gain = game.prod * 60 * minutes;
        game.addEnergy(gain);
        ui.showNotification(`DEBUG: +${format(gain)} энергии за ${minutes} мин`, '#00ffc6');
        this.refreshStats();
    }

    simulateArtifactDrop() {
        // 1. Проверяем, есть ли артефакт для текущей системы
        const sysId = game.state.currentSystem;
        const art = CONFIG.artifacts.find(a => a.systemId === sysId);

        if (!art) {
            ui.showNotification("DEBUG: В этой системе нет артефактов", "#ff0055");
            return;
        }
        if (game.state.artifacts.includes(art.id)) {
            ui.showNotification("DEBUG: Артефакт этой системы уже найден", "#aaa");
            return;
        }

        // 2. Спавним комету визуально
        ui.spawnAnomaly();
        
        // 3. ХАК: Временно подкручиваем рандом, чтобы при клике точно выпало
        // Мы перехватываем Math.random ровно на 5 секунд
        const originalRandom = Math.random;
        Math.random = function() {
            // Возвращаем 0.1, чтобы условие (x < 0.20) всегда было true
            return 0.1; 
        };

        ui.showNotification("DEBUG: ЛОВИ КОМЕТУ! (Шанс 100%)", "#00ff9d");

        // Возвращаем рандом в норму через 5 секунд (комета летит 6 сек, надо успеть)
        setTimeout(() => {
            Math.random = originalRandom;
        }, 5000);
    }

    unlockMap() {
        if(!game.state.upgrades.includes('sys_exp')) {
            game.state.upgrades.push('sys_exp');
            game.state.energy += 1000000; // Чтобы хватило "якобы" купить
            ui.renderUpgrades();
            ui.renderMap();
            ui.showNotification("DEBUG: Map Unlocked");
        }
    }

    unlockAll() {
        // Unlock Systems
        CONFIG.systems.forEach(s => {
            if(!game.state.unlockedSystems.includes(s.id)) game.state.unlockedSystems.push(s.id);
        });
        
        // Give tons of resources
        game.state.energy = 1e30;
        game.state.dust = 10000;
        
        // Unlock Modules
        CONFIG.modules.forEach(m => {
            game.state.modules[m.id] = { unlocked: true, cd: 0 };
        });
        
        game.recalc();
        ui.renderShop();
        ui.renderMap();
        ui.renderModules();
        ui.showNotification("DEBUG: GOD MODE ACTIVATED");
    }

    completeResearch() {
        let added = 0;
        CONFIG.research.forEach(r => {
            if (game.completeResearch(r.id)) added++;
        });
        if(added > 0) {
            game.recalc();
            ui.updateResearch();
        }
        ui.showNotification(`DEBUG: Исследования завершены (+${added})`, added > 0 ? '#00ff9d' : '#aaa');
    }

    unlockModules() {
        CONFIG.modules.forEach(m => {
            game.state.modules[m.id] = { unlocked: true, cd: 0 };
        });
        ui.renderModules();
        ui.showNotification('DEBUG: Все модули открыты', '#00c2ff');
    }

    resetCooldowns() {
        Object.keys(game.state.modules).forEach(id => {
            game.state.modules[id].cd = 0;
        });
        game.state.activeModules = {};
        ui.renderModules();
        ui.showNotification('DEBUG: Кулдауны сброшены', '#ffb100');
    }

    grantArtifacts() {
        let granted = 0;
        CONFIG.artifacts.forEach(a => {
            if(!game.state.artifacts.includes(a.id)) {
                game.state.artifacts.push(a.id);
                granted++;
            }
        });
        if(granted > 0) {
            game.recalc();
            ui.renderMap();
        }
        ui.showNotification(`DEBUG: Выдано артефактов: ${granted}`, granted ? '#bd00ff' : '#aaa');
    }
}

// Инициализация после загрузки окна
const dbg = new DebugSystem();

/* --- END OF FILE debug.js --- */
