/* --- START OF FILE config.js --- */

function format(n, fixed = false) {
    if(n < 1000) return fixed ? n.toFixed(2) : parseFloat(n.toFixed(2)).toString();
    const s = ["", "k", "M", "B", "T", "Qa", "Qi", "Sx", "Sp", "Oc", "No", "Dc"];
    const i = Math.floor(Math.log10(n) / 3);
    if(i >= s.length) return n.toExponential(2); 
    let val = n / Math.pow(1000, i);
    return (fixed ? val.toFixed(2) : parseFloat(val.toFixed(2))) + s[i];
}

/**
 * Возвращает систему, в которой действует исследование.
 * @param {object} research Описание исследования.
 * @returns {?number} Идентификатор системы или null для общего эффекта.
 */
function getResearchScope(research) {
    return research.scopeSystem ?? research.system ?? null;
}

/**
 * Определяет, какие узлы уже открылись на карте исследований.
 * @param {object} state Состояние забега и история сделанных открытий.
 * @returns {Set<string>} Идентификаторы видимых исследований.
 */
function getVisibleResearchIds(state) {
    const discovered = new Set(state.discoveredResearch ?? []);
    const completed = new Set(state.achievements);
    const systems = new Set(state.unlockedSystems);
    for (const item of CONFIG.research) {
        const scope = getResearchScope(item);
        const prerequisite = item.req.research;
        if (completed.has(item.id) || ((scope === null || systems.has(scope))
            && (!prerequisite || completed.has(prerequisite)))) {
            discovered.add(item.id);
        }
    }
    return discovered;
}

/**
 * Перечисляет условия исследования с текущими значениями.
 * @param {object} research Описание исследования.
 * @param {object} state Состояние забега.
 * @returns {object[]} Условия и их прогресс.
 */
function getResearchRequirements(research, state) {
    const { energy, resonances, collapses, research: prerequisite, buildings = [] } = research.req;
    const conditions = [];
    if (prerequisite) {
        const name = CONFIG.research.find(item => item.id === prerequisite).name;
        conditions.push({ label: `Изучить «${name}»`, value: Number(state.achievements.includes(prerequisite)), max: 1, prerequisite });
    }
    if (energy) conditions.push({ label: 'Добыто энергии', value: Math.floor(state.totalEnergy), max: energy });
    if (collapses) conditions.push({ label: 'Коллапсы', value: state.collapses, max: collapses });
    for (const { system, id, count } of buildings) {
        const name = CONFIG.systems[system].buildings.find(item => item.id === id).name;
        conditions.push({ label: name, value: state.systemsData[system].buildings[id], max: count });
    }
    if (resonances) conditions.push({ label: 'Криты по Прото-Звезде', value: state.resonanceUses, max: resonances });
    return conditions.map(condition => ({ ...condition, value: Math.min(condition.max, condition.value) }));
}

/**
 * Проверяет, получена ли возможность забрать награду исследования.
 * @param {object} research Описание исследования.
 * @param {object} state Состояние забега.
 * @param {object[]} [conditions] Уже рассчитанные условия исследования.
 * @returns {boolean} Можно ли получить награду.
 */
function isResearchRewardReady(research, state, conditions) {
    const scope = getResearchScope(research);
    return !state.achievements.includes(research.id) && (scope === null || state.unlockedSystems.includes(scope))
        && (conditions ?? getResearchRequirements(research, state)).every(condition => condition.value >= condition.max);
}

/**
 * Применяет подтверждённое завершение исследования и раскрывает следующие узлы.
 * @param {object} state Состояние забега.
 * @param {string} id Идентификатор исследования.
 * @returns {boolean} Изменилось ли состояние исследования.
 */
function recordCompletedResearch(state, id) {
    if (state.achievements.includes(id)) return false;
    state.achievements.push(id);
    state.discoveredResearch = [...getVisibleResearchIds(state)];
    return true;
}

/**
 * Возвращает цену следующей постройки этого типа.
 * @param {object} building Описание постройки.
 * @param {number} count Количество построек этого типа.
 * @returns {number} Цена в единицах энергии.
 */
function getBuildingPrice(building, count) {
    return Math.floor(building.baseCost * Math.pow(1.15, count));
}

