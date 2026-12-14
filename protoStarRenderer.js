const protoStarTilt = -Math.PI / 10;
const protoStarPulseDuration = 0.7;
const protoStarFlareDuration = 1;
const protoStarResonanceReleaseDuration = 1.2;

/** Световые отклики протоколов в газопылевом диске. */
const protoStarProtocolPulses = {
    m_repair: { inward: true, pace: 1, duration: .88, strength: 1.65, color: [113, 231, 255] },
    m_warp: { inward: false, pace: 1, echo: .2, duration: 1.05, strength: 1.55, color: [165, 146, 255] },
    m_stasis: { inward: true, pace: 1.45, duration: 1.16, strength: 1.15, color: [171, 194, 255] }
};

/**
 * Рассчитывает задержку критической волны для точки диска.
 * @param {number} radius Расстояние от центра в плоскости диска.
 * @param {number} angle Угол точки в плоскости диска.
 * @returns {number} Задержка волны в секундах.
 */
function getProtoStarFlareDelay(radius, angle) {
    return Math.max(0, radius - 13) / 167 + 0.037 * Math.sin(angle * 2 - radius * 0.036);
}

/**
 * Готовит вспышку центра и возмущение, которое расходится по диску.
 * @param {HTMLCanvasElement} canvas Полотно светового отклика.
 * @returns {?function(Array, Uint8ClampedArray): void} Отрисовка отклика поверх кадра звезды.
 */
function createProtoStarPulse(canvas) {
    const context = canvas.getContext('2d');
    if (!context) return null;

    const { width, height } = canvas;
    const image = context.createImageData(width, height);
    const points = [];
    const sin = Math.sin(protoStarTilt);
    const cos = Math.cos(protoStarTilt);
    for (let row = 0; row < height; row++) {
        for (let column = 0; column < width; column++) {
            const x = (column + 0.5 - width / 2) * 384 / width;
            const y = (row + 0.5 - height / 2) * 246 / height;
            const across = x * cos + y * sin;
            const along = (-x * sin + y * cos) / 0.38;
            const radius = Math.hypot(across, along);
            const center = Math.max(0, 1 - Math.hypot(x, y) / 44) ** 1.65;
            const disk = Math.max(0, 1 - Math.abs(radius - 76) / 75) ** 1.5;
            if (center === 0 && disk === 0) continue;

            const angle = Math.atan2(along, across);
            const thread = 0.45 + 0.55 * (0.5 + 0.5 * Math.cos(angle * 3 - radius * 0.145)) ** 1.8;
            const delay = Math.max(0, radius - 19) * 0.00345 + (1 + Math.sin(angle * 3 - radius * 0.041)) * 0.017;
            const phase = angle * 2 - radius * 0.053;
            points.push({
                offset: (row * width + column) * 4,
                center, disk: disk * thread, delay, warm: Math.max(0, 1 - radius / 126),
                phaseCos: Math.cos(phase), phaseSin: Math.sin(phase)
            });
        }
    }

    /**
     * Накладывает независимые импульсы на светящиеся области текущего кадра звезды.
     * @param {Array} pulses Импульсы с возрастом в секундах.
     * @param {?Uint8ClampedArray} starPixels Цвет и прозрачность исходного кадра при наличии импульсов.
     * @returns {void}
     */
    function drawDiskPulse(pulses, starPixels) {
        if (pulses.length === 0) {
            context.clearRect(0, 0, width, height);
            return;
        }

        let coreFlash = 0;
        const fronts = pulses.map(({ age, profile }) => {
            const time = age / (profile?.pace ?? 1);
            const coreAge = time - (profile?.inward ? .46 : 0);
            if (coreAge >= 0) coreFlash += Math.min(1, .37 + coreAge * 28) * Math.max(0, 1 - coreAge / .25) ** 2;
            return { time, profile, cos: Math.cos(time * 8.5), sin: Math.sin(time * 8.5) };
        });
        for (const { offset, center, disk, delay, warm, phaseCos, phaseSin } of points) {
            let wave = 0;
            let coloredWave = 0;
            let red = 0;
            let green = 0;
            let blue = 0;
            for (const { time, profile, cos, sin } of fronts) {
                const travel = time - (profile?.inward ? Math.max(0, .52 - delay) : delay);
                const front = Math.max(0, 1 - Math.abs(travel - 0.044) / 0.087);
                const wake = Math.max(0, 1 - Math.abs(travel - 0.145) / 0.125);
                const knot = Math.max(0, phaseCos * cos + phaseSin * sin) ** 4;
                const amount = front * front * (.68 + 1.52 * knot) + .24 * wake * wake;
                if (profile) {
                    const echo = profile.echo ? Math.max(0, 1 - Math.abs(travel - profile.echo) / .084) : 0;
                    const glow = (amount + .9 * echo ** 2) * profile.strength;
                    coloredWave += glow;
                    red += glow * profile.color[0];
                    green += glow * profile.color[1];
                    blue += glow * profile.color[2];
                } else {
                    wave += amount;
                }
            }
            const emission = Math.min(1, starPixels[offset + 3] / 154);
            const heat = center * coreFlash * 1.3;
            const gain = disk * (.32 * Math.sqrt(emission) + .68 * emission) * 2.1;
            const streams = gain * wave;
            const base = heat + streams;
            const light = base + gain * coloredWave;
            const golden = base > 0 ? (heat + streams * warm) / base : 0;
            if (light > 0) {
                image.data[offset] = ((100 + 155 * golden) * base + gain * red) / light;
                image.data[offset + 1] = ((173 + 64 * golden) * base + gain * green) / light;
                image.data[offset + 2] = ((255 - 105 * golden) * base + gain * blue) / light;
            }
            image.data[offset + 3] = 245 * light / (0.92 + light);
        }
        context.putImageData(image, 0, 0);
    }

    return drawDiskPulse;
}

