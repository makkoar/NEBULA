class DebugSystem {
    constructor() {
        this.active = false;
        this.init();
    }

    init() {
        // Создаем стили для дебаг меню
        const style = document.createElement('style');
        style.innerHTML = `
            #debugToggle {
                position: fixed; bottom: 10px; right: 10px;
                background: #ff0055; color: white; border: none;
                width: 30px; height: 30px; border-radius: 50%;
                font-weight: bold; cursor: pointer; z-index: 10000;
                box-shadow: 0 0 10px #ff0055;
            }
            #debugPanel {
                position: fixed; bottom: 50px; right: 10px;
                width: 250px; background: rgba(10, 10, 20, 0.95);
                border: 1px solid #ff0055; border-radius: 8px;
                padding: 10px; z-index: 10000;
                display: flex; flex-direction: column; gap: 8px;
                box-shadow: 0 0 20px rgba(0,0,0,0.8);
                font-family: 'Space Mono', monospace;
            }
            .debug-btn {
                background: rgba(255, 255, 255, 0.1);
                border: 1px solid #444; color: #eee;
                padding: 5px; cursor: pointer; font-size: 0.8rem;
                text-align: left; transition: 0.2s;
            }
            .debug-btn:hover { background: #ff0055; color: #fff; border-color: #ff0055; }
            .debug-section { font-size: 0.7rem; color: #aaa; margin-top: 5px; border-bottom: 1px solid #333; }
            .hidden { display: none !important; }
        `;
        document.head.appendChild(style);

        // Создаем кнопку и панель
        this.createDOM();
    }

    createDOM() {
        // Кнопка переключения
        const toggle = document.createElement('button');
        toggle.id = 'debugToggle';
        toggle.innerText = 'D';
        toggle.onclick = () => this.toggleMenu();
        document.body.appendChild(toggle);

        // Панель
        const panel = document.createElement('div');
        panel.id = 'debugPanel';
        panel.className = 'hidden';
        
        panel.innerHTML = `
            <div style="color:#ff0055; font-weight:bold; text-align:center; margin-bottom:5px;">DEBUG CONSOLE</div>
            
            <div class="debug-section">РЕСУРСЫ</div>
            <button class="debug-btn" onclick="dbg.addEnergy()">+ 1 Qi Энергии</button>
            <button class="debug-btn" onclick="dbg.addDust()">+ 1000 Пыли</button>

            <div class="debug-section">ВИЗУАЛ / СОБЫТИЯ</div>
            <button class="debug-btn" onclick="dbg.spawnMeteor()">☄️ Призвать Метеорит</button>
            <button class="debug-btn" onclick="dbg.simulateArtifactDrop()">☄️★ Призвать комету с Артефактом</button>
            <button class="debug-btn" onclick="dbg.triggerShockwave()">💥 Ударная волна</button>
            
            <div class="debug-section">ПРОГРЕСС</div>
            <button class="debug-btn" onclick="dbg.unlockMap()">🗺️ Открыть Карту</button>
            <button class="debug-btn" onclick="dbg.unlockAll()">🔓 Открыть Всё</button>
            <button class="debug-btn" onclick="game.hardReset()" style="border-color:red; color:red;">☠️ HARD RESET</button>
        `;
        document.body.appendChild(panel);
    }

    toggleMenu() {
        const p = document.getElementById('debugPanel');
        if (p.classList.contains('hidden')) {
            p.classList.remove('hidden');
        } else {
            p.classList.add('hidden');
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
}

// Инициализация после загрузки окна
const dbg = new DebugSystem();

/* --- END OF FILE debug.js --- */