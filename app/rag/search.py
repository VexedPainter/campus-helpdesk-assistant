"""CLI entrypoint for testing hybrid RAG search: python -m app.rag.search \"your query\"."""

from __future__ import annotations

import argparse

from app.rag.retriever import max_relevance, retrieve


def main() -> None:
    parser = argparse.ArgumentParser(description="Search GIT policy documents.")
    parser.add_argument("query", help="Search query string.")
    parser.add_argument("-k", type=int, default=6, help="Number of results to return.")
    parser.add_argument(
        "--category",
        action="append",
        dest="categories",
        help="Optional category filter (repeatable).",
    )
    args = parser.parse_args()

    results = retrieve([args.query], k=args.k, categories=args.categories)
    print(f"Query: {args.query!r} | Results: {len(results)} | MaxScore: {max_relevance(results):.4f}")
    print("-" * 80)
    for item in results:
        snippet = " ".join(item.text.split())[:180]
        print(
            f"[{item.evidence_id}] score={item.score:.4f} rrf={item.rrf_score:.6f} "
            f"| {item.doc_id} | {item.citation_label}"
        )
        print(f"     {snippet}...")


if __name__ == "__main__":
    main()
