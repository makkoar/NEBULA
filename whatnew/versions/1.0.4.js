(() => {
    const [satellite, collector, converter] = CONFIG.systems[0].buildings;
    const core = CONFIG.systems[0].visuals[0];
    const supernova = CONFIG.modules.find(module => module.id === 'm_overcharge');
    const number = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });

    /**
     * Сравнивает ожидание первой покупки и выработку от вложений в начале забега.
     * @param {HTMLElement} root Панель сравнения.
     * @returns {void}
     */
    function renderEarlyGame(root) {
        const { firstRewardMin, firstRewardMax } = CONFIG.comet;
        const oldSatelliteProd = .5;
        const oldBatteryCost = 100;
        const oldWait = Math.ceil(oldBatteryCost / oldSatelliteProd);
        const newWait = Math.ceil(collector.baseCost / satellite.baseProd);
        const oldWithComet = [(oldBatteryCost - firstRewardMax) / oldSatelliteProd, (oldBatteryCost - firstRewardMin) / oldSatelliteProd];
        const newWithComet = [(collector.baseCost - firstRewardMax) / satellite.baseProd, (collector.baseCost - firstRewardMin) / satellite.baseProd];
        const duration = 60;
        const collectors = 5;
        const converters = 1;
        const calibration = CONFIG.research.find(research => research.id === 'r1').mult;
        const production = (6 * satellite.baseProd + collectors * collector.baseProd + converters * converter.baseProd) * calibration;
        let converterCost = 0;
        let addedConverters = 0;
        let nextPrice = getBuildingPrice(converter, converters);
        while (addedConverters < collectors - converters && converterCost + nextPrice <= supernova.unlockCost) {
            converterCost += nextPrice;
            addedConverters++;
            nextPrice = getBuildingPrice(converter, converters + addedConverters);
        }

        root.innerHTML = `
            <div class="table-wrap">
                <table class="release-table">
                    <caption>Время до покупки с одним спутником</caption>
                    <thead><tr><th scope="col">Условие</th><th scope="col">Батарея за ${oldBatteryCost} ⚡ · 1.0.3</th><th scope="col">Коллектор за ${collector.baseCost} ⚡ · 1.0.4</th></tr></thead>
                    <tbody>
                        <tr><th scope="row">Добыча спутника</th><td>${number.format(oldSatelliteProd)} ⚡/с</td><td>${number.format(satellite.baseProd)} ⚡/с</td></tr>
                        <tr><th scope="row">Только спутник</th><td>${oldWait} с</td><td>${newWait} с</td></tr>
                        <tr><th scope="row">Спутник и первая комета</th><td>${oldWithComet.join('–')} с</td><td>${newWithComet.join('–')} с</td></tr>
                    </tbody>
                </table>
            </div>
            <p class="table-context muted">В примере для вложений уже есть шесть спутников, пять коллекторов, один преобразователь и «Калибровка диска».</p>
            <div class="table-wrap">
                <table class="release-table">
                    <caption>Что дают первые 5 000 энергии</caption>
                    <thead><tr><th scope="col">Вложение</th><th scope="col">Цена</th><th scope="col">Добыча за минуту</th></tr></thead>
                    <tbody>
                        <tr><th scope="row">Без покупки</th><td>—</td><td>${number.format(production * duration)} ⚡</td></tr>
                        <tr><th scope="row">${addedConverters} преобразователя</th><td>${number.format(converterCost)} ⚡</td>
                            <td>${number.format((production + addedConverters * converter.baseProd * calibration) * duration)} ⚡</td></tr>
                        <tr><th scope="row">Ядро</th><td>${number.format(core.cost)} ⚡</td><td>${number.format(production * core.mult * duration)} ⚡</td></tr>
                        <tr><th scope="row">Сверхновая</th><td>${number.format(supernova.unlockCost)} ⚡</td>
                            <td>${number.format(production * (duration + 4 * supernova.duration))} ⚡</td></tr>
                    </tbody>
                </table>
            </div>`;
    }

    /**
     * Рисует общий фон туманности в обеих сценах новой версии.
     * @param {HTMLElement} comparison Блок сравнения с полотнами фона.
     * @returns {function(): void} Остановка отрисовки фоновых кадров.
     */
    function renderCometNebula(comparison) {
        const [normal, rare] = comparison.querySelectorAll('.comet-nebula');
        const draw = createProtoNebulaDraw(normal);
        const mirror = rare.getContext('2d');
        const motion = matchMedia('(prefers-reduced-motion: reduce)');
        const started = performance.now();
        let frameId = null;
        let lastDraw = -Infinity;

        /**
         * Копирует один кадр туманности в обе сцены.
         * @param {number} time Отметка кадра в миллисекундах.
         * @returns {void}
         */
        function paint(time) {
            draw?.(4.2 + (time - started) / 1000);
            mirror?.clearRect(0, 0, rare.width, rare.height);
            mirror?.drawImage(normal, 0, 0);
        }

        /**
         * Медленно меняет фон, пока сравнение находится на экране.
         * @param {number} time Отметка кадра в миллисекундах.
         * @returns {void}
         */
        function frame(time) {
            if (!comparison.isConnected || motion.matches) {
                frameId = null;
                return;
            }
            if (time - lastDraw >= 125) {
                paint(time);
                lastDraw = time;
            }
            frameId = requestAnimationFrame(frame);
        }

        paint(started);
        const observer = new IntersectionObserver(([entry]) => {
            if (entry.isIntersecting && !motion.matches) {
                if (frameId === null) frameId = requestAnimationFrame(frame);
            } else if (frameId !== null) {
                cancelAnimationFrame(frameId);
                frameId = null;
            }
        });
        observer.observe(comparison);
        return () => {
            observer.disconnect();
            if (frameId !== null) cancelAnimationFrame(frameId);
        };
    }

    /**
     * Сравнивает внешний вид, полёт и поимку кометы в двух версиях.
     * @param {HTMLElement} root Панель сравнения.
     * @returns {function(): void} Остановка запущенных полётов.
     */
    function renderComets(root) {
        const { firstDelay, firstFlightSeconds, flightSeconds, intervalMin, intervalMax, rareChance, rareRewardMultiplier } = CONFIG.comet;
        const beforeSeconds = 6;
        const afterSeconds = (flightSeconds[0] + flightSeconds[1]) / 2;
        root.innerHTML = `
            <div class="comet-comparison">
                <article class="proto-star-preview">
                    <h4>До · 1.0.3</h4>
                    <div class="comet-field"><div class="comet-flight" data-comet-before></div></div>
                </article>
                <article class="proto-star-preview proto-star-after">
                    <h4>Обычная · 1.0.4</h4>
                    <div class="comet-field">
                        <canvas class="comet-nebula" width="328" height="164" aria-hidden="true"></canvas>
                        <div class="comet-flight" data-comet-after></div>
                    </div>
                </article>
                <article class="proto-star-preview comet-preview-rare">
                    <h4>Редкая · 1.0.4</h4>
                    <div class="comet-field">
                        <canvas class="comet-nebula" width="328" height="164" aria-hidden="true"></canvas>
                        <div class="comet-flight" data-comet-rare></div>
                    </div>
                </article>
            </div>
            <div class="demo-actions">
                <button class="primary" type="button" data-comet-play>Показать полёт</button>
            </div>
            <output class="muted demo-status" data-comet-status>Нажмите на комету, чтобы увидеть поимку.</output>
            <div class="table-wrap">
                <table class="release-table">
                    <caption>Сколько времени есть на поимку</caption>
                    <thead><tr><th scope="col">Комета</th><th scope="col">1.0.3</th><th scope="col">1.0.4</th></tr></thead>
                    <tbody>
                        <tr><th scope="row">Первая</th><td>${beforeSeconds} с</td><td>${firstFlightSeconds} с</td></tr>
                        <tr><th scope="row">После первой</th><td>${beforeSeconds} с</td><td>${flightSeconds.join('–')} с</td></tr>
                    </tbody>
                </table>
            </div>
            <p class="table-context muted">Первая комета прилетает через ${firstDelay} с после первой постройки. Между следующими проходит ${intervalMin}–${intervalMax} с. Вероятность редкой — ${number.format(rareChance * 100)}%. Она даёт в ${number.format(rareRewardMultiplier)} раза больше энергии.</p>`;
        const status = root.querySelector('[data-comet-status]');
        const scenes = [
            {
                field: root.querySelector('[data-comet-before]'), legacy: true, seconds: beforeSeconds,
                label: 'Поймать комету 1.0.3', caught: 'Комета 1.0.3 поймана.'
            },
            {
                field: root.querySelector('[data-comet-after]'), seed: Math.random() * 2 ** 32, seconds: afterSeconds,
                label: 'Поймать обычную комету 1.0.4', caught: 'Обычная комета поймана. Хвост постепенно погас.'
            },
            {
                field: root.querySelector('[data-comet-rare]'), seed: Math.random() * 2 ** 32, seconds: afterSeconds,
                warm: true, label: 'Поймать редкую комету 1.0.4',
                caught: `Редкая комета поймана. Энергетическая награда ×${number.format(rareRewardMultiplier)}.`
            }
        ];
        let flights = scenes.map(showSample);
        const stopNebula = renderCometNebula(root.querySelector('.comet-comparison'));

        /**
         * Возвращает комету на место и оставляет её доступной для поимки.
         * @param {object} scene Сравниваемая комета и её поле.
         * @param {number} index Номер сцены.
         * @returns {function(): void} Остановка показа.
         */
        function showSample(scene, index) {
            return showCometSample(scene.field, {
                ...scene,
                onActivate: appearanceTime => {
                    flights[index]();
                    flights[index] = playComet(scene, index, null, appearanceTime);
                }
            });
        }

        /**
         * Проигрывает пролёт или поимку на месте.
         * @param {object} scene Сравниваемая комета и её поле.
         * @param {number} index Номер сцены.
         * @param {?object} course Траектория или null для поимки на месте.
         * @param {number} [appearanceTime] Время кадра образца перед поимкой на месте.
         * @returns {function(): void} Остановка текущей анимации.
         */
        function playComet(scene, index, course, appearanceTime = 0) {
            scene.field.replaceChildren();
            return launchComet(scene.field, {
                ...scene,
                course,
                stationaryX: .6,
                appearanceTime,
                catchImmediately: !course,
                onCatch: () => { status.textContent = scene.caught; },
                onEnd: () => { flights[index] = showSample(scene, index); }
            });
        }

        /**
         * Убирает кометы перед повтором или сменой версии.
         * @returns {void}
         */
        function stopFlights() {
            flights.forEach(stop => stop());
            flights = [];
        }

        const play = root.querySelector('[data-comet-play]');
        play.addEventListener('click', () => {
            stopFlights();
            play.textContent = 'Повторить полёт';
            status.textContent = `В этом примере полёт занимает ${beforeSeconds} с в 1.0.3 и ${afterSeconds} с в 1.0.4.`;
            flights = scenes.map((scene, index) => playComet(scene, index, {
                direction: 1, entry: .49, exit: .45, curve: scene.legacy ? 0 : .012
            }));
        });
        return () => {
            stopFlights();
            stopNebula();
        };
    }

    /**
     * Сравнивает прежний круг с откликом диска на каждый протокол.
     * @param {HTMLElement} root Панель сравнения.
     * @returns {function(): void} Остановка отрисовки обеих сцен.
     */
    function renderProtocolEffects(root) {
        const options = [
            { id: 'm_overcharge', name: 'Сверхновая', description: 'Горячая вспышка расходится от центра по диску.' },
            { id: 'm_repair', name: 'Нано-Сбор', description: 'Голубой поток собирается к центру.' },
            { id: 'm_warp', name: 'Искажение', description: 'Два фиолетовых импульса расходятся по диску.' },
            { id: 'm_stasis', name: 'Стазис', description: 'Холодное свечение медленно стягивается к ядру.' }
        ];
        root.innerHTML = `
            <div class="proto-star-comparison" data-protocol-scenes>
                ${['Прежний отклик', 'Отклик Прото-Звезды'].map((title, index) => `
                    <article class="proto-star-preview${index ? ' proto-star-after' : ''}">
                        <h4>${title}</h4>
                        <div class="proto-preview-scene">
                            <canvas class="proto-preview-background" width="480" height="300" aria-hidden="true"></canvas>
                            <canvas class="proto-preview-star" width="272" height="174" aria-hidden="true"></canvas>
                            ${index ? `
                                <canvas class="proto-preview-star proto-preview-pulse" width="272" height="174" aria-hidden="true"></canvas>
                                <canvas class="proto-preview-star proto-preview-pulse" width="272" height="174" aria-hidden="true"></canvas>` : ''}
                        </div>
                    </article>`).join('')}
            </div>
            <div class="demo-actions protocol-demo-actions">
                ${options.map(({ id, name }) => `<button type="button" data-protocol-play="${id}">${name}</button>`).join('')}
            </div>
            <output class="muted demo-status" data-protocol-status></output>`;
        const comparison = root.querySelector('[data-protocol-scenes]');
        const scenes = [...comparison.querySelectorAll('.proto-preview-scene')];
        const renderers = scenes.map(scene => {
            const [sky, star, pulse, flare] = scene.querySelectorAll('canvas');
            return new ProtoStarRenderer(star, createProtoNebulaDraw(sky), pulse, flare);
        });
        const motion = matchMedia('(prefers-reduced-motion: reduce)');
        const observer = new IntersectionObserver(([entry]) => {
            for (const renderer of renderers) {
                if (entry.isIntersecting) renderer.start();
                else renderer.stop();
            }
        });
        observer.observe(comparison);
        const status = root.querySelector('[data-protocol-status]');
        const buttons = root.querySelectorAll('[data-protocol-play]');
        buttons.forEach((button, index) => button.addEventListener('click', () => {
            renderers.forEach(renderer => renderer.start());
            buttons.forEach(control => control.classList.toggle('primary', control === button));
            const option = options[index];
            status.textContent = option.description;
            if (!motion.matches) {
                const ring = document.createElement('span');
                ring.className = 'proto-click-ring';
                ring.setAttribute('aria-hidden', 'true');
                ring.addEventListener('animationend', () => ring.remove(), { once: true });
                scenes[0].append(ring);
            }
            renderers[1].triggerProtocol(option.id);
        }));
        return () => {
            observer.disconnect();
            renderers.forEach(renderer => renderer.stop());
        };
    }

    /**
     * Воспроизводит движение дальних звёзд из версии 1.0.3.
     * @param {HTMLCanvasElement} canvas Полотно прежнего фона.
     * @returns {?function(number): void} Отрисовка для заданного времени.
     */
    function createOldStarfield(canvas) {
        const context = canvas.getContext('2d');
        if (!context) return null;

        const { width, height } = canvas;
        let seed = 103;

        /**
         * Возвращает следующее случайное число для воспроизводимой сцены.
         * @returns {number} Число от нуля до единицы.
         */
        function random() {
            seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
            return seed / 4294967296;
        }

        const stars = Array.from({ length: 150 }, () => ({
            x: random() * width,
            y: random() * height,
            radius: random() * 2,
            opacity: random()
        }));

        /**
         * Рисует дальние звёзды в положении, соответствующем времени сравнения.
         * @param {number} elapsed Время сцены в секундах.
         * @returns {void}
         */
        function drawOldStarfield(elapsed) {
            context.clearRect(0, 0, width, height);
            context.fillStyle = '#fff';
            for (const { x, y, radius, opacity } of stars) {
                const distance = (elapsed * 60 * radius * 0.15) % width;
                context.globalAlpha = opacity;
                context.beginPath();
                context.arc((x - distance + width) % width, y, radius, 0, Math.PI * 2);
                context.fill();
            }
            context.globalAlpha = 1;
        }

        return drawOldStarfield;
    }

    /**
     * Сравнивает прежнюю и действующую сцену Прото-Звезды с одинаковым количеством построек.
     * @param {HTMLElement} root Панель сценария витрины.
     * @returns {function(): void} Остановка отрисовки при закрытии сценария.
     */
    function renderProtoStar(root) {
        root.innerHTML = `
            <div class="proto-star-comparison">
                <article class="proto-star-preview">
                    <h4>До · 1.0.3</h4>
                    <div class="proto-preview-scene proto-preview-before">
                        <canvas class="proto-preview-background" data-old-background width="480" height="300" aria-hidden="true"></canvas>
                        <div class="proto-before-flare" aria-hidden="true"></div>
                        <div class="proto-preview-legacy" aria-hidden="true"></div>
                        <button class="proto-preview-hit proto-before-hit proto-recoil" type="button" data-star-press aria-label="Нажать на звезду 1.0.3">
                            <span class="proto-before-core" aria-hidden="true"></span>
                        </button>
                    </div>
                </article>
                <article class="proto-star-preview proto-star-after">
                    <h4>Теперь · 1.0.4</h4>
                    <div class="proto-preview-scene">
                        <canvas class="proto-preview-background" data-new-background width="480" height="300" aria-hidden="true"></canvas>
                        <svg class="proto-preview-layer proto-preview-back" data-orbit-back viewBox="-192 -123 384 246" aria-hidden="true"></svg>
                        <svg class="proto-preview-layer proto-preview-back" data-installation-back viewBox="-192 -123 384 246" aria-hidden="true"></svg>
                        <canvas class="proto-preview-star" width="272" height="174" role="img" aria-label="Прото-Звезда с горячим центром и диском газа и пыли на фоне туманности"></canvas>
                        <canvas class="proto-preview-star proto-preview-pulse" width="272" height="174" aria-hidden="true"></canvas>
                        <canvas class="proto-preview-star proto-preview-pulse" data-flare width="272" height="174" aria-hidden="true"></canvas>
                        <svg class="proto-preview-layer proto-preview-front" data-orbit-front viewBox="-192 -123 384 246" aria-hidden="true"></svg>
                        <svg class="proto-preview-layer proto-preview-front" data-installation-front viewBox="-192 -123 384 246" aria-hidden="true"></svg>
                        <button class="proto-preview-hit" type="button" data-star-press aria-label="Нажать на звезду 1.0.4"></button>
                    </div>
                </article>
            </div>
            <div class="resonance-meter">
                <label for="proto-demo-heat">Нагрев диска</label>
                <progress id="proto-demo-heat" class="release-progress" max="100" value="0"></progress>
                <span data-resonance-percent aria-hidden="true">0%</span>
            </div>
            <div class="demo-actions">
                <button type="button" class="primary" data-resonance>Показать резонанс</button>
            </div>
            <output class="muted demo-status" data-resonance-status>Нагрев в примере ускорен.</output>`;
        const pairs = CONFIG.protoResonance.baselinePairs;
        const satelliteCount = 4;
        const receiverCount = 1;
        const oldOrbit = new OrbitRenderer(root.querySelector('.proto-preview-legacy'));
        const oldOrbits = [
            { radius: 85, speed: 6, color: '#00f3ff', shape: 'circle', objectCount: satelliteCount },
            { radius: 115, speed: 10, color: '#00ff9d', shape: 'square', objectCount: pairs },
            { radius: 145, speed: 15, color: '#bd00ff', shape: 'diamond', objectCount: pairs },
            { radius: 185, speed: 22, color: '#ff9100', shape: 'circle', objectCount: receiverCount }
        ];
        oldOrbits.forEach(orbit => oldOrbit.addOrbit({ ...orbit, objectSize: 8 + orbit.radius / 70 }));
        const orbit = new ProtoSatelliteOrbit(root.querySelector('[data-orbit-back]'), root.querySelector('[data-orbit-front]'));
        const installation = new ProtoInstallationRenderer(root.querySelector('[data-installation-back]'), root.querySelector('[data-installation-front]'));
        installation.setCounts(pairs, pairs, receiverCount);

        const oldBackground = createOldStarfield(root.querySelector('[data-old-background]'));
        const newBackground = createProtoNebulaDraw(root.querySelector('[data-new-background]'));
        const newStar = root.querySelector('.proto-preview-star');
        const driver = new ProtoStarRenderer(newStar, drawPreview, root.querySelector('.proto-preview-pulse'), root.querySelector('[data-flare]'));
        const resonanceButton = root.querySelector('[data-resonance]');
        const resonanceStatus = root.querySelector('[data-resonance-status]');
        const heatMeter = root.querySelector('#proto-demo-heat');
        const heatPercent = root.querySelector('[data-resonance-percent]');
        const [oldTarget, newTarget] = root.querySelectorAll('[data-star-press]');
        const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
        const scenes = root.querySelectorAll('.proto-preview-scene');
        const oldStar = root.querySelector('.proto-before-hit');
        const previewHeatDuration = 3.2;
        const previewCooldownDuration = 1.2;
        let heatStart = null;
        let cooldownEnd = null;
        let resonanceReady = false;
        let clickCount = 0;

        /**
         * Синхронизирует нагрев диска, преобразователей и шкалы.
         * @param {number} amount Доля накопленного тепла.
         * @returns {void}
         */
        function setCharge(amount) {
            driver.setResonance(amount);
            installation.setCharge(amount);
            const percent = Math.floor(amount * 100);
            if (heatMeter.value !== percent) {
                heatMeter.value = percent;
                heatPercent.textContent = `${percent}%`;
            }
        }

        /**
         * Отмечает полный нагрев и разрешает показать гарантированный крит.
         * @returns {void}
         */
        function armResonance() {
            heatStart = null;
            resonanceReady = true;
            setCharge(1);
            resonanceButton.textContent = 'Вызвать резонанс';
            resonanceButton.removeAttribute('aria-disabled');
            resonanceStatus.textContent = 'Следующий клик по Прото-Звезде будет критическим.';
        }

        /**
         * Обновляет оба фона и проигрывает ускоренный цикл резонанса.
         * @param {number} elapsed Время сцены в секундах.
         * @returns {void}
         */
        function drawPreview(elapsed) {
            oldBackground?.(elapsed);
            newBackground?.(elapsed);
            if (heatStart !== null) {
                const progress = reducedMotion.matches ? 1 : Math.min(1, (elapsed - heatStart) / previewHeatDuration);
                if (progress === 1) armResonance();
                else setCharge(progress);
            }
            if (cooldownEnd !== null && (reducedMotion.matches || elapsed >= cooldownEnd)) {
                cooldownEnd = null;
                resonanceButton.removeAttribute('aria-disabled');
                resonanceStatus.textContent = 'Диск остыл после крита.';
            }
        }

        driver.setIntakes(receiverCount);
        orbit.setCount(satelliteCount, false);
        if (!driver.start()) {
            drawPreview(0);
            resonanceButton.disabled = true;
            resonanceStatus.textContent = 'Анимация звезды недоступна.';
        }

        /**
         * Добавляет временный элемент эффекта, который исчезает после своей анимации.
         * @param {HTMLElement} scene Сцена сравнения.
         * @param {string} className Класс эффекта.
         * @returns {HTMLSpanElement} Элемент эффекта.
         */
        function addClickEffect(scene, className) {
            const effect = document.createElement('span');
            effect.className = className;
            effect.setAttribute('aria-hidden', 'true');
            effect.addEventListener('animationend', () => effect.remove(), { once: true });
            scene.append(effect);
            return effect;
        }

        /**
         * Сравнивает отклик звёзд на обычное нажатие или накопленный резонанс.
         * @param {boolean} resonant Использовать ли накопленный нагрев на новой звезде.
         * @returns {void}
         */
        function animateClick(resonant) {
            const moving = !reducedMotion.matches;
            const offset = (clickCount++ % 5 - 2) * 11;
            if (moving) {
                oldStar.classList.add('is-recoiling');
                addClickEffect(scenes[0], 'proto-click-ring');
                if (!driver.triggerPulse(resonant, resonant)) addClickEffect(scenes[1], 'proto-click-ring');
            }
            scenes.forEach((scene, index) => {
                const value = addClickEffect(scene, 'proto-click-value');
                value.textContent = resonant && index === 1 ? '+3' : '+1';
                value.style.setProperty('--click-offset', `${offset}px`);
            });
            if (resonant) {
                resonanceReady = false;
                setCharge(0);
                resonanceButton.textContent = 'Показать резонанс';
                if (moving) {
                    cooldownEnd = driver.elapsed + previewCooldownDuration;
                    resonanceButton.setAttribute('aria-disabled', 'true');
                    resonanceStatus.textContent = 'Критическая волна охлаждает диск.';
                } else {
                    resonanceStatus.textContent = 'Диск остыл после крита.';
                }
            }
        }

        oldStar.addEventListener('animationend', event => {
            if (event.animationName === 'proto-click-recoil') oldStar.classList.remove('is-recoiling');
        });
        oldTarget.addEventListener('click', () => animateClick(false));
        newTarget.addEventListener('click', () => animateClick(resonanceReady));
        resonanceButton.addEventListener('click', () => {
            if (heatStart !== null || cooldownEnd !== null) return;
            if (resonanceReady) {
                animateClick(true);
                return;
            }
            if (reducedMotion.matches) {
                armResonance();
                return;
            }
            heatStart = driver.elapsed;
            resonanceButton.setAttribute('aria-disabled', 'true');
            resonanceStatus.textContent = 'Преобразователи нагревают диск.';
        });
        return () => {
            driver.stop();
            orbit.stop();
            installation.stop();
        };
    }

    window.nebulaDemoReleases ??= [];
    window.nebulaDemoReleases.push({
        version: '1.0.4',
        title: 'Версия 1.0.4',
        summary: 'Кометы дольше видны на сцене. У Прото-Звезды появились газовый диск, туманность и новые постройки, а начало забега стало быстрее.',
        cards: [
            {
                id: 'comets',
                title: 'Кометы',
                description: 'Ядро кометы медленно вращается в облаке пыли. При поимке оно вспыхивает и раскалывается. Осколки и пыль разлетаются, а хвост затухает.',
                render: renderComets
            },
            {
                id: 'protocols',
                title: 'Анимации протоколов',
                description: 'При запуске протокола откликается текущая звезда. На Прото-Звезде у каждого протокола своё движение света в диске.',
                render: renderProtocolEffects
            },
            {
                title: 'Прото-Звезда',
                description: 'Газ и пыль движутся внутри диска на фоне рассеянной туманности. Спутники идут по пунктирной орбите, преобразователи крепятся под коллекторами, а приёмники направляют к себе струи. Полный нагрев диска гарантирует крит при следующем клике. Критическая волна охлаждает диск.',
                render: renderProtoStar
            },
            {
                title: 'Начало забега',
                description: 'Коллектор диска дешевле прежней батареи, а спутник приносит вдвое больше энергии.',
                render: renderEarlyGame
            }
        ],
        notes: [
            'Обычные кометы до открытия второй системы дают более умеренную награду. Сверхновая ускоряет добычу, а награда за комету рассчитывается по обычной добыче.',
            'Для открытия коллапса считается вся добытая энергия, даже если вы её уже потратили.',
            'После первого коллапса «Анализ комет» навсегда повышает энергетические награды за поимку комет на 20% во всех системах.',
            'Шесть рабочих пар коллекторов и преобразователей и одна пара приёмников открывают «Резонанс диска». Полный нагрев гарантирует крит, а любой крит по Прото-Звезде запускает нагрев заново.',
            'Когда на орбите уже заполнены все видимые места, новая покупка подсвечивает и усиливает существующую постройку. По мере роста группы её модели становятся крупнее.',
            'Свечение от улучшения звезды появляется после покупки.',
            'В большом окне звезда, орбиты и эффекты рядом со звездой становятся крупнее.',
            'Выбранные вкладки игры и «Что нового?» восстанавливаются после обновления страницы.',
            'Прогресс в журнале исследований обновляется прямо в открытом окне.',
            'В справке о Прото-Звезде есть короткое объяснение, как рождаются звёзды, и ссылки на снимки телескопа Webb.'
        ]
    });
})();
