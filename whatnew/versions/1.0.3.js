(() => {
    /** Длительность усиления и перезарядки Сверхновой в 1.0.3. */
    const supernova = { duration: 15, cooldown: 60, cost: 5000 };

    /**
     * Сравнивает стартовую комету в выпусках 1.0.2 и 1.0.3.
     * @param {HTMLElement} root Панель сравнения.
     * @returns {void}
     */
    function renderFirstComet(root) {
        root.innerHTML = `
            <div class="table-wrap">
                <table class="release-table">
                    <caption>Первая комета в новом забеге</caption>
                    <thead><tr><th scope="col">Что сравниваем</th><th scope="col">1.0.2</th><th scope="col">1.0.3</th></tr></thead>
                    <tbody>
                        <tr><th scope="row">Появление</th><td>Могла прилететь до первой покупки</td><td>Через 8 с после первой постройки</td></tr>
                        <tr><th scope="row">Награда с одним спутником в начале забега</th><td>500 ⚡</td><td>40–50 ⚡</td></tr>
                    </tbody>
                </table>
            </div>
            <p class="table-context muted">Следующие кометы прилетают через 60–180 с. Их награда может быть на 10% больше или меньше базовой.</p>`;
    }

    /**
     * Сравнивает показ двух таймеров Сверхновой после активации.
     * @param {HTMLElement} root Панель сравнения.
     * @returns {void}
     */
    function renderSupernova(root) {
        const { duration, cooldown, cost } = supernova;
        root.innerHTML = `
            <div class="controls">
                <label for="supernovaElapsed">Время после запуска</label>
                <input id="supernovaElapsed" type="range" min="0" max="${cooldown}" value="5">
                <output for="supernovaElapsed"></output>
            </div>
            <div class="results">
                <article class="result">
                    <h4 class="result-name">В 1.0.2</h4>
                    <strong data-old-countdown></strong>
                    <p class="muted">На карточке была видна только перезарядка.</p>
                </article>
                <article class="result after">
                    <h4 class="result-name">В 1.0.3</h4>
                    <dl class="archive-timers">
                        <dt>Усиление</dt><dd data-active></dd>
                        <dt>Перезарядка</dt><dd data-cooldown></dd>
                    </dl>
                </article>
            </div>
            <p class="table-context muted">До покупки протокола карточка показывает, сколько осталось накопить до ${cost.toLocaleString('ru-RU')} ⚡.</p>`;
        const elapsed = root.querySelector('#supernovaElapsed');
        const time = root.querySelector('output');
        const old = root.querySelector('[data-old-countdown]');
        const active = root.querySelector('[data-active]');
        const recharge = root.querySelector('[data-cooldown]');

        /**
         * Обновляет время усиления и обратный отсчёт перезарядки.
         * @returns {void}
         */
        function updateTimers() {
            const seconds = Number(elapsed.value);
            const activeLeft = Math.max(0, duration - seconds);
            const cooldownLeft = cooldown - seconds;
            time.textContent = `${seconds} с`;
            elapsed.setAttribute('aria-valuetext', `${seconds} с после запуска`);
            old.textContent = cooldownLeft ? `${cooldownLeft} с` : 'Готова';
            active.textContent = activeLeft ? `×5 ещё ${activeLeft} с` : 'Закончилось';
            recharge.textContent = cooldownLeft ? `${cooldownLeft} с` : 'Можно включить снова';
        }

        elapsed.addEventListener('input', updateTimers);
        updateTimers();
    }

    window.nebulaDemoReleases ??= [];
    window.nebulaDemoReleases.push({
        version: '1.0.3',
        title: 'Версия 1.0.3',
        summary: 'Первая комета прилетает после постройки, а Сверхновая отдельно показывает время усиления и перезарядку.',
        cards: [
            {
                title: 'Первая комета',
                description: 'На старте комета помогает накопить на следующую постройку после первого спутника.',
                render: renderFirstComet
            },
            {
                title: 'Таймеры Сверхновой',
                description: 'Видно, сколько ещё действует усиление и когда протокол можно включить снова.',
                render: renderSupernova
            }
        ],
        notes: [
            'После обновления страницы ожидание следующей кометы продолжается с сохранённого времени.',
            'Протоколы и кометы можно активировать с клавиатуры.'
        ]
    });
})();