/** Параметры исследования резонанса Прото-Звезды. */
const PROTO_RESONANCE = {
    /** Идентификатор исследования. */
    researchId: 'r_proto_resonance',
    /** Идентификатор коллектора, к которому крепится преобразователь. */
    collectorId: 's0_b2',
    /** Идентификатор преобразователя. */
    converterId: 's0_b3',
    /** Число рабочих пар для открытия исследования и базовой скорости. */
    baselinePairs: 6,
    /** Период резонанса при базовом количестве пар в миллисекундах. */
    baseMs: 30000,
    /** Нижняя граница периода резонанса в миллисекундах. */
    minMs: 10000,
    /** Базовая вероятность случайного крита по Прото-Звезде. */
    randomCritChance: .03,
    /** Прибавка к скорости за каждую рабочую пару сверх базового числа. */
    extraPairRate: .10
};

/** Параметры исследования синхронизации с резонансом. */
const PROTO_FLOW_SYNC = { id: 'r2', required: 3, durationMs: 5000, clickMultiplier: 1.5 };

/** Постоянное исследование наград за поимку комет. */
const COMET_ANALYSIS = { id: 'r3', rewardMultiplier: 1.2 };

/**
 * Рассчитывает период резонанса по количеству рабочих пар.
 * @param {number} pairs Число пар коллектора и преобразователя.
 * @returns {number} Период в миллисекундах.
 */
function getProtoResonanceDuration(pairs) {
    const config = PROTO_RESONANCE;
    const additional = Math.max(0, pairs - config.baselinePairs);
    return Math.max(config.minMs, Math.round(config.baseMs / (1 + additional * config.extraPairRate)));
}

/**
 * Рассчитывает энергетическую награду за поимку кометы.
 * @param {boolean} isFirst Первая ли это комета в забеге.
 * @param {number} production Добыча энергии в секунду, учитываемая при расчёте награды.
 * @param {number} energy Текущий запас энергии.
 * @param {object} [reward] Параметры награды обычной кометы.
 * @param {number} [roll] Случайное число от нуля включительно до единицы.
 * @returns {number} Награда в целых единицах энергии.
 */
function getCometReward(isFirst, production, energy, reward = CONFIG.comet.standardReward, roll = Math.random()) {
    const comet = CONFIG.comet;
    if (isFirst) {
        return comet.firstRewardMin + Math.floor(roll * (comet.firstRewardMax - comet.firstRewardMin + 1));
    }

    const baseReward = Math.max(production * reward.productionSeconds, energy * reward.balanceShare, reward.minimum);
    return Math.round(baseReward * (1 + (2 * roll - 1) * comet.rewardSpread));
}