const createProtoStarDraw = (() => {
    const noiseGrid = new Float32Array(32 ** 3);
    for (let index = 0, seed = 2609; index < noiseGrid.length; index++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        noiseGrid[index] = seed / 4294967296;
    }

    /**
     * Плавно интерполирует значение между соседними точками поля.
     * @param {number} start Значение первой точки.
     * @param {number} end Значение второй точки.
     * @param {number} amount Доля расстояния от первой точки ко второй.
     * @returns {number} Интерполированное значение.
     */
    function mix(start, end, amount) {
        return start + (end - start) * amount;
    }

    /**
     * Выбирает значение из трёхмерного поля шума.
     * @param {number} x Горизонтальная координата.
     * @param {number} y Вертикальная координата.
     * @param {number} z Глубина поля, меняющаяся со временем.
     * @returns {number} Значение шума от нуля до единицы.
     */
    function noise(x, y, z) {
        const ix = Math.floor(x);
        const iy = Math.floor(y);
        const iz = Math.floor(z);
        const dx = x - ix;
        const dy = y - iy;
        const dz = z - iz;
        const tx = dx * dx * (3 - 2 * dx);
        const ty = dy * dy * (3 - 2 * dy);
        const tz = dz * dz * (3 - 2 * dz);
        const x0 = ix & 31;
        const x1 = (ix + 1) & 31;
        const y0 = (iy & 31) << 5;
        const y1 = ((iy + 1) & 31) << 5;
        const z0 = (iz & 31) << 10;
        const z1 = ((iz + 1) & 31) << 10;
        const near = mix(
            mix(noiseGrid[z0 + y0 + x0], noiseGrid[z0 + y0 + x1], tx),
            mix(noiseGrid[z0 + y1 + x0], noiseGrid[z0 + y1 + x1], tx), ty
        );
        const far = mix(
            mix(noiseGrid[z1 + y0 + x0], noiseGrid[z1 + y0 + x1], tx),
            mix(noiseGrid[z1 + y1 + x0], noiseGrid[z1 + y1 + x1], tx), ty
        );
        return mix(near, far, tz);
    }

    /**
     * Готовит процедурную отрисовку горячего центра, диска и потоков газа.
     * @param {HTMLCanvasElement} canvas Полотно формирующейся звезды.
     * @param {number} tilt Наклон плоскости диска в радианах.
     * @returns {?function(number, number=, number=, Object=): void} Отрисовка для заданного состояния звезды.
     */
    function createProtoStarDraw(canvas, tilt) {
        const context = canvas.getContext('2d');
        if (!context) return null;

        const { width, height } = canvas;
        const image = context.createImageData(width, height);
        const directions = [];
        const sin = Math.sin(tilt);
        const cos = Math.cos(tilt);
        for (let row = 0; row < height; row++) {
            for (let column = 0; column < width; column++) {
                const x = (column + 0.5 - width / 2) * 384 / width;
                const y = (row + 0.5 - height / 2) * 246 / height;
                const localX = x * cos + y * sin;
                const localY = -x * sin + y * cos;
                const diskY = localY / 0.38;
                const diskRadius = Math.hypot(localX, diskY);
                const angle = Math.atan2(diskY, localX);
                const distance = Math.hypot(x, y);
                const heightFromDisk = Math.abs(localY);
                const atmosphereRadius = Math.hypot(x / 183, y / 118);
                const fade = Math.max(0, Math.min(1, (1 - atmosphereRadius) / 0.42));
                const atmosphere = fade * fade * (3 - 2 * fade);
                const gas = Math.max(0, 1 - distance / 171) * 0.22 * atmosphere;
                const disk = Math.max(0, 1 - Math.abs(diskRadius - 87) / 75) ** 1.65;
                const jetWidth = 5 + heightFromDisk * 0.19;
                const jet = Math.exp(-((localX / jetWidth) ** 2)) * Math.max(0, 1 - heightFromDisk / 107) ** 1.45 * atmosphere;
                const axis = Math.min(1, heightFromDisk / 28);
                const center = Math.max(0, 1 - distance / 43) ** 1.25;
                if (gas < 0.004 && disk < 0.01 && jet < 0.008) continue;
                directions.push({
                    offset: (row * width + column) * 4,
                    localX, localY, diskY,
                    spiralPhase: angle * 3 - diskRadius * 0.148,
                    angularSpeed: 0.22 + 17 / (diskRadius + 27),
                    releaseDelay: Math.max(0, getProtoStarFlareDelay(diskRadius, angle) - .02),
                    gas, disk, jet: jet * axis * (localY < 0 ? 1 : 0.62), center,
                    warm: Math.max(0, 1 - diskRadius / 159),
                    shade: localY > 0 ? disk * 0.68 : 0
                });
            }
        }

        /**
         * Плавно гасит остаточное свечение после прохождения критической волны.
         * @param {number} seconds Время с начала затухания в этой точке.
         * @returns {number} Оставшаяся доля свечения.
         */
        function releaseFalloff(seconds) {
            const progress = Math.max(0, Math.min(1, seconds / .26));
            return 1 - progress ** 2 * (3 - 2 * progress);
        }

        /**
         * Пересчитывает плотность газа и свечение для текущего кадра.
         * @param {number} seconds Время с начала сравнения в секундах.
         * @param {number} [intake] Сила притяжения струй к приёмникам.
         * @param {number} [resonance] Доля накопленного резонанса.
         * @param {?{age: number, level: number}} [release] Возраст и исходная яркость расходуемого резонанса.
         * @returns {void}
         */
        function drawFormation(seconds, intake = 0, resonance = 0, release = null) {
            const pixels = image.data;
            const flicker = .9 + .1 * Math.sin(seconds * 4.2);
            const tuned = resonance ** 2 * flicker;
            const afterglow = release ? release.level ** 2 * flicker : 0;
            const releaseAge = release?.age ?? 0;
            const coreGlow = Math.max(tuned, afterglow * releaseFalloff(releaseAge));
            for (const point of directions) {
                const { localX, localY, diskY, spiralPhase, angularSpeed, gas, disk, jet, center, warm, shade, offset } = point;
                const cloud = noise(localX * 0.036 + 7, localY * 0.043 + 12, 3 + seconds * 0.29);
                const gasGlow = gas * (0.32 + cloud * cloud * 1.3);
                let red = gasGlow * 0.21;
                let green = gasGlow * 0.55;
                let blue = gasGlow * 0.84;

                if (disk > 0) {
                    const eddy = noise(localX * 0.045 + 2.8, diskY * 0.041 + 9.2, 4.1 + seconds * 0.48);
                    const knots = noise(localX * 0.086 - eddy * 1.5, diskY * 0.092 + eddy * 1.7, 9.3 - seconds * 0.7);
                    const threads = (0.5 + 0.5 * Math.sin(spiralPhase + seconds * angularSpeed + eddy * 5.2)) ** 2.2;
                    const light = disk * (0.13 + 0.67 * eddy ** 1.55 + 0.53 * threads * knots);
                    red += light * mix(0.13, 1.27, warm);
                    green += light * mix(0.57, 0.79, warm);
                    blue += light * mix(0.83, 0.36, warm);
                    const diskGlow = release ? Math.max(tuned, afterglow * releaseFalloff(releaseAge - point.releaseDelay)) : tuned;
                    const resonanceLight = diskGlow * disk * threads * (0.18 + 0.42 * knots);
                    red += resonanceLight * 1.08;
                    green += resonanceLight * .59;
                    blue += resonanceLight * .24;
                }
                if (jet > 0.012) {
                    const stream = noise(localX * 0.13 + cloud, localY * 0.071, 16 + seconds * 0.39);
                    let jetLight = 0.13 + stream ** 2.5 * 0.72;
                    if (intake > 0) {
                        const distance = Math.abs(localY);
                        const breadth = 9 + distance * 0.19;
                        const focus = Math.max(0, 1 - Math.abs(localX) / breadth);
                        const outward = noise(localX * 0.092 + cloud, distance * 0.072 - seconds * 2.2, localY < 0 ? 11.6 : 19.7);
                        jetLight += intake * focus * (0.21 + 2.2 * outward ** 2.8);
                    }
                    const gasJet = jet * jetLight;
                    red += gasJet * 0.5;
                    green += gasJet * 0.83;
                    blue += gasJet * 1.08;
                }
                if (center > 0) {
                    const cell = noise(localX * 0.13 + cloud * 1.7, localY * 0.12 - cloud, 24 - seconds * 0.86);
                    const heat = center * (0.79 + cell * cell * 0.76) * (1 - shade * (0.45 + cloud * 0.55)) * (1 + coreGlow * .34);
                    red += heat * 1.28;
                    green += heat * 0.9;
                    blue += heat * 0.55;
                }

                const alpha = Math.min(1, Math.max(red, green, blue) * 1.06);
                const colorScale = 255 / Math.max(alpha, 0.002);
                pixels[offset] = red * colorScale;
                pixels[offset + 1] = green * colorScale;
                pixels[offset + 2] = blue * colorScale;
                pixels[offset + 3] = alpha * 255;
            }
            context.putImageData(image, 0, 0);
        }

        return drawFormation;
    }

    return createProtoStarDraw;
})();

