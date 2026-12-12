export function tallyVotes(optionCount, votes) {
  if (!Number.isInteger(optionCount) || optionCount < 1) {
    throw new TypeError('optionCount must be a positive integer');
  }
  const counts = Array(optionCount).fill(0);
  for (const vote of votes) {
    if (!Number.isInteger(vote) || vote < 0 || vote >= optionCount) {
      throw new RangeError(`Vote option ${vote} is out of range`);
    }
    counts[vote] += 1;
  }
  const total = votes.length;
  const percentages = counts.map((count) => (total ? (count / total) * 100 : 0));
  const sorted = [...counts].sort((a, b) => b - a);
  const margin = total ? ((sorted[0] - (sorted[1] ?? 0)) / total) * 100 : 0;
  return { counts, percentages, margin, total };
}

export async function hashVote(option, nonce, previousHash = '00000000') {
  if (!globalThis.crypto?.subtle) throw new Error('Web Crypto is unavailable in this browser');
  const payload = new TextEncoder().encode(`${option}${nonce}${previousHash}`);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', payload);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}
