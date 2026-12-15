/**
 * Возвращает одинаковые исходные данные для примеров древа и журнала.
 * @param {string} stage Этап раскрытия исследования в примере.
 * @returns {object} Условный прогресс отдельного примера.
 */
function createResearchDemoState(stage) {
    const collapsed = stage === 'collapsed';
    const revealed = stage === 'revealed';
    const systemsData = Object.fromEntries(CONFIG.systems.map(system => [system.id, {
        buildings: Object.fromEntries(system.buildings.map(item => [item.id, 0]))
    }]));
    Object.assign(systemsData[0].buildings, collapsed ? { s0_b1: 1 }
        : { s0_b1: 6, s0_b2: 6, s0_b3: 6, s0_b4: 1 });
    return {
        currentSystem: 0,
        unlockedSystems: [0],
        totalEnergy: collapsed ? 0 : CONFIG.collapseEnergyBase,
        collapses: collapsed ? 1 : 0,
        resonanceUses: collapsed ? 0 : 2,
        achievements: collapsed ? [] : revealed ? ['r1', CONFIG.protoResonance.researchId] : ['r1'],
        discoveredResearch: collapsed ? [CONFIG.protoFlowSync.id] : [],
        systemsData
    };
}

/**
 * Забирает награду в примере без игрового сохранения.
 * @param {object} state Состояние примера.
 * @param {string} id Идентификатор исследования.
 * @returns {boolean} Изменилась ли карта примера.
 */
function claimResearchDemoReward(state, id) {
    const item = CONFIG.research.find(research => research.id === id);
    return Boolean(item && isResearchRewardReady(item, state) && recordCompletedResearch(state, id));
}