/** Управляет анимацией Прото-Звезды на игровом экране или в витрине. */
class ProtoStarRenderer {
    /**
     * Создаёт отрисовщик для полотна Прото-Звезды.
     * @param {HTMLCanvasElement} canvas Полотно звезды.
     * @param {?function(number): void} [drawBackground] Отрисовка фона для заданного времени.
     * @param {?HTMLCanvasElement} [pulseCanvas] Полотно светового отклика.
     * @param {?HTMLCanvasElement} [flareCanvas] Полотно критической вспышки.
     */
    constructor(canvas, drawBackground = null, pulseCanvas = null, flareCanvas = null) {
        /** Полотно Прото-Звезды. */
        this.canvas = canvas;
        /** Функция отрисовки поверхности для заданного времени. */
        this.drawSurface = null;
        /** Отрисовка дополнительного фона сцены. */
        this.drawBackground = drawBackground;
        /** Полотно светового отклика диска. */
        this.pulseCanvas = pulseCanvas;
        /** Функция отрисовки импульсов. */
        this.drawPulse = null;
        /** Полотно критической вспышки. */
        this.flareCanvas = flareCanvas;
        /** Функция отрисовки критических вспышек. */
        this.drawFlare = null;
        /** Сила притяжения струй к построенным приёмникам. */
        this.intake = 0;
        /** Переход струй к установленным приёмникам. */
        this.intakeTransition = null;
        /** Доля накопленного резонанса на видимом кадре. */
        this.resonance = 0;
        /** Время начала расхода резонанса и сохранённая яркость диска. */
        this.resonanceRelease = null;
        /** Контекст поверхности для чтения яркости в областях диска. */
        this.surfaceContext = null;
        /** Пиксели последнего кадра поверхности. */
        this.surfacePixels = null;
        /** Время начала и вид каждого импульса. */
        this.pulseStarts = [];
        /** Время начала каждой видимой критической вспышки. */
        this.flareStarts = [];
        /** Время анимации в секундах. */
        this.elapsed = 0;
        /** Отметка предыдущего кадра в миллисекундах. */
        this.previousTime = null;
        /** Время последнего пересчёта поверхности в секундах. */
        this.previousDraw = 0;
        /** Идентификатор запланированного кадра. */
        this.frameId = null;
        /** Настройка уменьшения движения. */
        this.motion = matchMedia('(prefers-reduced-motion: reduce)');
        /** Обработчик запланированного кадра. */
        this.onFrame = timestamp => this.renderFrame(timestamp);
    }

