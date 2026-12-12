export function allocateDurations(wordCounts, totalSeconds) {
  if (!Array.isArray(wordCounts) || wordCounts.some((count) => !Number.isFinite(count) || count < 0)) {
    throw new TypeError('wordCounts must be an array of non-negative numbers');
  }
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) {
    throw new TypeError('totalSeconds must be a non-negative number');
  }
  const totalWords = wordCounts.reduce((sum, count) => sum + count, 0);
  if (totalWords === 0) return wordCounts.map(() => 0);

  const raw = wordCounts.map((count) => (count / totalWords) * totalSeconds);
  const rounded = raw.map((value) => Math.max(20, Math.floor(value)));
  let remainder = Math.round(totalSeconds) - rounded.reduce((sum, value) => sum + value, 0);
  const byFraction = raw
    .map((value, index) => ({ index, fraction: value - Math.floor(value) }))
    .sort((a, b) => b.fraction - a.fraction);
  for (let i = 0; i < remainder; i += 1) rounded[byFraction[i % byFraction.length].index] += 1;
  return rounded;
}

export function evaluatePace(elapsedSeconds, plannedSeconds) {
  const varianceSeconds = Math.round(elapsedSeconds - plannedSeconds);
  const rating =
    varianceSeconds > 5
      ? 'SLOW'
      : varianceSeconds < -5
        ? 'FAST'
        : 'ON TRACK';
  return { varianceSeconds, rating };
}

export function wordsPerMinute(spokenWords, elapsedSeconds) {
  if (elapsedSeconds <= 0) return 0;
  return Math.round((spokenWords / elapsedSeconds) * 60);
}
