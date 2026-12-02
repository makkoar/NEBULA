(() => {
    const format = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
    const asNumber = value => format.format(value);

    function comparison(root, controls) {
        root.innerHTML = `
            <div class="controls">${controls}</div>
            <div class="results" aria-live="polite">
                <article class="result">
                    <p class="result-name">До исправления</p>
                    <strong data-value></strong>
                    <p class="muted" data-detail></p>
                </article>
                <article class="result after">
                    <p class="result-name">Теперь</p>
                    <strong data-value></strong>
                    <p class="muted" data-detail></p>
                </article>
            </div>`;

        const cards = Array.from(root.querySelectorAll('.result'));
        return (...states) => states.forEach(([value, detail], index) => {
            cards[index].querySelector('[data-value]').textContent = value;
            cards[index].querySelector('[data-detail]').textContent = detail;
        });
    }

    function renderCollapse(root) {
        const update = comparison(root, `
            <label for="earnedEnergy">Энергия за забег</label>
            <select id="earnedEnergy">
                <option value="1000000">1 млн</option>
                <option value="4000000">4 млн</option>
                <option value="25000000">25 млн</option>
                <option value="100000000" selected>100 млн</option>
            </select>
            <button type="button" class="primary" id="collapse">Выполнить коллапс</button>
            <button type="button" id="checkMap" aria-haspopup="dialog">Проверить карту</button>`);

        const energy = root.querySelector('#earnedEnergy');
        const checkMap = root.querySelector('#checkMap');

        const map = document.createElement('dialog');
        map.className = 'map-preview';
        map.setAttribute('aria-labelledby', 'mapPreviewTitle');
        map.innerHTML = `
            <div class="map-heading">
                <h3 id="mapPreviewTitle">Карта после коллапса</h3>
                <form method="dialog"><button>Закрыть</button></form>
            </div>
            <div class="results">
                <article class="result">
                    <p class="result-name">До исправления</p>
                    <p class="map-system"><span class="star locked" aria-hidden="true"></span> Белый Карлик</p>
                    <p class="muted">Карта закрыта. Нужно снова купить Варп-Двигатель.</p>
                </article>
                <article class="result after">
                    <p class="result-name">Теперь</p>
                    <p class="map-system"><span class="star" aria-hidden="true"></span> Белый Карлик</p>
                    <button type="button" id="jumpToDwarf">Прыгнуть к звезде</button>
                    <p class="map-status" role="status"></p>
                </article>
            </div>`;
        root.append(map);
        const jump = map.querySelector('#jumpToDwarf');
        const mapStatus = map.querySelector('.map-status');

        function showRewards(collapsed) {
            const base = Math.sqrt(Number(energy.value) / 1_000_000);
            const before = `${asNumber(Math.floor(base))} ✦`;
            const after = `${asNumber(Math.floor(base * 3))} ✦`;
            update(
                [before, collapsed ? 'В новом забеге карта снова закрыта.' : 'Столько же пыли, сколько на Прото-Звезде.'],
                [after, collapsed ? 'В новом забеге можно сразу вернуться к Белому Карлику.' : 'Белый Карлик приносит втрое больше пыли.']
            );
        }

        energy.addEventListener('change', () => showRewards(false));
        root.querySelector('#collapse').addEventListener('click', () => showRewards(true));
        checkMap.addEventListener('click', () => {
            jump.hidden = false;
            mapStatus.textContent = 'Карта открыта, можно сразу совершить прыжок.';
            map.showModal();
        });
        jump.addEventListener('click', () => {
            mapStatus.textContent = 'Вы снова у Белого Карлика.';
            jump.hidden = true;
            map.querySelector('form button').focus();
        });
        showRewards(false);
    }

    function renderResearch(root) {
        const update = comparison(root, `
            <label for="satellites">Спутники</label>
            <input id="satellites" type="range" min="1" max="60" value="20">
            <output for="satellites"></output>
            <label><input id="researchCompleted" type="checkbox" checked> "Первый свет" завершён</label>`);

        const satellites = root.querySelector('#satellites');
        const completed = root.querySelector('#researchCompleted');
        const countLabel = root.querySelector('output');

        function showProduction() {
            const count = Number(satellites.value);
            const base = count * 0.5;
            countLabel.textContent = asNumber(count);
            update(
                [`${asNumber(base)}/с`, completed.checked ? 'После исследования добыча оставалась прежней.' : 'Обычная добыча.'],
                [`${asNumber(base * (completed.checked ? 1.1 : 1))}/с`, completed.checked ? 'Спутники добывают на 10% больше.' : 'Обычная добыча.']
            );
        }

        satellites.addEventListener('input', showProduction);
        completed.addEventListener('change', showProduction);
        showProduction();
    }

    function renderOvercharge(root) {
        const update = comparison(root, `
            <label for="elapsed">Время в другой вкладке</label>
            <input id="elapsed" type="range" min="1" max="90" value="60">
            <output for="elapsed"></output>`);

        const elapsed = root.querySelector('#elapsed');
        const elapsedLabel = root.querySelector('output');

        function showEarnings() {
            const seconds = Number(elapsed.value);
            const active = Math.min(seconds, 15);
            const normal = seconds - active;
            elapsedLabel.textContent = `${asNumber(seconds)} с`;
            update(
                [`${asNumber(seconds * 50)} ⚡`, `${seconds} с по 50 энергии в секунду.`],
                [`${asNumber(active * 50 + normal * 10)} ⚡`, `${active} с по 50 + ${normal} с по 10 энергии в секунду.`]
            );
        }

        elapsed.addEventListener('input', showEarnings);
        showEarnings();
    }

    function renderImport(root) {
        const update = comparison(root, `
            <button type="button" id="example">Взять код примера</button>
            <input id="saveCode" type="text" aria-label="Код сохранения" spellcheck="false">
            <button type="button" class="primary" id="import">Загрузить сохранение</button>`);

        const input = root.querySelector('#saveCode');
        const sample = btoa(JSON.stringify({ energy: 1234 }));
        let beforeEnergy;
        let afterEnergy;

        function importEnergy(decode) {
            try {
                const code = input.value.trim();
                const saved = JSON.parse(decode && !code.startsWith('{') ? atob(code) : code);
                if (!Number.isFinite(saved?.energy) || saved.energy < 0) return null;
                return saved.energy;
            } catch {
                return null;
            }
        }

        function reset() {
            beforeEnergy = 42;
            afterEnergy = 42;
            input.value = sample;
            const initial = ['42 ⚡', 'Энергия в открытом забеге.'];
            update(initial, initial);
        }

        root.querySelector('#example').addEventListener('click', reset);
        root.querySelector('#import').addEventListener('click', () => {
            const before = importEnergy(false);
            const after = importEnergy(true);
            if (before !== null) beforeEnergy = before;
            if (after !== null) afterEnergy = after;
            update(
                [`${asNumber(beforeEnergy)} ⚡`, before === null ? 'Ошибка при чтении кода вызывала перезагрузку страницы.' : 'Сохранение загружено.'],
                [`${asNumber(afterEnergy)} ⚡`, after === null ? 'Не удалось прочитать код. Ваш прогресс остался на месте.' : 'Сохранение загружено.']
            );
        });
        reset();
    }

    window.nebulaDemoReleases ??= [];
    window.nebulaDemoReleases.push({
        version: '1.0.1',
        title: 'Версия 1.0.1',
        summary: 'Звёзды дают положенную награду за коллапс, бонусы работают по описанию, а сохранение можно загрузить из кода.',
        scenarios: [
            {
                title: 'Коллапс и карта',
                description: 'Белый Карлик теперь даёт втрое больше пыли. Нажмите "Проверить карту", чтобы увидеть, куда можно прыгнуть после коллапса.',
                render: renderCollapse
            },
            {
                title: 'Первый свет',
                description: 'Исследование "Первый свет" теперь увеличивает добычу на 10%. Измените число спутников и посмотрите, сколько энергии они дают.',
                render: renderResearch
            },
            {
                title: 'Сверхновая',
                description: 'Если переключиться на другую вкладку сразу после запуска "Сверхновой", усиление всё равно длится только 15 секунд. Попробуйте вернуться раньше или позже.',
                render: renderOvercharge
            },
            {
                title: 'Загрузка сохранения',
                description: 'Теперь игра читает коды, которые сама выдаёт. В примере у вас 42 энергии, а в сохранении — 1 234. Попробуйте загрузить его.',
                render: renderImport
            }
        ],
        notes: [
            '"Стазис" сохраняет накопленную энергию при перезагрузке страницы.',
            'Каждая пойманная комета даёт одну награду.',
            'Русский текст отображается правильно. Если звезда выбрана с клавиатуры, Enter даёт энергию.',
            'В окне коллапса обе кнопки видны целиком, а на карте выделены звёзды, которые уже можно открыть.',
            'После покупки новой системы добыча сразу учитывает потраченную пыль.'
        ]
    });
})();
