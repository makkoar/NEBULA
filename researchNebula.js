/** Время, за которое газ доходит до нового узла. */
const RESEARCH_DISCOVERY_TRAVEL_MS = 1560;

/** Время, за которое расширяется отдельное скопление газа. */
const RESEARCH_FOG_EXPANSION_MS = 680;

/**
 * Возвращает воспроизводимое случайное значение для целочисленной точки поля.
 * @param {number} x Горизонтальная координата.
 * @param {number} y Вертикальная координата.
 * @param {number} seed Начальное число шума.
 * @returns {number} Значение от нуля до единицы.
 */
function researchNoiseCell(x, y, seed) {
    let value = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 2246822519);
    value = Math.imul(value ^ (value >>> 13), 1274126177);
    return ((value ^ (value >>> 16)) >>> 0) / 4294967296;
}

/**
 * Интерполирует плавный шум между точками поля.
 * @param {number} x Горизонтальная координата.
 * @param {number} y Вертикальная координата.
 * @param {number} seed Начальное число шума.
 * @returns {number} Значение от нуля до единицы.
 */
function researchNoise(x, y, seed) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const dx = x - ix;
    const dy = y - iy;
    const sx = dx * dx * (3 - 2 * dx);
    const sy = dy * dy * (3 - 2 * dy);
    const top = researchNoiseCell(ix, iy, seed) * (1 - sx) + researchNoiseCell(ix + 1, iy, seed) * sx;
    const bottom = researchNoiseCell(ix, iy + 1, seed) * (1 - sx) + researchNoiseCell(ix + 1, iy + 1, seed) * sx;
    return top * (1 - sy) + bottom * sy;
}

/**
 * Размещает скопления газа вдоль направления раскрытия.
 * @param {object} path Крайние точки, характерный размер и начальное число ветки.
 * @returns {object[]} Скопления с разными смещениями, осями и временем появления.
 */
function createResearchClouds({ a, b, radius, seed }) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const distance = Math.hypot(dx, dy) || 1;
    const count = Math.max(2, Math.ceil(distance / (radius * 1.24)));
    const branchSeed = researchNoiseCell(Math.round(b.x), Math.round(b.y), seed) * 65536 | 0;
    return Array.from({ length: count }, (_, index) => {
        const arrival = (index + .7) / count;
        const size = researchNoiseCell(index, 1, branchSeed);
        const side = researchNoiseCell(index, 2, branchSeed) - .5;
        const displacement = radius * side * 1.85;
        const turn = researchNoiseCell(index, 3, branchSeed) * Math.PI;
        const major = radius * (.86 + size * .48);
        const minor = radius * (.52 + researchNoiseCell(index, 4, branchSeed) * .38);
        return {
            x: a.x + dx * arrival - dy / distance * displacement,
            y: a.y + dy * arrival + dx / distance * displacement,
            major, minor, cos: Math.cos(turn), sin: Math.sin(turn),
            strength: .75 + size * .27,
            arrival: Math.max(0, arrival - .19)
        };
    });
}

/**
 * Накапливает плотность и цвет меняющихся скоплений газа.
 * @param {Float32Array} field Плотность и цвета в пикселях слоя.
 * @param {object} frame Размеры кадра и его положение на карте.
 * @param {object} path Маршрут, его цвет и степень открытия.
 * @param {number} age Время с начала раскрытия, в долях времени прохода до узла.
 * @param {number} time Время движения газа в секундах.
 * @returns {void}
 */