const CONFIG = {
    version: '1.0.5',

    /** Идентификатор спутника, с которого начинается забег после коллапса. */
    starterSatelliteId: 's0_b1',

    /** Базовое количество выработанной энергии для расчёта пыли при коллапсе. */
    collapseEnergyBase: 1000000,

    /** Параметры исследования гарантированного крита на Прото-Звезде. */
    protoResonance: PROTO_RESONANCE,
    /** Параметры усиления ручного сбора после резонанса. */
    protoFlowSync: PROTO_FLOW_SYNC,
    /** Бонус исследования комет, сохраняемого при коллапсе. */
    cometAnalysis: COMET_ANALYSIS,

    /** Время появления комет в секундах и пределы разброса их наград. */
    comet: {
        /** Ожидание первой кометы после появления постройки. */
        firstDelay: 8,
        /** Минимальный интервал между обычными кометами. */
        intervalMin: 60,
        /** Максимальный интервал между обычными кометами. */
        intervalMax: 180,
        /** Время полёта первой кометы в секундах. */
        firstFlightSeconds: 16,
        /** Границы времени полёта обычной кометы в секундах. */
        flightSeconds: [12, 16],
        /** Вероятность редкой кометы после первой за забег. */
        rareChance: .15,
        /** Множитель энергетической награды редкой кометы. */
        rareRewardMultiplier: 1.5,
        /** Нижняя граница награды первой кометы. */
        firstRewardMin: 40,
        /** Верхняя граница награды первой кометы. */
        firstRewardMax: 50,
        /** Максимальное отклонение обычной награды от базовой. */
        rewardSpread: 0.1,
        /** Награда обычной кометы после открытия второй системы. */
        standardReward: {
            /** Число секунд добычи, учитываемое при расчёте награды. */
            productionSeconds: 200,
            /** Доля текущего запаса энергии, учитываемая при расчёте награды. */
            balanceShare: 0.15,
            /** Минимальная базовая награда в единицах энергии. */
            minimum: 500
        },
        /** Награда обычной кометы, пока открыта только Прото-Звезда. */
        earlyReward: {
            /** Число секунд добычи, учитываемое при расчёте награды. */
            productionSeconds: 45,
            /** Доля текущего запаса энергии, учитываемая при расчёте награды. */
            balanceShare: 0.10,
            /** Минимальная базовая награда в единицах энергии. */
            minimum: 250
        }
    },

    // Глобальные улучшения (действуют на всё)
    upgrades: [
        { id: 'c1', name: 'Гидравлика', cost: 500, type: 'click', multiplier: 2, desc: 'Сила клика x2', icon: '👆' },
        { id: 'c_crit', name: 'Линзы', cost: 2500, type: 'crit_chance', val: 0.1, desc: '+10% Шанс крита', icon: '🔍' },
        { id: 'all_u1', name: 'Оверклок', cost: 500000, type: 'global', multiplier: 1.2, desc: 'Глобальная добыча +20%', icon: '⚡' },
        { id: 'sys_exp', name: 'Варп-Двигатель', cost: 1000000, type: 'unlock_map', desc: 'Доступ к карте сохраняется после коллапса', icon: '🚀' }
    ],
    
    // Модули (способности)
    modules: [
        { id: 'm_overcharge', name: 'Сверхновая', cd: 60, duration: 15, unlockCost: 5000, desc: 'Производство x5 на 15 сек.' },
        { id: 'm_repair', name: 'Нано-Сбор', cd: 120, duration: 0, unlockCost: 50000, desc: 'Мгновенно: 300 сек добычи.' }, 
        { id: 'm_warp', name: 'Искажение', cd: 300, duration: 20, unlockCost: 1000000, desc: 'Ускоряет время в 10 раз.' },
        { id: 'm_stasis', name: 'Стазис', cd: 180, duration: 10, unlockCost: 5000000, desc: 'Остановка добычи. Выдача x3 накопленного в конце.' }
    ],

    // Исследования
    research: [
        { id: 'r1', name: 'Калибровка диска', req: { energy: 1000, buildings: [{ system: 0, id: PROTO_RESONANCE.collectorId, count: 1 }] }, reward: 'Настроенный коллектор повышает добычу Прото-Звезды на 10%.', mult: 1.1, system: 0 },
        {
            id: PROTO_RESONANCE.researchId,
            name: 'Резонанс диска',
            scopeSystem: 0,
            req: { buildings: [
                { system: 0, id: PROTO_RESONANCE.collectorId, count: PROTO_RESONANCE.baselinePairs },
                { system: 0, id: PROTO_RESONANCE.converterId, count: PROTO_RESONANCE.baselinePairs },
                { system: 0, id: 's0_b4', count: 1 }
            ] },
            reward: 'При полном нагреве следующий клик по Прото-Звезде становится критическим. Любой крит в этой системе охлаждает диск. Дополнительные пары коллекторов и преобразователей ускоряют нагрев.'
        },
        { id: PROTO_FLOW_SYNC.id, name: 'Синхронизация потока', scopeSystem: 0, req: { research: PROTO_RESONANCE.researchId, resonances: PROTO_FLOW_SYNC.required }, reward: 'После критического клика по Прото-Звезде следующие клики в этой системе дают на 50% больше энергии в течение 5 секунд.' },
        { id: COMET_ANALYSIS.id, name: 'Анализ комет', permanent: true, req: { collapses: 1 }, reward: `Пойманные кометы дают на ${Math.round((COMET_ANALYSIS.rewardMultiplier - 1) * 100)}% больше энергии во всех системах. Исследование сохраняется после коллапса.` }
    ],

    // Бездна
    voidUpgrades: [
        { id: 'v_start', name: 'Стартер', baseCost: 10, scale: 1.5, max: 20, desc: 'Начинайте с +5k энергии (за уровень)' },
        { id: 'v_click', name: 'Сила Бездны', baseCost: 50, scale: 2.0, max: 10, desc: '+50% к силе клика' },
        { id: 'v_passive', name: 'Резонанс', baseCost: 100, scale: 1.8, max: 50, desc: '+10% ко всей добыче пассивно' },
        { id: 'v_luck', name: 'Удача Искателя', baseCost: 2000, scale: 4.0, max: 3, desc: '+10% шанс найти Артефакт' }
    ],

    // Артефакты
    artifacts: [
        { id: 'art_prism', name: 'Солнечная Призма', systemId: 0, type: 'global', val: 1.1, desc: 'Вся добыча +10%' },
        { id: 'art_ember', name: 'Уголь Гиганта', systemId: 1, type: 'click', val: 2, desc: 'Сила клика x2' },
        { id: 'art_ice', name: 'Крио-Кристалл', systemId: 2, type: 'crit_mult', val: 1.5, desc: 'Крит. урон +50%' }
    ],

    // СИСТЕМЫ: У каждой свои постройки и улучшения
    systems: [
        { 
            id: 0, name: 'Прото-Звезда', color: '#00f3ff', eMult: 1, dMult: 1, desc: 'Стабильная система.', type: 'normal',
            buildings: [
                { id: 's0_b1', name: 'Спутник', baseCost: 15, baseProd: 1, desc: 'Простой орбитальный модуль.', color: '#00f3ff', orbitRadius: 85, orbitSpeed: 6, icon: '🛰️', shape: 'circle' },
                { id: 's0_b2', name: 'Коллектор диска', baseCost: 85, baseProd: 8, desc: 'Снимает энергию с горячего газа.', color: '#9ed9d3', installation: 'collector' },
                { id: 's0_b3', name: 'Преобразователь', baseCost: 800, baseProd: 48, desc: 'Извлекает энергию из плазмы диска. Крепится к коллектору.', color: '#efc184', installation: 'converter', mountBuildingId: 's0_b2' },
                { id: 's0_b4', name: 'Приёмники струй', baseCost: 9000, baseProd: 240, desc: 'Собирают энергию над и под диском.', color: '#b3cde0', installation: 'receiver' }
            ],
            // Визуальные улучшения для этой системы
            visuals: [
                { id: 's0_v1', name: 'Ядро', cost: 5000, mult: 1.75, target: 'visFlare', desc: 'Стабилизация ядра. Добыча в этой системе x1.75' },
                { id: 's0_v2', name: 'Пояс', cost: 50000, mult: 2.0, target: 'visRing', desc: 'Магнитный пояс. Добыча в этой системе x2' },
                { id: 's0_v3', name: 'Спутник', cost: 1000000, mult: 3.0, target: 'visBinary', desc: 'Звезда-компаньон. Добыча в этой системе x3' }
            ]
        },
        { 
            id: 1, name: 'Красный Гигант', color: '#ff4400', eMult: 3.0, dMult: 0.5, desc: 'Жаркая звезда. Энергия x3.', type: 'normal',
            buildings: [
                { id: 's1_b1', name: 'Термо-Зонд', baseCost: 500, baseProd: 5, desc: 'Устойчив к жару.', color: '#ffaa00', orbitRadius: 110, orbitSpeed: 8, icon: '🔥', shape: 'pyramid' },
                { id: 's1_b2', name: 'Теплообменник', baseCost: 2500, baseProd: 15, desc: 'Преобразует тепло.', color: '#ff4400', orbitRadius: 150, orbitSpeed: 12, icon: '♨️', shape: 'square' },
                { id: 's1_b3', name: 'Лавовый Бур', baseCost: 15000, baseProd: 60, desc: 'Добыча из мантии.', color: '#ff0000', orbitRadius: 200, orbitSpeed: 18, icon: '🌋', shape: 'circle' }
            ],
            visuals: [
                { id: 's1_v1', name: 'Вспышка', cost: 50000, mult: 1.5, target: 'visFlare', desc: 'Усиление вспышек. Система x1.5' },
                { id: 's1_v2', name: 'Корона', cost: 250000, mult: 2.0, target: 'visCorona', desc: 'Лучистая корона. Система x2' },
                { id: 's1_v3', name: 'Выброс', cost: 5000000, mult: 3.0, target: 'visEjection', desc: 'Массивный выброс массы. Система x3' }
            ]
        },
        { 
            id: 2, name: 'Белый Карлик', color: '#ffffff', eMult: 0.5, dMult: 3.0, desc: 'Плотная материя. Пыль x3.', type: 'normal',
            buildings: [
                { id: 's2_b1', name: 'Грави-Пресс', baseCost: 2000, baseProd: 10, desc: 'Использует гравитацию.', color: '#fff', orbitRadius: 80, orbitSpeed: 20, icon: '⚓', shape: 'diamond' },
                { id: 's2_b2', name: 'Кристаллизатор', baseCost: 10000, baseProd: 40, desc: 'Собирает решетку.', color: '#88ccff', orbitRadius: 110, orbitSpeed: 25, icon: '❄️', shape: 'square' }
            ],
            visuals: [
                { id: 's2_v1', name: 'Свечение', cost: 100000, mult: 2.0, target: 'visFlare', desc: 'Квантовое свечение. Система x2' },
                { id: 's2_v2', name: 'Аккреция', cost: 1000000, mult: 3.0, target: 'visRing', desc: 'Диск пыли. Система x3' },
                { id: 's2_v3', name: 'Пульсар', cost: 20000000, mult: 5.0, target: 'visBinary', desc: 'Превращение в пульсар. Система x5' }
            ]
        },
        // Для примера остальные системы используют generic-постройки, но в реальности можно заполнить и их
        { id: 3, name: 'Тройная Звезда', color: '#ffcc00', eMult: 8.0, dMult: 2.0, type: 'triple', buildings: [], visuals: [
            { id: 's3_v1', name: 'Синхронный Резонанс', cost: 1000000, mult: 2.2, target: 'visFlare', desc: 'Низкочастотное свечение выравнивает первую орбиталь. Система x2.2' },
            { id: 's3_v2', name: 'Каркас Лагранжа', cost: 5000000, mult: 3.4, target: 'visRing', desc: 'Стабилизирует точки равновесия и убирает паразитные контуры. Система x3.4' },
            { id: 's3_v3', name: 'Балет Трёх Тел', cost: 25000000, mult: 4.5, target: 'visBinary', desc: 'Точная синхронизация трёх звёзд на первой орбитали. Система x4.5' }
        ] },
        { id: 4, name: 'Токсичная Туманность', color: '#00ff00', eMult: 15.0, dMult: 0.1, type: 'normal', buildings: [], visuals: [] },
        { id: 5, name: 'Чёрная Дыра', color: '#9d00ff', eMult: 0.05, dMult: 10.0, type: 'blackhole', buildings: [], visuals: [] },
    ]
};

