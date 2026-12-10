const test = require('node:test');
const assert = require('node:assert');
const { formatSpokenPrice, createToneMapper, shortPointText, extremeIndex, trendText } = require('./access.js');

test('spoken price uses 원/달러 after the number', () => {
    assert.strictEqual(formatSpokenPrice(72350, 'KRW'), '72,350원');
    assert.strictEqual(formatSpokenPrice(123.4, 'USD'), '123.40달러');
    assert.strictEqual(formatSpokenPrice(NaN, 'KRW'), '정보 없음');
});

test('tone mapper mirrors server pitch, amplitude and pan ranges', () => {
    const map = createToneMapper([100, 150, 200], [10, 100, 1000]);
    assert.ok(Math.abs(map(0).frequency - 200) < 1e-9);
    assert.ok(Math.abs(map(2).frequency - 800) < 1e-9);
    assert.ok(Math.abs(map(1).frequency - 400) < 1e-6, 'exponential midpoint');
    assert.strictEqual(map(0).pan, -1); assert.strictEqual(map(2).pan, 1);
    assert.ok(map(2).gain > map(0).gain);
    const flat = createToneMapper([5, 5], [1, 1]);
    assert.ok(Math.abs(flat(0).frequency - 400) < 1e-6);
    assert.ok(Math.abs(flat(0).gain - 0.55) < 1e-9);
});

test('short step text is compact and marks edges', () => {
    const closes = [100, 101, 100];
    assert.strictEqual(shortPointText(0, closes, 'KRW'), '1번째, 처음, 100원, 첫 봉');
    assert.strictEqual(shortPointText(1, closes, 'KRW'), '2번째, 101원, 1.00% 상승');
    assert.match(shortPointText(2, closes, 'KRW'), /^3번째, 마지막, 100원, 0\.99% 하락$/);
});

test('extremes and trend description', () => {
    const closes = [100, 102, 104, 103, 110];
    assert.strictEqual(extremeIndex(closes, 'max'), 4);
    assert.strictEqual(extremeIndex(closes, 'min'), 0);
    const t = trendText(closes, 0, 4, 'KRW');
    assert.match(t, /10\.00% 크게 상승/);
    assert.match(t, /오른 봉 3개, 내린 봉 1개/);
    assert.match(t, /2봉 연속 상승/);
    assert.match(trendText(closes, 2, 2, 'KRW'), /2개 이상/);
});
