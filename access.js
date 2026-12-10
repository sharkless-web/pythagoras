/* Accessibility helpers shared by the UI and node regression tests.
   - Spoken price format ("72,350원") instead of "₩72,350", which screen readers read as
     "원 기호 칠만 이천..." before the number.
   - Short step announcements for arrow-key exploration, trend summaries and extremes.
   - A client-side tone mapper that mirrors spatial_audio.py, so a single candle can be
     heard immediately when the user steps with the arrow keys (no WAV rebuild needed). */

function formatSpokenPrice(value, currency = 'KRW') {
    const n = Number(value);
    if (!Number.isFinite(n)) return '정보 없음';
    if (currency === 'KRW') return `${Math.round(n).toLocaleString('ko-KR')}원`;
    const text = n.toLocaleString('ko-KR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    if (currency === 'USD') return `${text}달러`;
    return currency ? `${text} ${currency}` : text;
}

function percentile(sorted, p) {
    if (!sorted.length) return 0;
    const pos = (sorted.length - 1) * p, lo = Math.floor(pos), hi = Math.ceil(pos);
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

/* Same rules as spatial_audio.py: close → exponential pitch over the whole chart,
   volume → log1p, 5/95 percentile clipping, normalised amplitude, index → stereo pan. */
function createToneMapper(closes, volumes, options = {}) {
    const minF = options.minFrequency ?? 200, maxF = options.maxFrequency ?? 800;
    const minA = options.minAmplitude ?? 0.25, maxA = options.maxAmplitude ?? 0.85;
    const lo = Math.min(...closes), hi = Math.max(...closes);
    const logs = (volumes || []).map(v => Math.log1p(Math.max(0, Number(v) || 0)));
    const sorted = [...logs].sort((a, b) => a - b);
    let vLo = percentile(sorted, 0.05), vHi = percentile(sorted, 0.95);
    if (vHi - vLo < 1e-12) { vLo = sorted[0] ?? 0; vHi = sorted[sorted.length - 1] ?? 0; }
    const n = closes.length;
    return index => {
        const i = Math.max(0, Math.min(n - 1, index));
        const t = hi - lo < 1e-12 ? 0.5 : (closes[i] - lo) / (hi - lo);
        const frequency = minF * Math.pow(maxF / minF, t);
        let a = 0.5;
        if (logs.length === n && vHi - vLo >= 1e-12) a = Math.max(0, Math.min(1, (logs[i] - vLo) / (vHi - vLo)));
        const gain = minA + (maxA - minA) * a;
        const pan = n <= 1 ? 0 : -1 + 2 * i / (n - 1);
        return { frequency, gain, pan };
    };
}

function changeWord(pct) { return pct > 0 ? '상승' : pct < 0 ? '하락' : '보합'; }

/* Short form for repeated arrow presses: position, price, change. Date and OHLC stay
   behind P / D so each step is about a third of the previous sentence length. */
function shortPointText(index, closes, currency, total = closes.length) {
    const price = formatSpokenPrice(closes[index], currency);
    const prev = closes[index - 1];
    let change = '첫 봉';
    if (index > 0 && prev) {
        const pct = (closes[index] / prev - 1) * 100;
        change = pct === 0 ? '보합' : `${Math.abs(pct).toFixed(2)}% ${changeWord(pct)}`;
    }
    const edge = index === 0 ? ', 처음' : index === total - 1 ? ', 마지막' : '';
    return `${index + 1}번째${edge}, ${price}, ${change}`;
}

function extremeIndex(values, kind = 'max') {
    let best = 0;
    values.forEach((v, i) => { if (kind === 'max' ? v > values[best] : v < values[best]) best = i; });
    return best;
}

/* Plain-language trend of closes[from..to] (inclusive). */
function trendText(closes, from, to, currency) {
    from = Math.max(0, from); to = Math.min(closes.length - 1, to);
    if (to <= from) return '추세를 설명하려면 봉이 2개 이상 필요합니다.';
    const slice = closes.slice(from, to + 1);
    const pct = (slice.at(-1) / slice[0] - 1) * 100;
    let ups = 0, downs = 0, streak = 0, best = 0, bestDir = 0, dir = 0;
    for (let i = 1; i < slice.length; i++) {
        const d = Math.sign(slice[i] - slice[i - 1]);
        if (d > 0) ups++; else if (d < 0) downs++;
        if (d !== 0 && d === dir) streak++; else { dir = d; streak = d === 0 ? 0 : 1; }
        if (streak > best) { best = streak; bestDir = dir; }
    }
    const hi = from + extremeIndex(slice, 'max'), lo = from + extremeIndex(slice, 'min');
    const strength = Math.abs(pct) < 0.5 ? '거의 변화 없이 옆으로 움직였습니다' : Math.abs(pct) < 3 ? `완만하게 ${changeWord(pct)}했습니다` : `크게 ${changeWord(pct)}했습니다`;
    const run = best >= 2 ? ` 가장 긴 흐름은 ${best}봉 연속 ${bestDir > 0 ? '상승' : '하락'}입니다.` : '';
    return `${from + 1}번째부터 ${to + 1}번째 봉까지 ${Math.abs(pct).toFixed(2)}% ${strength}. 오른 봉 ${ups}개, 내린 봉 ${downs}개.${run} 최고 종가는 ${hi + 1}번째 ${formatSpokenPrice(closes[hi], currency)}, 최저 종가는 ${lo + 1}번째 ${formatSpokenPrice(closes[lo], currency)}입니다.`;
}

if (typeof module !== 'undefined') module.exports = { formatSpokenPrice, createToneMapper, shortPointText, extremeIndex, trendText };