(() => {
    /**
     * Объясняет изменения и открывает полноэкранный учебный пример древа.
     * @param {HTMLElement} root Панель карточки версии.
     * @returns {function(): void} Закрытие примера при переключении версии.
     */
    function renderResearchUpdate(root) {
        root.innerHTML = `
            <div class="table-wrap">
                <table class="release-table">
                    <caption>Что видно в исследованиях</caption>
                    <thead><tr><th scope="col">Действие</th><th scope="col">До · Журнал</th><th scope="col">Теперь · Карта</th></tr></thead>
                    <tbody>
                        <tr><th scope="row">Найти следующий шаг</th><td>Условия перечислены в карточках.</td><td>Стрелка показывает, какое исследование нужно изучить первым.</td></tr>
                        <tr><th scope="row">Получить награду</th><td>Исследование завершается автоматически.</td><td>Значок показывает число готовых наград. Нажатие на светящийся узел сразу выдаёт награду и раскрывает продолжение ветки.</td></tr>
                        <tr><th scope="row">Начать новый забег</th><td>В окне коллапса указаны общие правила сброса.</td><td>Карта помнит обнаруженные узлы. Исследования на забег снова требуют выполнения своих условий.</td></tr>
                        <tr><th scope="row">Следить за целью</th><td>Прогресс видно в открытом журнале.</td><td>Отмеченная цель и её прогресс видны рядом с кнопкой «Исследования».</td></tr>
                    </tbody>
                </table>
            </div>
            <div class="demo-actions"><button type="button" class="primary" data-open-tree>Открыть карту</button></div>
            <dialog class="release-research-dialog" aria-labelledby="releaseResearchTitle">
                <div class="release-research-header">
                    <h3 id="releaseResearchTitle">Древо исследований</h3>
                    <div class="release-research-states" role="group" aria-label="Состояние примера">
                        <button type="button" data-research-example="initial" aria-pressed="true">Награда готова</button>
                        <button type="button" data-research-example="revealed" aria-pressed="false">Узел раскрыт</button>
                        <button type="button" data-research-example="collapsed" aria-pressed="false">После коллапса</button>
                    </div>
                    <form method="dialog"><button type="submit" aria-label="Закрыть карту">Закрыть</button></form>
                </div>
                <div id="releaseResearchTree" class="research-workbench"></div>
            </dialog>`;
        const dialog = root.querySelector('dialog');
        const buttons = [...root.querySelectorAll('[data-research-example]')];
        const chart = root.querySelector('#releaseResearchTree');
        const demo = viewerState.researchDemo ??= {};
        let tree;
        let state;

        /**
         * Отмечает выбранный пример в панели карты.
         * @param {HTMLElement} button Кнопка выбранного состояния.
         * @returns {void}
         */
        function selectExample(button) {
            demo.stage = button.dataset.researchExample;
            buttons.forEach(control => control.setAttribute('aria-pressed', String(control === button)));
        }

        /**
         * Загружает выбранный пример и открывает его основной узел.
         * @param {HTMLElement} button Кнопка выбранного состояния.
         * @returns {void}
         */
        function showState(button) {
            selectExample(button);
            demo.claimed = [];
            state = createResearchDemoState(demo.stage);
            tree.update(state, CONFIG.protoResonance.baseMs);
            tree.select(demo.stage === 'initial' ? CONFIG.protoResonance.researchId : CONFIG.protoFlowSync.id);
            saveViewerState();
        }

        /**
         * Открывает карту и восстанавливает состояние примера.
         * @returns {void}
         */
        function openDemo() {
            dialog.showModal();
            demo.open = true;
            if (!tree) {
                const button = buttons.find(item => item.dataset.researchExample === demo.stage) ?? buttons[0];
                selectExample(button);
                state = createResearchDemoState(demo.stage);
                for (const id of demo.claimed ?? []) claimResearchDemoReward(state, id);
                tree = new ResearchTree(chart, demo.view, view => {
                    demo.view = view;
                    saveViewerState();
                }, id => {
                    if (!claimResearchDemoReward(state, id)) return false;
                    (demo.claimed ??= []).push(id);
                    if (id === CONFIG.protoResonance.researchId) selectExample(buttons[1]);
                    tree.update(state, CONFIG.protoResonance.baseMs);
                    saveViewerState();
                    return true;
                });
                tree.update(state, CONFIG.protoResonance.baseMs);
                if (!demo.view?.selected) tree.select(demo.stage === 'initial' ? CONFIG.protoResonance.researchId : CONFIG.protoFlowSync.id);
            }
            tree.restorePosition();
            tree.setVisible(true);
            saveViewerState();
        }

        /**
         * Запоминает закрытие карты и останавливает её анимацию.
         * @returns {void}
         */
        function closeDemo() {
            if (dialog.open) return;
            demo.open = false;
            tree?.setVisible(false);
            saveViewerState();
        }

        root.querySelector('[data-open-tree]').addEventListener('click', openDemo);
        dialog.addEventListener('close', closeDemo);
        buttons.forEach(button => button.addEventListener('click', () => showState(button)));
        if (demo.open) openDemo();
        return () => {
            dialog.removeEventListener('close', closeDemo);
            if (dialog.open) dialog.close();
            demo.open = false;
            tree?.destroy();
        };
    }

    window.nebulaDemoReleases ??= [];
    window.nebulaDemoReleases.push({
        version: '1.0.5',
        title: 'Версия 1.0.5',
        summary: 'Исследования всех систем теперь собраны на одной полноэкранной карте. На ней видно, что можно открыть дальше и какие эффекты переживут коллапс.',
        cards: [
            {
                title: 'Древо исследований',
                description: 'Ромб обозначает бонус для всех систем, круг — для одной. При изучении узел зажигается и получает оправу. У постоянных исследований она золотая, у исследований на забег — серебряная. Узел с готовой наградой пульсирует. При раскрытии ветки блик ведёт к новому узлу среди растущих облаков. После коллапса открытые узлы остаются видимыми, а исследования на забег снова требуют выполнения условий.',
                render: renderResearchUpdate
            }
        ],
        notes: [
            'Из галактической карты можно сразу перейти к ветке выбранной системы.',
            'Карта в игре и в примере запоминает положение и выбранный узел. Если пример был открыт, он открывается снова после обновления страницы.'
        ]
    });
})();
