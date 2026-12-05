"""Ingest GIT policy PDFs from data/manifest.yaml into a persistent ChromaDB collection."""

from __future__ import annotations

import argparse
import re
from pathlib import Path
from typing import Any

import chromadb
import pymupdf
import yaml
from sentence_transformers import SentenceTransformer

from app.config import get_settings
from app.logging import log_event

COLLECTION_NAME = "git_policies"
MANIFEST_PATH = Path("data/manifest.yaml")
DOCS_DIR = Path("data/docs")

_HEADER_PATTERNS = [
    re.compile(r"^Greenfield Institute of Technology\s*$"),
    re.compile(r"^Autonomous Engineering & Technology Campus\s*\|.*$"),
    re.compile(r"^Document No:\s*.*$"),
    re.compile(r"^Issuing Authority:\s*.*$"),
]
_FOOTER_PATTERNS = [
    re.compile(r"^Greenfield Institute of Technology\s*\|\s*Doc No:.*$"),
    re.compile(r"^Page \d+ of \d+\s*$"),
]
_SECTION_HEADER_RE = re.compile(r"^(\d+)\.(?!\d)\s+(.+)$")
_CLAUSE_START_RE = re.compile(r"^(\d+\.\d+(?:\.\d+)*|[1-9])\s+([A-Z].+)$")

MIN_MERGE_WORDS = 35
MAX_CHUNK_WORDS = 220
CHUNK_OVERLAP_WORDS = 30


def load_manifest(manifest_path: Path = MANIFEST_PATH) -> list[dict[str, Any]]:
    """Load document entries from data/manifest.yaml."""
    raw = yaml.safe_load(manifest_path.read_text(encoding="utf-8"))
    return list(raw.get("documents", []))


def _strip_headers_and_footers(page_text: str, doc_title: str, page_num: int) -> str:
    """Remove repeating footers and page-1 letterhead lines."""
    cleaned_lines: list[str] = []
    for line in page_text.splitlines():
        stripped = line.strip()
        if not stripped:
            continue
        if any(pat.match(stripped) for pat in _FOOTER_PATTERNS):
            continue
        if page_num == 1:
            if stripped == doc_title:
                continue
            if any(pat.match(stripped) for pat in _HEADER_PATTERNS):
                continue
        cleaned_lines.append(stripped)
    return "\n".join(cleaned_lines)


def _split_long_text(text: str, max_words: int = MAX_CHUNK_WORDS, overlap: int = CHUNK_OVERLAP_WORDS) -> list[str]:
    """Split text exceeding ``max_words`` into overlapping word windows."""
    words = text.split()
    if len(words) <= max_words:
        return [text]
    chunks: list[str] = []
    step = max(1, max_words - overlap)
    start = 0
    while start < len(words):
        end = min(len(words), start + max_words)
        chunks.append(" ".join(words[start:end]))
        if end >= len(words):
            break
        start += step
    return chunks


def _chunk_page_clauses(page_text: str) -> list[tuple[str, str]]:
    """Split a single page's cleaned text into ``(section_label, text)`` pairs."""
    clauses: list[tuple[str, str]] = []
    current_section_prefix = ""
    current_label = ""
    current_lines: list[str] = []

    def flush() -> None:
        if current_lines:
            label = current_label or current_section_prefix or "general"
            clauses.append((label, " ".join(current_lines).strip()))

    for line in page_text.splitlines():
        sec_match = _SECTION_HEADER_RE.match(line)
        if sec_match:
            flush()
            current_lines = []
            current_section_prefix = sec_match.group(1)
            current_label = ""
            # Keep the section heading text attached to the first clause on the page.
            current_lines.append(line)
            continue

        clause_match = _CLAUSE_START_RE.match(line)
        if clause_match:
            # Flush previous clause only if we already accumulated a clause body.
            if current_label:
                flush()
                current_lines = []
            current_label = clause_match.group(1)
            current_lines.append(line)
            continue

        current_lines.append(line)

    flush()

    # Merge very short neighbouring clauses on the same page.
    merged: list[tuple[str, str]] = []
    for label, text in clauses:
        word_count = len(text.split())
        if merged and (word_count < MIN_MERGE_WORDS or len(merged[-1][1].split()) < MIN_MERGE_WORDS):
            prev_label, prev_text = merged[-1]
            combined_words = len(prev_text.split()) + word_count
            if combined_words <= MAX_CHUNK_WORDS:
                combined_label = prev_label if label == prev_label else f"{prev_label}, {label}"
                merged[-1] = (combined_label, f"{prev_text}\n{text}")
                continue
        merged.append((label, text))

    # Split any oversized chunks with 30-word overlap.
    final_chunks: list[tuple[str, str]] = []
    for label, text in merged:
        for sub_text in _split_long_text(text):
            final_chunks.append((label, sub_text))
    return final_chunks


