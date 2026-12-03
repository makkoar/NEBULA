(() => {
    const satellite = CONFIG.systems[0].buildings.find(building => building.id === CONFIG.starterSatelliteId);
    const supernova = CONFIG.modules.find(module => module.id === 'm_overcharge');

    /**
     * Сравнивает награды первой кометы при одинаковой добыче.
     * @param {HTMLElement} root Панель сценария витрины.
     * @returns {void}
     */
    function renderFirstComet(root) {
        root.innerHTML = `
            <div class="controls">
                <button class="primary" type="button" data-buy>Купить спутник за ${satellite.baseCost} ⚡</button>
                <button type="button" data-catch disabled>Поймать комету</button>
            </div>
            <div class="results" aria-live="polite">
                <article class="result">
                    <h4 class="result-name">В 1.0.2</h4>
                    <strong data-before>—</strong>
                    <p class="muted">Комета могла появиться ещё до первой покупки.</p>
                </article>
                <article class="result after">
                    <h4 class="result-name">В 1.0.3</h4>
                    <strong data-after>—</strong>
                    <p class="muted">Первая комета прилетает через ${CONFIG.comet.firstDelay} с после появления постройки.</p>
                </article>
            </div>`;
        const buy = root.querySelector('[data-buy]');
        const capture = root.querySelector('[data-catch]');
        const before = root.querySelector('[data-before]');
        const after = root.querySelector('[data-after]');

        buy.addEventListener('click', () => {
            buy.disabled = true;
            buy.textContent = 'Спутник на орбите';
            capture.disabled = false;
            capture.focus();
        });
        capture.addEventListener('click', () => {
            const oldReward = Math.max(satellite.baseProd * 200, 500);
            before.textContent = `+${oldReward} ⚡`;
            after.textContent = `+${getCometReward(true, satellite.baseProd, 0)} ⚡`;
            capture.textContent = 'Сравнить ещё раз';
        });
    }

    /**
     * Показывает, как меняются время усиления и время перезарядки Сверхновой.
     * @param {HTMLElement} root Панель сценария витрины.
     * @returns {void}
     */
    function renderSupernova(root) {
        root.innerHTML = `
            <div class="controls">
                <button class="primary" type="button" data-start>Включить Сверхновую</button>
                <button type="button" data-step disabled>Пропустить 5 секунд</button>
            </div>
            <div class="results" aria-live="polite">
                <article class="result">
                    <h4 class="result-name">В 1.0.2</h4>
                    <strong data-old-timer>Готова</strong>
                    <p class="muted">На карточке было видно одно число.</p>
                </article>
                <article class="result after">
                    <h4 class="result-name">В 1.0.3</h4>
                    <strong data-effect>Готова</strong>
                    <p class="muted" data-cooldown></p>
                </article>
            </div>`;
        const start = root.querySelector('[data-start]');
        const step = root.querySelector('[data-step]');
        const oldTimer = root.querySelector('[data-old-timer]');
        const effect = root.querySelector('[data-effect]');
        const cooldown = root.querySelector('[data-cooldown]');
        let elapsed = supernova.cd;

        /**
         * Обновляет оба представления таймера.
         * @returns {void}
         */
        function updateTimers() {
            const activeLeft = Math.max(0, supernova.duration - elapsed);
            const cooldownLeft = supernova.cd - elapsed;
            oldTimer.textContent = cooldownLeft ? `${cooldownLeft} с` : 'Готова';
            effect.textContent = 'Готова';
            if (activeLeft) effect.textContent = `Действует ${activeLeft} с`;
            else if (cooldownLeft) effect.textContent = 'Усиление закончилось';
            cooldown.textContent = cooldownLeft ? `Перезарядка ${cooldownLeft} с` : 'Можно включить снова.';
            step.disabled = cooldownLeft === 0;
        }

        start.addEventListener('click', () => {
            elapsed = 0;
            start.textContent = 'Начать сравнение заново';
            updateTimers();
        });
        step.addEventListener('click', () => {
            elapsed = Math.min(supernova.cd, elapsed + 5);
            updateTimers();
        });
    }

    window.nebulaDemoReleases ??= [];
    window.nebulaDemoReleases.push({
        version: '1.0.3',
        title: 'Версия 1.0.3',
        summary: 'На старте комета прилетает после постройки. У Сверхновой видно, сколько действует усиление и когда его снова можно включить.',
        scenarios: [
            {
                title: 'Первая комета',
                description: 'Купите спутник и сравните награду за первую поимку. Повторите сравнение, чтобы увидеть разброс.',
                render: renderFirstComet
            },
            {
                title: 'Сверхновая',
                description: 'Включите протокол и пропустите несколько секунд, чтобы увидеть, как заканчивается усиление.',
                render: renderSupernova
            }
        ],
        notes: [
            'Первая комета даёт от 40 до 50 энергии. Награда обычной кометы может быть на 10% больше или меньше базовой.',
            'После обновления страницы ожидание следующей кометы продолжается с сохранённого времени.',
            'До покупки Сверхновой на карточке видно, сколько энергии осталось накопить. Протоколы и кометы можно активировать с клавиатуры.'
        ]
    });
})();