    /**
     * Показывает текущий кадр и запускает анимацию.
     * @returns {boolean} Признак доступности отрисовки.
     */
    start() {
        if (this.frameId !== null) return true;
        if (this.pulseCanvas && !this.drawPulse) {
            this.surfaceContext ??= this.canvas.getContext('2d', { willReadFrequently: true });
            if (this.surfaceContext) this.drawPulse = createProtoStarPulse(this.pulseCanvas);
        }
        if (this.flareCanvas && !this.drawFlare) this.drawFlare = createProtoStarFlare(this.flareCanvas, this.canvas);
        this.drawSurface ??= createProtoStarDraw(this.canvas, protoStarTilt);
        if (!this.drawSurface) return false;

        this.drawScene();
        if (this.motion.matches) this.clearPulses();
        else {
            if (this.pulseStarts.length) this.paintPulses();
            if (this.flareStarts.length) this.paintFlares();
        }
        this.previousDraw = this.elapsed;
        this.previousTime = null;
        this.frameId = requestAnimationFrame(this.onFrame);
        return true;
    }

    /**
     * Останавливает анимацию на текущем кадре.
     * @returns {void}
     */
    stop() {
        if (this.frameId === null) return;
        cancelAnimationFrame(this.frameId);
        this.frameId = null;
    }