def extract_document_chunks(entry: dict[str, Any], docs_dir: Path = DOCS_DIR) -> list[dict[str, Any]]:
    """Extract and chunk a single PDF from ``data/manifest.yaml``."""
    pdf_path = docs_dir / entry["file"]
    doc_id = entry["doc_id"]
    title = entry["title"]
    categories_str = ",".join(entry.get("categories", []))

    chunks: list[dict[str, Any]] = []
    with pymupdf.open(pdf_path) as pdf:
        for page_idx, page in enumerate(pdf, start=1):
            raw_text = page.get_text()
            cleaned = _strip_headers_and_footers(raw_text, title, page_idx)
            if not cleaned:
                continue
            for idx_on_page, (section, text) in enumerate(_chunk_page_clauses(cleaned), start=1):
                chunk_id = f"{doc_id}_p{page_idx}_{idx_on_page}"
                chunks.append(
                    {
                        "chunk_id": chunk_id,
                        "doc_id": doc_id,
                        "title": title,
                        "doc_type": entry["doc_type"],
                        "categories": categories_str,
                        "issue_date": str(entry["issue_date"]),
                        "effective_from": str(entry.get("effective_from", "")),
                        "page": page_idx,
                        "section": section,
                        "text": text,
                    }
                )
    return chunks


def build_index(*, rebuild: bool = False) -> int:
    """Ingest all manifest documents into persistent ChromaDB and return chunk count."""
    settings = get_settings()
    chroma_path = Path(settings.CHROMA_DIR)
    chroma_path.mkdir(parents=True, exist_ok=True)

    client = chromadb.PersistentClient(path=str(chroma_path))
    if rebuild:
        try:
            client.delete_collection(COLLECTION_NAME)
        except Exception:
            pass

    collection = client.get_or_create_collection(
        name=COLLECTION_NAME,
        metadata={"hnsw:space": "cosine"},
    )

    manifest_entries = load_manifest()
    all_chunks: list[dict[str, Any]] = []
    for entry in manifest_entries:
        all_chunks.extend(extract_document_chunks(entry))

    if not all_chunks:
        return 0

    model = SentenceTransformer(settings.EMBED_MODEL)
    texts = [c["text"] for c in all_chunks]
    embeddings = model.encode(texts, normalize_embeddings=True, show_progress_bar=False)

    collection.upsert(
        ids=[c["chunk_id"] for c in all_chunks],
        documents=texts,
        embeddings=[emb.tolist() for emb in embeddings],
        metadatas=[
            {
                "chunk_id": c["chunk_id"],
                "doc_id": c["doc_id"],
                "title": c["title"],
                "doc_type": c["doc_type"],
                "categories": c["categories"],
                "issue_date": c["issue_date"],
                "effective_from": c["effective_from"],
                "page": c["page"],
                "section": c["section"],
                "text": c["text"],
            }
            for c in all_chunks
        ],
    )

    log_event(
        "rag_ingest",
        {"rebuild": rebuild, "documents": len(manifest_entries), "chunks": len(all_chunks)},
    )
    return len(all_chunks)


def main() -> None:
    parser = argparse.ArgumentParser(description="Ingest GIT policy PDFs into ChromaDB.")
    parser.add_argument(
        "--rebuild",
        action="store_true",
        help="Drop and rebuild the ChromaDB collection from scratch.",
    )
    args = parser.parse_args()
    count = build_index(rebuild=args.rebuild)
    print(f"Indexed {count} chunks into '{COLLECTION_NAME}'.")


if __name__ == "__main__":
    main()