function addResearchFog(field, frame, path, age, time) {
    const { radius, seed, palette, clouds } = path;
    const active = [];
    const warp = radius * .66;
    for (const cloud of clouds) {
        if (age <= cloud.arrival) continue;
        const fill = Math.min(1, (age - cloud.arrival) * RESEARCH_DISCOVERY_TRAVEL_MS / RESEARCH_FOG_EXPANSION_MS);
        const spread = fill * (2 - fill);
        const scale = .32 + .68 * spread;
        const extent = Math.max(cloud.major, cloud.minor) * scale + warp / 2;
        const density = cloud.strength * spread * (1 + 1.35 * fill * (1 - fill));
        active.push({ ...cloud, extent, density, uScale: 1 / (cloud.major * scale), vScale: 1 / (cloud.minor * scale) });
    }
    if (!active.length) return;
    const { left, top, stepX, stepY, width, height } = frame;
    const startX = Math.max(0, Math.floor((Math.min(...active.map(cloud => cloud.x - cloud.extent)) - left) / stepX));
    const endX = Math.min(width, Math.ceil((Math.max(...active.map(cloud => cloud.x + cloud.extent)) - left) / stepX));
    const startY = Math.max(0, Math.floor((Math.min(...active.map(cloud => cloud.y - cloud.extent)) - top) / stepY));
    const endY = Math.min(height, Math.ceil((Math.max(...active.map(cloud => cloud.y + cloud.extent)) - top) / stepY));
    if (startX >= endX || startY >= endY) return;

    const [dust, core] = palette;
    for (let row = startY; row < endY; row++) {
        const y = top + (row + .5) * stepY;
        const v = y * .012;
        for (let column = startX; column < endX; column++) {
            const x = left + (column + .5) * stepX;
            const u = x * .012;
            const billow = researchNoise(u * 1.25 + time * .05, v * 1.42 - time * .028, seed);
            const drift = researchNoise(u * 1.31 - time * .029, v * 1.14 + time * .043, seed + 11);
            const sampleX = x + (billow - .5) * warp;
            const sampleY = y + (drift - .5) * warp;
            let body = 0;
            for (const cloud of active) {
                const rx = sampleX - cloud.x;
                const ry = sampleY - cloud.y;
                const along = (rx * cloud.cos + ry * cloud.sin) * cloud.uScale;
                const across = (ry * cloud.cos - rx * cloud.sin) * cloud.vScale;
                const falloff = Math.max(0, 1 - along * along - across * across);
                body += falloff * falloff * cloud.density;
            }
            if (!body) continue;
            const fold = researchNoise(u * 1.61 + billow * 2.7, v * 1.72 - drift * 2.9 + time * .067, seed + 7);
            const strands = researchNoise(u * 3.8 - fold * 1.4, v * 4.2 + billow, seed + 19);
            const gas = Math.max(0, billow * .36 + fold * .71 + strands * .24 - .36);
            const weight = body * (.055 + gas * 1.35);
            const shade = .25 + fold * .55;
            const offset = (row * width + column) * 4;
            field[offset] += (dust[0] * (1 - shade) + core[0] * shade) * weight;
            field[offset + 1] += (dust[1] * (1 - shade) + core[1] * shade) * weight;
            field[offset + 2] += (dust[2] * (1 - shade) + core[2] * shade) * weight;
            field[offset + 3] += weight;
        }
    }
}

class ResearchNebula {
    /**
     * Готовит процедурный фон карты исследований.
     * @param {HTMLCanvasElement} canvas Полотно фона.
     */
    constructor(canvas) {
        this.canvas = canvas;
        this.context = canvas.getContext('2d');
        this.fogCanvas = document.createElement('canvas');
        this.fogContext = this.fogCanvas.getContext('2d');
        this.paths = [];
        this.visible = false;
        this.motion = matchMedia('(prefers-reduced-motion: reduce)');
        this.stars = Array.from({ length: 242 }, (_, index) => ({
            x: researchNoiseCell(index, 6, 9487),
            y: researchNoiseCell(index, 9, 9487),
            light: researchNoiseCell(index, 10, 9487),
            size: .3 + researchNoiseCell(index, 12, 9487) ** 3 * 1.05
        }));
        /** Обновляет анимацию после изменения системной настройки движения. */
        this.updateMotion = () => this.setVisible(this.visible);
        this.motion.addEventListener('change', this.updateMotion);
    }

    /**
     * Регистрирует скопления газа между связанными узлами.
     * @param {object} path Положение узлов и палитра ветки назначения.
     * @returns {void}
     */
    addPath(path) {
        const field = { ...path, radius: path.radius ?? 94 };
        this.paths.push({ ...field, clouds: createResearchClouds(field), revealedAt: null });
    }

    /**
     * Игнорирует скрытые маршруты и запускает распространение по только что открытым.
     * @param {Set<string>} shown Видимые узлы и точки ветвления.
     * @param {boolean} animated Использовать ли постепенное раскрытие.
     * @returns {void}
     */
    showDiscoveries(shown, animated) {
        const now = performance.now();
        for (const path of this.paths) {
            if (!shown.has(path.from) || !shown.has(path.to)) path.revealedAt = null;
            else if (path.revealedAt === null) {
                path.revealedAt = animated && !this.motion.matches ? now : -Infinity;
                if (path.revealedAt === now) this.spreadUntil = now + RESEARCH_DISCOVERY_TRAVEL_MS + RESEARCH_FOG_EXPANSION_MS;
            }
        }
        if (this.visible && this.context) this.paint(now);
    }

    /**
     * Включает анимацию для открытой карты.
     * @param {boolean} visible Видна ли карта.
     * @returns {void}
     */
    setVisible(visible) {
        const alreadyVisible = this.visible;
        this.visible = visible;
        if (!visible || this.motion.matches) this.stop();
        if (!visible || !this.context || !this.fogContext) return;
        if (!alreadyVisible || this.motion.matches) this.paint(performance.now());
        if (!this.motion.matches && !this.frame) this.animate();
    }