    /**
     * Запускает новый импульс в диске Прото-Звезды.
     * @param {boolean} [critical] Использовать ли критическую вспышку, если она доступна.
     * @param {boolean} [resonant] Гасить ли накопленное свечение вслед за волной.
     * @param {?object} [profile] Цвет, направление и скорость импульса протокола.
     * @returns {boolean} Признак того, что отрисовщик обрабатывает отклик.
     */
    triggerPulse(critical = false, resonant = false, profile = null) {
        if (!this.drawPulse || this.frameId === null) return false;
        if (this.motion.matches) return true;

        this.advanceTime(performance.now());
        if (critical && this.drawFlare) {
            const release = this.resonanceRelease;
            const emitting = release && this.elapsed - release.start < protoStarResonanceReleaseDuration;
            if (resonant && this.resonance > (emitting ? release.level : 0)) {
                this.resonanceRelease = { start: this.elapsed, level: this.resonance };
            }
            this.flareStarts.push(this.elapsed);
            this.paintFlares();
        } else {
            this.pulseStarts.push({ start: this.elapsed, profile });
            this.paintPulses();
        }
        return true;
    }

    /**
     * Показывает активацию протокола в газопылевом диске.
     * @param {string} id Идентификатор протокола.
     * @returns {boolean} Признак того, что отрисовщик обрабатывает отклик.
     */
    triggerProtocol(id) {
        return this.triggerPulse(id === 'm_overcharge', false, protoStarProtocolPulses[id]);
    }

