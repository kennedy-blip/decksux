def allocate_durations(word_counts, total_seconds):
    if any(not isinstance(count, (int, float)) or count < 0 for count in word_counts):
        raise ValueError("word_counts must contain non-negative numbers")
    if total_seconds < 0:
        raise ValueError("total_seconds must be non-negative")
    total_words = sum(word_counts)
    if not total_words:
        return [0 for _ in word_counts]
    raw = [count / total_words * total_seconds for count in word_counts]
    allocated = [max(20, int(value)) for value in raw]
    remainder = round(total_seconds) - sum(allocated)
    indices = sorted(range(len(raw)), key=lambda index: raw[index] - allocated[index], reverse=True)
    for offset in range(remainder):
        allocated[indices[offset % len(indices)]] += 1
    return allocated


def evaluate_pace(elapsed_seconds, planned_seconds):
    variance = round(elapsed_seconds - planned_seconds)
    rating = "SLOW" if variance > 5 else "FAST" if variance < -5 else "ON TRACK"
    return {"variance_seconds": variance, "rating": rating}
