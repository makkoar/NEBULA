(() => {
    const number = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });

    /**
     * Сравнивает выдачу пыли при коллапсе на Белом Карлике.
     * @param {HTMLElement} root Панель сравнения.
     * @returns {void}
     */
    function renderCollapse(root) {
        const milestones = [1, 4, 25, 100];
        root.innerHTML = `
            <div class="table-wrap">
                <table class="release-table">
                    <caption>Пыль за коллапс на Белом Карлике</caption>
                    <thead><tr><th scope="col">Энергия за забег</th><th scope="col">1.0.0</th><th scope="col">1.0.1</th></tr></thead>
                    <tbody>
                        ${milestones.map(energy => `
                            <tr><th scope="row">${energy} млн ⚡</th><td>${Math.floor(Math.sqrt(energy))} ✦</td>
                                <td>${Math.floor(Math.sqrt(energy) * 3)} ✦</td></tr>`).join('')}
                    </tbody>
                </table>
            </div>
            <p class="table-context muted">Из нового забега можно сразу вернуться к звезде через карту. Покупать Варп-Двигатель повторно не нужно.</p>`;
    }

    /**
     * Показывает добычу после завершения «Первого света».
     * @param {HTMLElement} root Панель сравнения.
     * @returns {void}
     */
    function renderResearch(root) {
        const fleets = [2, 20, 40];
        root.innerHTML = `
            <div class="table-wrap">
                <table class="release-table">
                    <caption>Пассивная добыча после исследования</caption>
                    <thead><tr><th scope="col">Спутники</th><th scope="col">1.0.0</th><th scope="col">1.0.1</th></tr></thead>
                    <tbody>
                        ${fleets.map(count => `
                            <tr><th scope="row">${count}</th><td>${number.format(count * .5)} ⚡/с</td>
                                <td>${number.format(count * .5 * 1.1)} ⚡/с</td></tr>`).join('')}
                    </tbody>
                </table>
            </div>`;
    }

    /**
     * Сравнивает добычу после переключения вкладки при активной Сверхновой.
     * @param {HTMLElement} root Панель сравнения.
     * @returns {void}
     */
    function renderOvercharge(root) {
        const checkpoints = [15, 30, 60];
        root.innerHTML = `
            <div class="table-wrap">
                <table class="release-table">
                    <caption>Добыча при обычном доходе 10 ⚡/с</caption>
                    <thead><tr><th scope="col">В другой вкладке</th><th scope="col">1.0.0</th><th scope="col">1.0.1</th></tr></thead>
                    <tbody>
                        ${checkpoints.map(seconds => `
                            <tr><th scope="row">${seconds} с</th><td>${number.format(seconds * 50)} ⚡</td>
                                <td>${number.format(15 * 50 + (seconds - 15) * 10)} ⚡</td></tr>`).join('')}
                    </tbody>
                </table>
            </div>`;
    }

    /**
     * Показывает проверку кода на отдельном сохранении.
     * @param {HTMLElement} root Панель примера.
     * @returns {void}
     */
    function renderImport(root) {
        const sample = btoa(JSON.stringify({ energy: 1234 }));
        root.innerHTML = `
            <div class="table-wrap">
                <table class="release-table">
                    <caption>Загрузка кода сохранения</caption>
                    <thead><tr><th scope="col">Код</th><th scope="col">1.0.0</th><th scope="col">1.0.1</th></tr></thead>
                    <tbody>
                        <tr><th scope="row">Код из экспорта</th><td>Ошибка чтения</td><td>Прогресс загружается</td></tr>
                        <tr><th scope="row">Повреждённый код</th><td>Страница перезагружалась</td><td>Игра сообщает об ошибке и сохраняет прогресс</td></tr>
                    </tbody>
                </table>
            </div>
            <form class="controls">
                <label for="archiveSaveCode">Код примера</label>
                <input id="archiveSaveCode" type="text" value="${sample}" spellcheck="false">
                <button type="submit" class="primary">Проверить код</button>
                <output class="muted" data-import-result>В тестовом забеге 42 ⚡.</output>
            </form>`;

        const input = root.querySelector('#archiveSaveCode');
        const result = root.querySelector('[data-import-result]');
        let energy = 42;
        root.querySelector('form').addEventListener('submit', event => {
            event.preventDefault();
            let save;
            try {
                const code = input.value.trim();
                save = JSON.parse(code.startsWith('{') ? code : atob(code));
            } catch {
                save = null;
            }
            if (!Number.isFinite(save?.energy) || save.energy < 0) {
                result.textContent = `Код повреждён. В тестовом забеге осталось ${number.format(energy)} ⚡.`;
                return;
            }
            energy = save.energy;
            result.textContent = `Код загружен. В тестовом забеге ${number.format(energy)} ⚡.`;
        });
    }

    window.nebulaDemoReleases ??= [];
    window.nebulaDemoReleases.push({
        version: '1.0.1',
        title: 'Версия 1.0.1',
        summary: 'Коллапс учитывает награду вашей звезды. Открытая карта остаётся доступной после сброса, а код сохранения из экспорта можно загрузить обратно.',
        cards: [
            {
                title: 'Коллапс и карта',
                description: 'На Белом Карлике теперь можно получить втрое больше пыли, чем на Прото-Звезде за ту же добытую энергию.',
                render: renderCollapse
            },
            {
                title: 'Первый свет',
                description: 'После 1 000 выработанной энергии исследование повышает добычу на 10%.',
                render: renderResearch
            },
            {
                title: 'Сверхновая в другой вкладке',
                description: 'Усиление заканчивается через 15 секунд, даже пока игра открыта в другой вкладке. Затем добыча возвращается к обычной.',
                render: renderOvercharge
            },
            {
                title: 'Загрузка сохранения',
                description: 'Код, который игра выдаёт при экспорте, можно загрузить обратно. В карточке используется отдельное тестовое сохранение.',
                render: renderImport
            }
        ],
        notes: [
            '«Стазис» сохраняет накопленную энергию при перезагрузке страницы.',
            'Каждая пойманная комета даёт одну награду.',
            'Русский текст отображается правильно. Если звезда выбрана с клавиатуры, Enter даёт энергию.',
            'В окне коллапса обе кнопки видны целиком, а на карте выделены звёзды, которые уже можно открыть.',
            'После покупки новой системы добыча сразу учитывает потраченную пыль.'
        ]
    });
})();