    /**
     * Убирает текущие импульсы при смене системы или настройки движения.
     * @returns {void}
     */
    clearPulses() {
        if (this.resonanceRelease) {
            this.resonanceRelease = null;
            if (this.motion.matches && this.frameId !== null) this.drawScene();
        }
        if (this.pulseStarts.length) {
            this.pulseStarts.length = 0;
            this.paintPulses();
        }
        if (this.flareStarts.length) {
            this.flareStarts.length = 0;
            this.paintFlares();
        }
    }

    /**
     * Синхронизирует движение струй с построенными приёмниками.
     * @param {number} count Количество пар приёмников.
     * @param {boolean} [animate] Плавно направить струи к новым приёмникам.
     * @returns {void}
     */
    setIntakes(count, animate = false) {
        const intake = Math.min(1, Math.log2(count + 1) * .68);
        if (animate && this.frameId !== null && !this.motion.matches && intake !== this.intake) {
            if (this.intakeTransition?.target !== intake) {
                this.intakeTransition = { from: this.intake, target: intake, start: this.elapsed };
            }
            return;
        }
        this.intakeTransition = null;
        if (intake === this.intake) return;
        this.intake = intake;
        if (this.frameId !== null) this.drawScene();
    }

    /**
     * Передаёт резонанс в подсветку ядра и потоков диска.
     * @param {number} amount Доля накопленного резонанса от нуля до единицы.
     * @returns {void}
     */
    setResonance(amount) {
        if (amount === this.resonance) return;
        this.resonance = amount;
        if (this.motion.matches && this.frameId !== null) this.drawScene();
    }

    /**
     * Продвигает общее время звезды и импульсов.
     * @param {number} timestamp Время браузера в миллисекундах.
     * @returns {void}
     */
    advanceTime(timestamp) {
        const time = Math.max(timestamp, this.previousTime ?? timestamp);
        if (!this.motion.matches && this.previousTime !== null) {
            this.elapsed += Math.min(time - this.previousTime, 100) / 1000;
        }
        this.previousTime = time;
    }

    /**
     * Рисует Прото-Звезду и фон на одном кадре.
     * @returns {void}
     */
    drawScene() {
        const transition = this.intakeTransition;
        if (transition) {
            const progress = this.motion.matches ? 1 : Math.min(1, (this.elapsed - transition.start) / 1.1);
            const eased = progress * progress * (3 - 2 * progress);
            this.intake = transition.from + (transition.target - transition.from) * eased;
            if (progress === 1) this.intakeTransition = null;
        }
        let release = this.resonanceRelease;
        if (release && this.elapsed - release.start >= protoStarResonanceReleaseDuration) {
            this.resonanceRelease = null;
            release = null;
        }
        this.drawSurface(this.elapsed, this.intake, this.resonance, release && {
            age: this.elapsed - release.start,
            level: release.level
        });
        this.drawBackground?.(this.elapsed);
        this.surfacePixels = null;
    }

    /**
     * Отрисовывает все видимые импульсы поверх текущей поверхности.
     * @returns {void}
     */
    paintPulses() {
        this.pulseStarts = this.pulseStarts.filter(({ start, profile }) => this.elapsed - start < (profile?.duration ?? protoStarPulseDuration));
        const pulses = this.pulseStarts.map(({ start, profile }) => ({ age: this.elapsed - start, profile }));
        if (pulses.length) {
            this.surfacePixels ??= this.surfaceContext.getImageData(0, 0, this.canvas.width, this.canvas.height).data;
        }
        this.drawPulse(pulses, this.surfacePixels);
    }

    /**
     * Отрисовывает активные критические вспышки и гасит истекшие.
     * @returns {void}
     */
    paintFlares() {
        while (this.flareStarts.length && this.elapsed - this.flareStarts[0] >= protoStarFlareDuration) {
            this.flareStarts.shift();
        }
        this.drawFlare(this.flareStarts.map(start => this.elapsed - start));
    }

