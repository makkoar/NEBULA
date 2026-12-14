/** Верхняя граница числа звёзд для игрового окна. */
const gameStarCountLimit = 540;

/**
 * Подбирает количество фоновых звёзд для игрового окна.
 * @param {number} width Ширина окна в пикселях.
 * @param {number} height Высота окна в пикселях.
 * @returns {number} Число звёзд с учётом допустимой плотности.
 */
function getGameStarCount(width, height) {
    return Math.max(205, Math.min(gameStarCountLimit, Math.round(width * height / 6800)));
}

const createProtoNebulaDraw = (() => {
    /**
     * Создаёт воспроизводимый генератор случайных чисел.
     * @param {number} seed Начальное значение генератора.
     * @returns {function(): number} Следующее число от нуля до единицы.
     */
    function makeRandom(seed) {
        return () => {
            seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
            return seed / 4294967296;
        };
    }

    const randomNoise = makeRandom(91307);
    const field = Float32Array.from({ length: 32 ** 3 }, randomNoise);

    /**
     * Интерполирует плавный шум в пространстве и во времени.
     * @param {number} x Горизонтальная координата поля.
     * @param {number} y Вертикальная координата поля.
     * @param {number} z Временная координата поля.
     * @returns {number} Плотность в точке от нуля до единицы.
     */
    function sampleField(x, y, z) {
        const ix = Math.floor(x);
        const iy = Math.floor(y);
        const iz = Math.floor(z);
        const dx = x - ix;
        const dy = y - iy;
        const dz = z - iz;
        const sx = dx * dx * (3 - 2 * dx);
        const sy = dy * dy * (3 - 2 * dy);
        const sz = dz * dz * (3 - 2 * dz);
        const x0 = ix & 31;
        const x1 = (ix + 1) & 31;
        const y0 = (iy & 31) << 5;
        const y1 = ((iy + 1) & 31) << 5;
        const z0 = (iz & 31) << 10;
        const z1 = ((iz + 1) & 31) << 10;
        const lower = (field[z0 + y0 + x0] * (1 - sx) + field[z0 + y0 + x1] * sx) * (1 - sy)
            + (field[z0 + y1 + x0] * (1 - sx) + field[z0 + y1 + x1] * sx) * sy;
        const upper = (field[z1 + y0 + x0] * (1 - sx) + field[z1 + y0 + x1] * sx) * (1 - sy)
            + (field[z1 + y1 + x0] * (1 - sx) + field[z1 + y1 + x1] * sx) * sy;
        return lower * (1 - sz) + upper * sz;
    }

    const randomStars = makeRandom(44019);
    const starColors = ['#b2ceff', '#edf6ff', '#fddebf'];
    const previewStarCount = 166;
    const stars = Array.from({ length: gameStarCountLimit }, () => ({
        x: randomStars(), y: randomStars(),
        radius: 0.35 + randomStars() ** 3.4 * 1.65,
        intensity: 0.22 + randomStars() ** 1.7 * 0.66,
        phase: randomStars() * Math.PI * 2,
        speed: 0.32 + randomStars() * 0.84,
        color: starColors[Math.floor(randomStars() * starColors.length)]
    }));

    /**
     * Готовит дальний слой с независимым мерцанием каждой звезды.
     * @param {HTMLCanvasElement} canvas Полотно дальнего слоя.
     * @param {boolean} gameDensity Подбирать плотность для игрового окна.
     * @returns {function(number): void} Отрисовка для заданного времени.
     */
    function makeStarLayer(canvas, gameDensity) {
        const context = canvas.getContext('2d');

        /**
         * Меняет яркость звёзд в их исходных координатах.
         * @param {number} time Время фона в секундах.
         * @returns {void}
         */
        function drawStars(time) {
            const { width, height } = canvas;
            context.clearRect(0, 0, width, height);
            const count = gameDensity ? getGameStarCount(width, height) : previewStarCount;
            for (let index = 0; index < count; index++) {
                const { x, y, radius, intensity, phase, speed, color } = stars[index];
                const extra = index >= previewStarCount;
                const size = extra ? radius * .83 : radius;
                const light = intensity * (extra ? .8 : 1) * (0.76 + 0.24 * Math.sin(time * speed + phase));
                context.fillStyle = color;
                if (size > 1.28) {
                    context.globalAlpha = light * 0.12;
                    context.beginPath();
                    context.arc(x * width, y * height, size * 2.4, 0, Math.PI * 2);
                    context.fill();
                }
                context.globalAlpha = light;
                context.beginPath();
                context.arc(x * width, y * height, size, 0, Math.PI * 2);
                context.fill();
            }
            context.globalAlpha = 1;
        }

        return drawStars;
    }

    /**
     * Готовит меняющееся облако газа и пыли.
     * @param {HTMLCanvasElement} canvas Полотно газа и пыли.
     * @returns {function(number): void} Отрисовка для заданного времени.
     */
    function makeDustLayer(canvas) {
        const context = canvas.getContext('2d');
        const { width, height } = canvas;
        const frame = context.createImageData(width, height);
        const points = [];
        for (let row = 0; row < height; row++) {
            for (let column = 0; column < width; column++) {
                const x = (column + 0.5) * 2 / width - 1;
                const y = (row + 0.5) * 2 / height - 1;
                const pocket = Math.exp(-((x + 0.6) ** 2 * 1.54 + (y + 0.4) ** 2 * 1.36));
                const rim = Math.exp(-((x - 0.65) ** 2 * 1.7 + (y - 0.32) ** 2 * 2.8));
                const envelope = 0.73 * pocket + 0.75 * rim;
                const quietCenter = 1 - 0.65 * Math.exp(-(x * x + y * y) * 7.5);
                points.push({ offset: (row * width + column) * 4, u: x * 4.7, v: y * 3.9, strength: envelope * quietCenter });
            }
        }

        /**
         * Пересчитывает плотность и оттенок газа в каждой области кадра.
         * @param {number} time Время фона в секундах.
         * @returns {void}
         */
        function drawDust(time) {
            for (const { offset, u, v, strength } of points) {
                const wide = sampleField(u + 7, v + 3, 10.1 + time * 0.24);
                const warp = sampleField(u * 0.73 + 15, v * 0.81 + 7, 5.3 - time * 0.31);
                const texture = sampleField(u * 2.5 + warp * 1.9, v * 2.1 - wide * 1.7, 3.4 + time * 0.37);
                const density = Math.max(0, wide * 0.59 + texture * 0.41 - 0.23);
                frame.data[offset] = 32 + warp * 39;
                frame.data[offset + 1] = 103 + warp * 73;
                frame.data[offset + 2] = 179 + wide * 32;
                frame.data[offset + 3] = 255 * strength * (0.018 + density ** 1.38 * 0.86);
            }
            context.putImageData(frame, 0, 0);
        }

        return drawDust;
    }

    /**
     * Готовит композицию из дальних звёзд и рассеянной туманности.
     * @param {HTMLCanvasElement} canvas Полотно фона.
     * @param {boolean} [gameDensity] Подбирать плотность для игрового окна.
     * @returns {?function(number): void} Отрисовка для заданного времени.
     */
    function createProtoNebulaDraw(canvas, gameDensity = false) {
        const context = canvas.getContext('2d');
        if (!context) return null;

        const dust = document.createElement('canvas');
        dust.width = 246;
        dust.height = 154;
        const drawStars = makeStarLayer(canvas, gameDensity);
        const drawDust = makeDustLayer(dust);

        /**
         * Рисует общий кадр звёздного поля и туманности.
         * @param {number} time Время фона в секундах.
         * @returns {void}
         */
        function drawNebula(time) {
            drawStars(time);
            drawDust(time);
            context.drawImage(dust, 0, 0, canvas.width, canvas.height);
        }

        return drawNebula;
    }

    return createProtoNebulaDraw;
})();
