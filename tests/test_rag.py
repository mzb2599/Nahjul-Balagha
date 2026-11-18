from types import SimpleNamespace

from rag import _rank_candidates


def test_rank_candidates_requires_minimum_score():
    results = [
        SimpleNamespace(
            payload={"text": "A passage about leadership.", "page": 12},
            score=0.01,
        )
    ]

    ranked = _rank_candidates(
        results,
        {"wisdom"},
        limit=3,
        section_id=None,
        topic_id=None,
        source_resolver=None,
    )

    assert ranked == []


def test_rank_candidates_removes_near_duplicates():
    repeated_text = "Patience is wisdom and justice is part of good leadership."
    results = [
        SimpleNamespace(payload={"text": repeated_text, "page": 12}, score=0.8),
        SimpleNamespace(
            payload={"text": repeated_text + " Patience.", "page": 13},
            score=0.79,
        ),
    ]

    ranked = _rank_candidates(
        results,
        {"patience", "wisdom", "justice", "leadership"},
        limit=3,
        section_id=None,
        topic_id=None,
        source_resolver=None,
    )

    assert len(ranked) == 1