    /**
     * Обновляет время сцены и пересчитывает газ с частотой до 24 кадров в секунду.
     * @param {number} timestamp Время кадра в миллисекундах.
     * @returns {void}
     */
    renderFrame(timestamp) {
        if (!this.canvas.isConnected) {
            this.stop();
            return;
        }

        this.advanceTime(timestamp);
        if (this.motion.matches) {
            this.clearPulses();
        } else {
            const interval = 1 / 24;
            const sinceDraw = this.elapsed - this.previousDraw;
            if (sinceDraw >= interval) {
                this.drawScene();
                this.previousDraw = this.elapsed - sinceDraw % interval;
            }
            if (this.pulseStarts.length) this.paintPulses();
            if (this.flareStarts.length) this.paintFlares();
        }
        this.frameId = requestAnimationFrame(this.onFrame);
    }
}

/**
 * Готовит критическую вспышку, которая подсвечивает потоки газа на текущем кадре звезды.
 * @param {HTMLCanvasElement} canvas Полотно критической вспышки.
 * @param {HTMLCanvasElement} surface Полотно поверхности Прото-Звезды.
 * @returns {?function(number[]): void} Отрисовка для возрастов активных вспышек в секундах.
 */
function createProtoStarFlare(canvas, surface) {
    const context = canvas.getContext('2d');
    const source = surface.getContext('2d', { willReadFrequently: true });
    if (!context || !source) return null;
    const { width, height } = canvas;
    const image = context.createImageData(width, height);
    const cos = Math.cos(protoStarTilt);
    const sin = Math.sin(protoStarTilt);
    const samples = [];
    let active = false;

    for (let row = 0; row < height; row++) {
        for (let column = 0; column < width; column++) {
            const x = (column + 0.5 - width / 2) * 384 / width;
            const y = (row + 0.5 - height / 2) * 246 / height;
            const along = x * cos + y * sin;
            const across = (-x * sin + y * cos) / 0.38;
            const radius = Math.hypot(along, across);
            const core = Math.max(0, 1 - Math.hypot(along / 43, across / 48)) ** 1.65;
            const rim = Math.max(0, 1 - Math.abs(radius - 79) / 80) ** 1.3;
            if (core === 0 && rim === 0) continue;

            const angle = Math.atan2(across, along);
            const thread = 0.38 + 0.62 * (0.5 + 0.5 * Math.cos(angle * 3 - radius * 0.12)) ** 2;
            const travel = getProtoStarFlareDelay(radius, angle);
            samples.push({ offset: (row * width + column) * 4, core, disk: rim * thread, travel });
        }
    }

    /**
     * Рисует короткую горячую вспышку и более медленное свечение газовых потоков.
     * @param {number[]} ages Возрасты вспышек в секундах.
     * @returns {void}
     */
    return function drawOrbitFlare(ages) {
        if (ages.length === 0) {
            if (active) context.clearRect(0, 0, width, height);
            active = false;
            return;
        }

        active = true;
        const pixels = source.getImageData(0, 0, width, height).data;
        const flash = ages.reduce((total, age) => total + Math.max(0, 1 - age / 0.23) ** 2, 0);
        for (const { offset, core, disk, travel } of samples) {
            let wave = 0;
            for (const age of ages) {
                const front = Math.max(0, 1 - Math.abs(age - travel - 0.057) / 0.15);
                const wake = Math.max(0, 1 - Math.abs(age - travel - 0.23) / 0.24);
                wave += 3.9 * front ** 1.6 + 0.72 * wake ** 2;
            }
            const emission = Math.min(1, pixels[offset + 3] / 118);
            const white = 5.2 * core * flash;
            const amber = disk * wave * emission;
            const light = white + amber;
            const heat = light > 0 ? white / light : 0;
            image.data[offset] = 255;
            image.data[offset + 1] = 144 + 108 * heat;
            image.data[offset + 2] = 57 + 164 * heat;
            image.data[offset + 3] = 255 * light / (0.68 + light);
        }
        context.putImageData(image, 0, 0);
    };
}