    /**
     * Сохраняет положение камеры и сразу обновляет видимый фон.
     * @param {object} camera Центр и масштаб карты.
     * @returns {void}
     */
    setCamera(camera) {
        this.camera = camera;
        if (this.visible && this.context && this.fogContext) this.paint(performance.now());
    }

    /**
     * Пересчитывает плотность и цвет облаков в координатах карты.
     * @param {number} width Ширина видимого поля.
     * @param {number} height Высота видимого поля.
     * @param {number} timestamp Время кадра в миллисекундах.
     * @param {number} time Время движения газа в секундах.
     * @returns {void}
     */
    paintFog(width, height, timestamp, time) {
        const detail = Math.min(.25, 280 / width, 180 / height);
        const columns = Math.max(1, Math.round(width * detail));
        const rows = Math.max(1, Math.round(height * detail));
        if (!this.fogFrame || columns !== this.fogCanvas.width || rows !== this.fogCanvas.height) {
            this.fogCanvas.width = columns;
            this.fogCanvas.height = rows;
            this.fogFrame = this.fogContext.createImageData(columns, rows);
            this.field = new Float32Array(columns * rows * 4);
        }
        const { x, y, scale } = this.camera;
        const frame = {
            width: columns, height: rows, left: x - width / (2 * scale), top: y - height / (2 * scale),
            stepX: width / (columns * scale), stepY: height / (rows * scale)
        };
        this.field.fill(0);
        for (const path of this.paths) {
            if (path.revealedAt === null) continue;
            const age = this.motion.matches ? Infinity : Math.max(0, (timestamp - path.revealedAt) / RESEARCH_DISCOVERY_TRAVEL_MS);
            addResearchFog(this.field, frame, path, age, time);
        }
        const data = this.fogFrame.data;
        for (let offset = 0; offset < data.length; offset += 4) {
            const density = this.field[offset + 3];
            if (density > 0) {
                data[offset] = this.field[offset] / density;
                data[offset + 1] = this.field[offset + 1] / density;
                data[offset + 2] = this.field[offset + 2] / density;
                data[offset + 3] = 220 * density / (.95 + density);
            } else data[offset + 3] = 0;
        }
        this.fogContext.putImageData(this.fogFrame, 0, 0);
        this.context.drawImage(this.fogCanvas, 0, 0, width, height);
    }

    /**
     * Рисует звёзды и облака, сохраняя скорость их движения при смене масштаба.
     * @param {number} timestamp Время кадра в миллисекундах.
     * @returns {void}
     */
    paint(timestamp) {
        if (!this.camera) return;
        const width = this.canvas.clientWidth;
        const height = this.canvas.clientHeight;
        if (!width || !height) return;
        const ratio = Math.min(1.5, devicePixelRatio || 1);
        if (this.canvas.width !== Math.round(width * ratio) || this.canvas.height !== Math.round(height * ratio)) {
            this.canvas.width = Math.round(width * ratio);
            this.canvas.height = Math.round(height * ratio);
        }
        const { x, y, scale } = this.camera;
        const time = this.motion.matches ? 0 : timestamp / 1000;
        const context = this.context;
        context.setTransform(ratio, 0, 0, ratio, 0, 0);
        context.fillStyle = '#090f1c';
        context.fillRect(0, 0, width, height);
        this.paintFog(width, height, timestamp, time);
        for (const [index, star] of this.stars.entries()) {
            const sx = ((star.x - x * scale * .16 / width) % 1 + 1) % 1 * width;
            const sy = ((star.y - y * scale * .16 / height) % 1 + 1) % 1 * height;
            context.globalAlpha = (.18 + star.light * .68) * (.8 + Math.sin(time * .51 + index * 2.14) * .2);
            context.fillStyle = index % 7 === 0 ? '#f2cfac' : '#c9e8ff';
            context.beginPath();
            context.arc(sx, sy, star.size, 0, 2 * Math.PI);
            context.fill();
        }
        context.globalAlpha = 1;
        this.lastPaint = timestamp;
    }

    /**
     * Обновляет фон с умеренной частотой отдельно от движений камеры.
     * @returns {void}
     */
    animate() {
        this.frame = requestAnimationFrame(timestamp => {
            const interval = timestamp < this.spreadUntil ? 32 : 80;
            if (timestamp - (this.lastPaint ?? -Infinity) >= interval) this.paint(timestamp);
            this.animate();
        });
    }

    /**
     * Приостанавливает анимацию фона.
     * @returns {void}
     */
    stop() {
        if (this.frame) cancelAnimationFrame(this.frame);
        this.frame = null;
    }

    /**
     * Освобождает наблюдение за настройкой движения после удаления карты.
     * @returns {void}
     */
    destroy() {
        this.stop();
        this.motion.removeEventListener('change', this.updateMotion);
    }
}