// Хелпер для заполнения пустых систем (чтобы игра не падала)
CONFIG.systems.forEach(sys => {
    if(sys.buildings.length === 0) {
        // Генерируем стандартные постройки
        sys.buildings = [
            { id: `s${sys.id}_gen1`, name: 'Модуль Альфа', baseCost: 1000 * (sys.id+1), baseProd: 20 * (sys.id+1), desc: 'Адаптивный модуль.', color: sys.color, orbitRadius: 90, orbitSpeed: 10, icon: '💠', shape: 'circle' },
            { id: `s${sys.id}_gen2`, name: 'Модуль Бета', baseCost: 10000 * (sys.id+1), baseProd: 100 * (sys.id+1), desc: 'Улучшенный сборщик.', color: sys.color, orbitRadius: 130, orbitSpeed: 15, icon: '🔶', shape: 'square' }
        ];
    }
    if(sys.visuals.length === 0) {
        sys.visuals = [
            { id: `s${sys.id}_v1`, name: 'Уровень 1', cost: 1000000, mult: 2, target: 'visFlare', desc: 'Базовое улучшение.' },
            { id: `s${sys.id}_v2`, name: 'Уровень 2', cost: 5000000, mult: 3, target: 'visRing', desc: 'Продвинутое улучшение.' },
            { id: `s${sys.id}_v3`, name: 'Уровень 3', cost: 25000000, mult: 4, target: 'visBinary', desc: 'Максимальное улучшение.' }
        ];
    }
});
