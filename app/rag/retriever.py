"""Hybrid dense + BM25 retriever with Reciprocal Rank Fusion (RRF)."""

from __future__ import annotations

import re
from functools import lru_cache
from typing import Any, Sequence

import chromadb
import numpy as np
from rank_bm25 import BM25Okapi
from sentence_transformers import SentenceTransformer

from app.config import get_settings
from app.rag.ingest import COLLECTION_NAME
from app.schemas import Evidence

BGE_QUERY_PREFIX = "Represent this sentence for searching relevant passages: "
RRF_K = 60
PER_RANKER_TOP_N = 12


def _tokenize(text: str) -> list[str]:
    """Lowercase alphanumeric tokenization for BM25."""
    return re.findall(r"[a-z0-9]+", text.lower())


@lru_cache(maxsize=1)
def _get_embedder() -> SentenceTransformer:
    settings = get_settings()
    return SentenceTransformer(settings.EMBED_MODEL)


@lru_cache(maxsize=1)
def _load_corpus() -> tuple[list[dict[str, Any]], np.ndarray, BM25Okapi]:
    """Load all chunks, normalized embeddings, and BM25 index from ChromaDB."""
    settings = get_settings()
    client = chromadb.PersistentClient(path=settings.CHROMA_DIR)
    collection = client.get_collection(COLLECTION_NAME)
    data = collection.get(include=["metadatas", "embeddings"])

    metadatas: list[dict[str, Any]] = list(data["metadatas"] or [])
    embeddings_raw = data["embeddings"]
    embeddings = np.asarray(embeddings_raw, dtype=np.float32) if embeddings_raw is not None else np.zeros((0, 1), dtype=np.float32)

    tokenized = [_tokenize(m["text"]) for m in metadatas]
    bm25 = BM25Okapi(tokenized) if tokenized else BM25Okapi([[""]])
    return metadatas, embeddings, bm25


def reset_retriever_cache() -> None:
    """Clear cached corpus/BM25 state (useful after re-indexing)."""
    _load_corpus.cache_clear()


def _matches_categories(meta: dict[str, Any], categories: Sequence[str] | None) -> bool:
    if not categories:
        return True
    wanted = {c.strip().lower() for c in categories if c.strip()}
    if not wanted:
        return True
    doc_cats = {c.strip().lower() for c in str(meta.get("categories", "")).split(",") if c.strip()}
    return bool(wanted & doc_cats)


def _format_citation_label(title: str, section: str, page: int) -> str:
    sec = section.strip()
    if sec and sec.lower() != "general":
        return f"{title}, §{sec}, p.{page}"
    return f"{title}, p.{page}"


def retrieve(
    queries: list[str],
    k: int = 6,
    categories: list[str] | None = None,
) -> list[Evidence]:
    """Run hybrid dense + BM25 retrieval across ``queries`` and fuse via RRF."""
    clean_queries = [q.strip() for q in queries if q and q.strip()]
    if not clean_queries or k <= 0:
        return []

    metadatas, doc_embeddings, bm25 = _load_corpus()
    if not metadatas:
        return []

    allowed_indices = [i for i, m in enumerate(metadatas) if _matches_categories(m, categories)]
    if not allowed_indices:
        return []
    allowed_set = set(allowed_indices)

    embedder = _get_embedder()
    prefixed_queries = [f"{BGE_QUERY_PREFIX}{q}" for q in clean_queries]
    query_embeddings = embedder.encode(
        prefixed_queries,
        normalize_embeddings=True,
        show_progress_bar=False,
    )
    query_embeddings = np.asarray(query_embeddings, dtype=np.float32)

    # Cosine similarity matrix: shape (num_queries, num_docs)
    sim_matrix = np.clip(query_embeddings @ doc_embeddings.T, 0.0, 1.0)

    rrf_scores: dict[int, float] = {}
    max_dense_scores: dict[int, float] = {}

    for q_idx, query in enumerate(clean_queries):
        sims = sim_matrix[q_idx]
        # Dense top-12 among allowed indices
        dense_ranked = sorted(allowed_indices, key=lambda idx: float(sims[idx]), reverse=True)[:PER_RANKER_TOP_N]
        for rank, doc_idx in enumerate(dense_ranked, start=1):
            rrf_scores[doc_idx] = rrf_scores.get(doc_idx, 0.0) + 1.0 / (RRF_K + rank)
            max_dense_scores[doc_idx] = max(max_dense_scores.get(doc_idx, 0.0), float(sims[doc_idx]))

        # BM25 top-12 among allowed indices
        bm25_raw = bm25.get_scores(_tokenize(query))
        bm25_ranked = [
            idx
            for idx in np.argsort(bm25_raw)[::-1]
            if int(idx) in allowed_set and bm25_raw[int(idx)] > 0.0
        ][:PER_RANKER_TOP_N]
        for rank, doc_idx_np in enumerate(bm25_ranked, start=1):
            doc_idx = int(doc_idx_np)
            rrf_scores[doc_idx] = rrf_scores.get(doc_idx, 0.0) + 1.0 / (RRF_K + rank)
            max_dense_scores[doc_idx] = max(max_dense_scores.get(doc_idx, 0.0), float(sims[doc_idx]))

    # Sort fused candidates by RRF score (tie-break by dense cosine similarity).
    fused_indices = sorted(
        rrf_scores.keys(),
        key=lambda idx: (rrf_scores[idx], max_dense_scores.get(idx, 0.0)),
        reverse=True,
    )[:k]

    results: list[Evidence] = []
    for ev_num, idx in enumerate(fused_indices, start=1):
        m = metadatas[idx]
        results.append(
            Evidence(
                evidence_id=f"E{ev_num}",
                chunk_id=str(m["chunk_id"]),
                doc_id=str(m["doc_id"]),
                title=str(m["title"]),
                doc_type=str(m["doc_type"]),
                issue_date=str(m["issue_date"]),
                page=int(m["page"]),
                section=str(m["section"]),
                text=str(m["text"]),
                score=round(float(max_dense_scores[idx]), 4),
                rrf_score=round(float(rrf_scores[idx]), 6),
                citation_label=_format_citation_label(str(m["title"]), str(m["section"]), int(m["page"])),
            )
        )
    return results


def max_relevance(evidence: list[Evidence]) -> float:
    """Return the highest dense cosine similarity score in ``evidence`` (0.0 if empty)."""
    return max((item.score for item in evidence), default=0.0)
