import json
import unittest
from pathlib import Path

from python_deck.apca import apca_contrast
from python_deck.pacing import allocate_durations, evaluate_pace
from python_deck.pollmesh import hash_vote, tally_votes
from python_deck.slideparse import parse_deck

VECTORS = json.loads(Path(__file__).with_name("golden_vectors.json").read_text(encoding="utf-8"))


class EngineTests(unittest.TestCase):
    def test_slide_parser_extracts_frontmatter_notes_and_columns(self):
        vector = VECTORS["slideParser"]
        self.assertEqual(parse_deck(vector["input"]), vector["expected"])

    def test_apca_reference_vector(self):
        vector = VECTORS["apca"]
        self.assertAlmostEqual(
            apca_contrast(vector["textColor"], vector["backgroundColor"]),
            vector["expected"],
            delta=0.1,
        )

    def test_pacing_allocation_and_variance(self):
        vector = VECTORS["pacing"]
        self.assertEqual(
            allocate_durations(vector["wordCounts"], vector["totalSeconds"]),
            vector["expectedDurations"],
        )
        self.assertEqual(
            evaluate_pace(vector["elapsedSeconds"], vector["plannedSeconds"]),
            {
                "variance_seconds": vector["expectedVarianceSeconds"],
                "rating": vector["expectedRating"],
            },
        )

    def test_poll_tally(self):
        vector = VECTORS["poll"]
        result = tally_votes(vector["optionCount"], vector["votes"])
        self.assertEqual(result["counts"], vector["expectedCounts"])
        self.assertEqual(result["percentages"], vector["expectedPercentages"])
        self.assertEqual(result["margin"], vector["expectedMargin"])
        self.assertEqual(len(hash_vote(1, "audience-1")), 64)


if __name__ == "__main__":
    unittest.main()
