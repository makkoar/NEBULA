(() => {
    /** Цена и добыча спутника в показанных версиях. */
    const satellite = { baseCost: 15, baseProd: 0.5 };
    const display = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 3 });
    const firstCollapseBonus = 1.01;

    /**
     * Вычисляет добычу спутников после коллапса, который принёс одну единицу пыли.
     * @param {number} count Количество спутников на орбите.
     * @returns {number} Добыча энергии в секунду.
     */
    function production(count) {
        return count * satellite.baseProd * firstCollapseBonus;
    }

    /**
     * Показывает короткое сравнение старта нового забега до и после изменения.
     * @param {HTMLElement} root Панель сценария витрины.
     * @returns {void}
     */
    function renderInheritance(root) {
        const sides = [
            { version: '1.0.1', starterCount: 0, energy: 0, count: 0 },
            { version: '1.0.2', starterCount: 1, energy: 0, count: 1 }
        ];
        let seconds = 0;
        root.innerHTML = `
            <div class="demo-actions paired-demo-actions">
                <button class="primary" type="button" data-wait>Пропустить 10 секунд</button>
                <button type="button" data-collapse>Повторить коллапс</button>
            </div>
            <p class="muted" data-time></p>
            <div class="results inheritance-results">
                ${sides.map(side => `
                    <article class="result">
                        <h4 class="result-name">В ${side.version}</h4>
                        <div class="inheritance-scene">
                            <span class="inheritance-orbit" aria-hidden="true"></span>
                            <button type="button" class="inheritance-star" aria-label="Получить энергию в ${side.version}"></button>
                        </div>
                        <strong data-energy></strong>
                        <p class="muted" data-production></p>
                        <button class="inheritance-buy" type="button" data-buy></button>
                    </article>
                `).join('')}
            </div>`;

        const comparisons = root.querySelector('.inheritance-results');
        const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
        const cards = Array.from(comparisons.children);
        const collapse = root.querySelector('[data-collapse]');
        const wait = root.querySelector('[data-wait]');
        const time = root.querySelector('[data-time]');

        /**
         * Обновляет время, баланс, пассивную добычу и доступность покупки.
         * @returns {void}
         */
        function renderState() {
            time.textContent = `Новый забег · 1 ✦ · прошло ${seconds} с`;
            for (const [index, side] of sides.entries()) {
                const card = cards[index];
                const price = Math.floor(satellite.baseCost * 1.15 ** side.count);
                card.querySelector('[data-energy]').textContent = `${display.format(side.energy)} ⚡`;
                card.querySelector('[data-production]').textContent =
                    `Спутники ${side.count} · +${display.format(production(side.count))} ⚡/с`;
                const orbit = card.querySelector('.inheritance-orbit');
                orbit.hidden = side.count === 0;
                orbit.classList.toggle('has-pair', side.count > 1);
                const buy = card.querySelector('[data-buy]');
                buy.textContent = `Купить спутник за ${display.format(price)} ⚡`;
                buy.disabled = side.energy < price;
            }
        }

        collapse.addEventListener('click', () => {
            seconds = 0;
            for (const side of sides) {
                side.energy = 0;
                side.count = side.starterCount;
            }
            renderState();
            if (!reduceMotion.matches) {
                comparisons.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: 'ease-out' });
            }
        });

        wait.addEventListener('click', () => {
            seconds += 10;
            for (const side of sides) side.energy += 10 * production(side.count);
            renderState();
        });

        for (const [index, side] of sides.entries()) {
            const card = cards[index];
            card.querySelector('.inheritance-star').addEventListener('click', () => {
                side.energy += 1 + production(side.count) * 0.05;
                renderState();
            });
            card.querySelector('[data-buy]').addEventListener('click', () => {
                const price = Math.floor(satellite.baseCost * 1.15 ** side.count);
                if (side.energy < price) return;
                side.energy -= price;
                side.count += 1;
                renderState();
            });
        }
        renderState();
    }

    /**
     * Показывает подсказку на карточке первого спутника.
     * @param {HTMLElement} root Панель сравнения.
     * @returns {void}
     */
    function renderStarterGoal(root) {
        root.innerHTML = `
            <div class="results inheritance-results">
                <article class="result">
                    <h4 class="result-name">В 1.0.1</h4>
                    <strong>15 ⚡</strong>
                    <p class="muted">Цена спутника.</p>
                </article>
                <article class="result after">
                    <h4 class="result-name">В 1.0.2</h4>
                    <strong>До покупки 5 ⚡</strong>
                    <progress class="release-progress" value="10" max="15" aria-label="Накоплено 10 из 15 энергии"></progress>
                    <p class="muted">Накоплено 10 из 15 энергии.</p>
                </article>
            </div>`;
    }

    window.nebulaDemoReleases ??= [];
    window.nebulaDemoReleases.push({
        version: '1.0.2',
        title: 'Версия 1.0.2',
        summary: 'После коллапса один спутник уже на орбите. В начале игры карточка спутника показывает, сколько энергии осталось до покупки.',
        cards: [
            {
                title: 'Спутник после коллапса',
                description: 'В примере оба забега начинаются после коллапса за одну единицу пыли. В 1.0.2 спутник уже на орбите и приносит 0,505 энергии в секунду.',
                render: renderInheritance
            },
            {
                title: 'Покупка первого спутника',
                description: 'В магазине сразу видно, сколько осталось до спутника и когда накопленной энергии хватает.',
                render: renderStarterGoal
            }
        ],
        notes: [
            'Подсказка на карточке исчезает после покупки второго спутника.'
        ]
    });
})();
