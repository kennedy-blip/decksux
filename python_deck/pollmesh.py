import hashlib


def hash_vote(option, nonce, previous_hash="00000000"):
    payload = f"{option}{nonce}{previous_hash}".encode("utf-8")
    return hashlib.sha256(payload).hexdigest()


def tally_votes(option_count, votes):
    if not isinstance(option_count, int) or option_count < 1:
        raise ValueError("option_count must be a positive integer")
    counts = [0] * option_count
    for vote in votes:
        if not isinstance(vote, int) or vote < 0 or vote >= option_count:
            raise ValueError(f"Vote option {vote!r} is out of range")
        counts[vote] += 1
    total = len(votes)
    percentages = [count / total * 100 if total else 0 for count in counts]
    ordered = sorted(counts, reverse=True)
    margin = (ordered[0] - (ordered[1] if len(ordered) > 1 else 0)) / total * 100 if total else 0
    return {"counts": counts, "percentages": percentages, "margin": margin, "total": total}
