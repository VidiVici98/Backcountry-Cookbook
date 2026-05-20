#!/usr/bin/env python3
"""Generate lightweight YAKE keyword metadata reports for publishing SEO/KDP."""

from __future__ import annotations

import argparse
import json
import re
from collections import Counter, defaultdict
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterable

import yake

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_INPUTS = [
    "data/content",
    "data/recipes",
    "data/covers",
]
DEFAULT_JSON_OUTPUT = "publishing/keywords.json"
DEFAULT_MARKDOWN_OUTPUT = "publishing/metadata-report.md"
DEFAULT_MANIFEST_PATH = "data/index.json"

EXCLUDED_KEYS = {
    "id",
    "type",
    "file",
    "src",
    "alt",
    "image",
    "generated",
    "generatedAt",
    "pageMapSource",
    "page",
    "rotation",
    "marginLeft",
    "marginRight",
    "action",
    "quantity",
    "unit",
    "calories",
    "packedWeight",
    "cookingTime",
    "item",
    "cookingImplements",
}

STOPWORDS = {
    "a",
    "an",
    "and",
    "are",
    "as",
    "at",
    "be",
    "before",
    "by",
    "for",
    "from",
    "how",
    "if",
    "in",
    "into",
    "is",
    "it",
    "of",
    "on",
    "or",
    "that",
    "the",
    "their",
    "there",
    "this",
    "to",
    "with",
    "your",
}

NOISE_TOKENS = {
    "json",
    "type",
    "file",
    "src",
    "page",
    "pages",
    "data",
    "title",
}

TARGET_HINTS = (
    "backcountry",
    "trail",
    "camp",
    "campfire",
    "stoveless",
    "backpacking",
    "outdoor",
    "hiking",
    "cooking",
    "meal",
    "stove",
    "water",
    "dehydration",
    "fuel",
)

DOMAIN_TERMS = TARGET_HINTS + (
    "food",
    "safety",
    "calorie",
    "fire",
    "coal",
    "dutch",
    "boil",
    "simmer",
    "dehydrat",
    "cold soak",
    "hygiene",
    "sanitation",
    "nutrition",
)


@dataclass
class Corpus:
    name: str
    keywords: list[dict[str, Any]]


def to_rel_posix(path: Path) -> str:
    return path.relative_to(ROOT).as_posix()


def clean_inline_markup(value: str) -> str:
    text = value
    text = re.sub(r"\*{1,3}", "", text)
    text = re.sub(r"`+", "", text)
    text = re.sub(r"\[(.*?)\]\((.*?)\)", r"\1", text)
    text = re.sub(r"\s+", " ", text)
    return text.strip()


def looks_like_path(text: str) -> bool:
    return bool(re.search(r"(?:^|\s)(?:\.{0,2}/|[a-zA-Z]:\\|[\w.-]+/)[^\s]+", text))


def should_keep_text(key: str | None, value: str) -> bool:
    candidate = value.strip()
    if not candidate:
        return False
    if key and key in EXCLUDED_KEYS:
        return False
    if len(candidate) < 3:
        return False
    if re.fullmatch(r"[\d\W_]+", candidate):
        return False
    if looks_like_path(candidate):
        return False
    return True


def extract_text_fragments(data: Any, parent_key: str | None = None) -> list[str]:
    fragments: list[str] = []

    if isinstance(data, dict):
        for key in sorted(data.keys()):
            if key in EXCLUDED_KEYS:
                continue
            fragments.extend(extract_text_fragments(data[key], key))
        return fragments

    if isinstance(data, list):
        for item in data:
            fragments.extend(extract_text_fragments(item, parent_key))
        return fragments

    if isinstance(data, str):
        cleaned = clean_inline_markup(data)
        if should_keep_text(parent_key, cleaned):
            fragments.append(cleaned)

    return fragments


def extract_recipe_front_facing(data: Any) -> list[str]:
    if not isinstance(data, dict):
        return []

    fragments: list[str] = []

    hero = data.get("hero")
    if isinstance(hero, dict):
        title = hero.get("title")
        if isinstance(title, str) and should_keep_text("title", title):
            fragments.append(clean_inline_markup(title))
        tags = hero.get("tags")
        if isinstance(tags, list):
            for tag in tags:
                if isinstance(tag, str) and should_keep_text("tags", tag):
                    fragments.append(clean_inline_markup(tag))

    quote = data.get("quote")
    if isinstance(quote, str) and should_keep_text("quote", quote):
        fragments.append(clean_inline_markup(quote))

    content = data.get("content")
    if isinstance(content, dict):
        right = content.get("right")
        if isinstance(right, dict):
            note = right.get("note")
            if isinstance(note, str) and should_keep_text("note", note):
                fragments.append(clean_inline_markup(note))

    variation = data.get("variation")
    if isinstance(variation, dict):
        for key in ("title", "note"):
            value = variation.get(key)
            if isinstance(value, str) and should_keep_text(key, value):
                fragments.append(clean_inline_markup(value))

    continuation = data.get("continuation")
    if isinstance(continuation, dict):
        blocks = continuation.get("blocks")
        if isinstance(blocks, list):
            for block in blocks:
                if not isinstance(block, dict):
                    continue
                for key in ("heading", "text", "content"):
                    value = block.get(key)
                    if isinstance(value, str) and should_keep_text(key, value):
                        fragments.append(clean_inline_markup(value))
                items = block.get("items")
                if isinstance(items, list):
                    for item in items:
                        if isinstance(item, str) and should_keep_text("items", item):
                            fragments.append(clean_inline_markup(item))

    return fragments


def read_json(path: Path) -> Any:
    with path.open("r", encoding="utf-8") as handle:
        return json.load(handle)


def collect_json_files(inputs: Iterable[str]) -> list[Path]:
    collected: set[Path] = set()

    for raw in inputs:
        candidate = Path(raw)
        abs_path = (ROOT / candidate).resolve() if not candidate.is_absolute() else candidate.resolve()
        if not abs_path.exists():
            continue

        if abs_path.is_file() and abs_path.suffix.lower() == ".json":
            collected.add(abs_path)
            continue

        if abs_path.is_dir():
            for child in abs_path.rglob("*.json"):
                collected.add(child.resolve())

    return sorted(collected, key=lambda p: to_rel_posix(p))


def infer_section_from_path(rel_path: str) -> str:
    parts = rel_path.split("/")
    if len(parts) >= 3 and parts[0] == "data" and parts[1] == "content":
        return parts[2].replace("-", " ").title()
    if rel_path.startswith("data/recipes/"):
        return "Recipes"
    if rel_path.startswith("data/covers/"):
        return "Covers"
    if rel_path.startswith("data/indexes/"):
        return "Indexes"
    return "General"


def build_manifest_chapter_map(manifest_path: Path) -> dict[str, str]:
    if not manifest_path.exists():
        return {}

    try:
        manifest = read_json(manifest_path)
    except json.JSONDecodeError:
        return {}

    if not isinstance(manifest, list):
        return {}

    mapping: dict[str, str] = {}
    current_chapter = "Front Matter"

    for entry in manifest:
        if not isinstance(entry, dict):
            continue

        entry_type = str(entry.get("type", "")).strip()
        title = str(entry.get("title", "")).strip()

        if entry_type in {"chapter-divider", "cover", "chapter-cover"} and title:
            current_chapter = title

        file_value = entry.get("file")
        if isinstance(file_value, str) and file_value.strip():
            rel_file = file_value.replace("\\", "/")
            mapping[rel_file] = current_chapter

    return mapping


def normalize_phrase(raw_phrase: str) -> str:
    phrase = clean_inline_markup(raw_phrase).lower()
    phrase = re.sub(r"[^a-z0-9\-\s']", " ", phrase)
    phrase = re.sub(r"\s+", " ", phrase)
    return phrase.strip(" -")


def repeated_pattern(words: list[str]) -> bool:
    if len(words) < 3:
        return False
    if len(set(words)) == 1:
        return True
    if len(words) % 2 == 0:
        half = len(words) // 2
        if words[:half] == words[half:]:
            return True
    return False


def phrase_is_useful(phrase: str) -> bool:
    if not phrase:
        return False

    words = [w for w in phrase.split() if w]
    if len(words) < 2 or len(words) > 4:
        return False
    if any(len(word) < 2 for word in words):
        return False
    if repeated_pattern(words):
        return False
    if any(token in NOISE_TOKENS for token in words):
        return False

    alpha_words = [w for w in words if re.search(r"[a-z]", w)]
    if len(alpha_words) < 2:
        return False

    stop_count = sum(1 for w in words if w in STOPWORDS)
    if stop_count / len(words) > 0.5:
        return False
    if words[0] in STOPWORDS or words[-1] in STOPWORDS:
        return False

    return True


def has_domain_term(phrase: str) -> bool:
    return any(term in phrase for term in DOMAIN_TERMS)


def extract_keywords(text: str, *, top_n: int) -> list[dict[str, Any]]:
    if not text.strip():
        return []

    extractor = yake.KeywordExtractor(
        lan="en",
        n=4,
        dedupLim=0.9,
        dedupFunc="seqm",
        windowsSize=1,
        top=max(top_n * 6, 40),
    )

    best_scores: dict[str, float] = {}
    for phrase, score in extractor.extract_keywords(text):
        numeric_score = float(score)
        if numeric_score <= 0:
            continue

        normalized = normalize_phrase(phrase)
        if not phrase_is_useful(normalized):
            continue

        previous = best_scores.get(normalized)
        if previous is None or numeric_score < previous:
            best_scores[normalized] = numeric_score

    ranked = sorted(best_scores.items(), key=lambda item: (item[1], item[0]))[:top_n]
    return [{"phrase": phrase, "score": round(score, 6)} for phrase, score in ranked]


def aggregate_keywords(keyword_lists: Iterable[list[dict[str, Any]]], *, top_n: int) -> list[dict[str, Any]]:
    occurrences: Counter[str] = Counter()
    scores: defaultdict[str, list[float]] = defaultdict(list)

    for keyword_list in keyword_lists:
        seen: set[str] = set()
        for item in keyword_list:
            phrase = item["phrase"]
            if phrase in seen:
                continue
            seen.add(phrase)
            occurrences[phrase] += 1
            scores[phrase].append(float(item["score"]))

    results: list[dict[str, Any]] = []
    for phrase, count in occurrences.items():
        avg_score = sum(scores[phrase]) / len(scores[phrase])
        best_score = min(scores[phrase])
        results.append(
            {
                "phrase": phrase,
                "score": round(avg_score, 6),
                "bestScore": round(best_score, 6),
                "occurrences": count,
            }
        )

    results.sort(key=lambda item: (-item["occurrences"], item["score"], item["phrase"]))
    return results[:top_n]


def apply_domain_filter(
    keywords: list[dict[str, Any]],
    *,
    min_items: int = 12,
) -> list[dict[str, Any]]:
    filtered = [item for item in keywords if has_domain_term(item["phrase"])]
    if len(filtered) >= min_items:
        return filtered
    return keywords


def choose_recipe_name(data: Any, fallback: str) -> str:
    if isinstance(data, dict):
        hero = data.get("hero")
        if isinstance(hero, dict):
            title = hero.get("title")
            if isinstance(title, str) and title.strip():
                return clean_inline_markup(title)
        title = data.get("title")
        if isinstance(title, str) and title.strip():
            return clean_inline_markup(title)
    return fallback


def select_suggestions(global_keywords: list[dict[str, Any]]) -> dict[str, Any]:
    phrases = [item["phrase"] for item in global_keywords]

    kdp = [
        phrase
        for phrase in phrases
        if any(hint in phrase for hint in TARGET_HINTS)
    ][:7]
    if len(kdp) < 7:
        for phrase in phrases:
            if phrase not in kdp:
                kdp.append(phrase)
            if len(kdp) == 7:
                break

    subtitle = [
        phrase
        for phrase in phrases
        if 3 <= len(phrase.split()) <= 5 and any(hint in phrase for hint in TARGET_HINTS)
    ][:6]
    if len(subtitle) < 6:
        for phrase in phrases:
            if phrase not in subtitle and 3 <= len(phrase.split()) <= 5:
                subtitle.append(phrase)
            if len(subtitle) == 6:
                break

    seo_seed = kdp[:5] if kdp else phrases[:5]
    if len(seo_seed) >= 2:
        base_sentence = (
            "Practical backcountry cooking guidance covering "
            + ", ".join(seo_seed[:-1])
            + ", and "
            + seo_seed[-1]
            + "."
        )
    elif seo_seed:
        base_sentence = f"Practical backcountry cooking guidance covering {seo_seed[0]}."
    else:
        base_sentence = "Practical backcountry cooking guidance for trail-ready meals."

    return {
        "kdpKeywords": kdp,
        "subtitlePhrases": subtitle,
        "seoMetaDescriptionLanguage": [
            base_sentence,
            "Built for hikers and campers seeking reliable outdoor meal systems with fuel, water, and safety tradeoffs.",
        ],
    }


def recurring_phrases(*groups: list[dict[str, Any]], min_count: int = 2, top_n: int = 20) -> list[dict[str, Any]]:
    counts: Counter[str] = Counter()
    scores: defaultdict[str, list[float]] = defaultdict(list)

    for keyword_list in groups:
        seen: set[str] = set()
        for item in keyword_list:
            phrase = item["phrase"]
            if phrase in seen:
                continue
            seen.add(phrase)
            counts[phrase] += 1
            scores[phrase].append(float(item["score"]))

    recurring: list[dict[str, Any]] = []
    for phrase, count in counts.items():
        if count < min_count:
            continue
        avg_score = sum(scores[phrase]) / len(scores[phrase])
        recurring.append(
            {
                "phrase": phrase,
                "occurrences": count,
                "averageScore": round(avg_score, 6),
            }
        )

    recurring.sort(key=lambda item: (-item["occurrences"], item["averageScore"], item["phrase"]))
    return recurring[:top_n]


def render_keyword_lines(items: list[dict[str, Any]], limit: int) -> list[str]:
    lines: list[str] = []
    for item in items[:limit]:
        lines.append(
            f"- {item['phrase']} (occurrences: {item['occurrences']}, score: {item['score']})"
        )
    return lines


def render_markdown(
    *,
    files_scanned: int,
    files_with_text: int,
    inputs: list[str],
    global_keywords: list[dict[str, Any]],
    chapter_summaries: list[Corpus],
    section_summaries: list[Corpus],
    recipe_summaries: list[Corpus],
    recurring: list[dict[str, Any]],
    suggestions: dict[str, Any],
) -> str:
    lines: list[str] = []
    lines.append("# Metadata & SEO Keyword Report")
    lines.append("")
    lines.append(f"Generated: {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M:%SZ')}")
    lines.append(f"Scanned files: {files_scanned} ({files_with_text} with extractable text)")
    lines.append(f"Inputs: {', '.join(inputs)}")
    lines.append("")

    lines.append("## Top Keywords (Global)")
    lines.append("")
    lines.extend(render_keyword_lines(global_keywords, 30))
    lines.append("")

    lines.append("## Top Keywords by Chapter")
    lines.append("")
    for chapter in chapter_summaries:
        if not chapter.keywords:
            continue
        lines.append(f"### {chapter.name}")
        lines.extend(render_keyword_lines(chapter.keywords, 12))
        lines.append("")

    lines.append("## Top Keywords by Section")
    lines.append("")
    for section in section_summaries:
        if not section.keywords:
            continue
        lines.append(f"### {section.name}")
        lines.extend(render_keyword_lines(section.keywords, 10))
        lines.append("")

    lines.append("## Recurring Phrases")
    lines.append("")
    for item in recurring:
        lines.append(
            f"- {item['phrase']} (occurrences: {item['occurrences']}, avg score: {item['averageScore']})"
        )
    lines.append("")

    lines.append("## Suggested KDP Keyword Candidates")
    lines.append("")
    for phrase in suggestions["kdpKeywords"]:
        lines.append(f"- {phrase}")
    lines.append("")

    lines.append("## Possible Subtitle Phrases")
    lines.append("")
    for phrase in suggestions["subtitlePhrases"]:
        lines.append(f"- {phrase}")
    lines.append("")

    lines.append("## Possible SEO / Meta Description Language")
    lines.append("")
    for sentence in suggestions["seoMetaDescriptionLanguage"]:
        lines.append(f"- {sentence}")
    lines.append("")

    lines.append("## Category / Topic Themes")
    lines.append("")
    for chapter in chapter_summaries:
        picks = [k["phrase"] for k in chapter.keywords[:3]]
        if picks:
            lines.append(f"- {chapter.name}: {', '.join(picks)}")
    lines.append("")

    lines.append("## Recipe Keyword Snapshots")
    lines.append("")
    for recipe in recipe_summaries[:20]:
        if not recipe.keywords:
            continue
        top_phrase = recipe.keywords[0]["phrase"]
        lines.append(f"- {recipe.name}: {top_phrase}")

    lines.append("")
    lines.append("_Use this as a baseline and manually curate final KDP fields before publishing._")
    return "\n".join(lines).strip() + "\n"


def main() -> int:
    parser = argparse.ArgumentParser(description="Extract YAKE keywords from cookbook JSON content.")
    parser.add_argument(
        "--input",
        action="append",
        dest="inputs",
        default=None,
        help="Input JSON file or directory (repeatable). Defaults to front-facing data paths.",
    )
    parser.add_argument("--manifest", default=DEFAULT_MANIFEST_PATH, help="Manifest path for chapter mapping.")
    parser.add_argument("--output-json", default=DEFAULT_JSON_OUTPUT, help="Machine-readable output path.")
    parser.add_argument("--output-markdown", default=DEFAULT_MARKDOWN_OUTPUT, help="Markdown report output path.")
    parser.add_argument("--top", type=int, default=40, help="Keywords per corpus.")
    args = parser.parse_args()

    inputs = args.inputs if args.inputs else list(DEFAULT_INPUTS)
    json_files = collect_json_files(inputs)

    manifest_path = (ROOT / args.manifest).resolve() if not Path(args.manifest).is_absolute() else Path(args.manifest).resolve()
    chapter_map = build_manifest_chapter_map(manifest_path)

    files_with_text = 0
    file_keyword_sets: list[list[dict[str, Any]]] = []

    chapter_keywords: defaultdict[str, list[list[dict[str, Any]]]] = defaultdict(list)
    section_keywords: defaultdict[str, list[list[dict[str, Any]]]] = defaultdict(list)
    recipe_keywords: defaultdict[str, list[list[dict[str, Any]]]] = defaultdict(list)

    for json_path in json_files:
        try:
            payload = read_json(json_path)
        except json.JSONDecodeError:
            continue

        rel = to_rel_posix(json_path)
        if rel.startswith("data/recipes/"):
            fragments = extract_recipe_front_facing(payload)
        else:
            fragments = extract_text_fragments(payload)
        if not fragments:
            continue

        document_text = ". ".join(fragments)
        doc_keywords = extract_keywords(document_text, top_n=25)
        if not doc_keywords:
            continue

        files_with_text += 1
        file_keyword_sets.append(doc_keywords)

        chapter = chapter_map.get(rel) or infer_section_from_path(rel)

        section = None
        if isinstance(payload, dict):
            raw_section = payload.get("section")
            if isinstance(raw_section, str) and raw_section.strip():
                section = clean_inline_markup(raw_section)
        if not section:
            section = infer_section_from_path(rel)

        chapter_keywords[chapter].append(doc_keywords)
        section_keywords[section].append(doc_keywords)

        if rel.startswith("data/recipes/"):
            recipe_name = choose_recipe_name(payload, json_path.stem.replace("-", " ").title())
            recipe_keywords[recipe_name].append(doc_keywords)

    global_keywords = apply_domain_filter(
        aggregate_keywords(file_keyword_sets, top_n=args.top * 2),
        min_items=args.top,
    )[: args.top]

    chapter_summaries = [
        Corpus(
            name=name,
            keywords=apply_domain_filter(
                aggregate_keywords(keyword_lists, top_n=min(50, args.top * 2)),
                min_items=min(15, args.top),
            )[: min(25, args.top)],
        )
        for name, keyword_lists in sorted(chapter_keywords.items())
    ]
    section_summaries = [
        Corpus(
            name=name,
            keywords=apply_domain_filter(
                aggregate_keywords(keyword_lists, top_n=min(40, args.top * 2)),
                min_items=min(12, args.top),
            )[: min(20, args.top)],
        )
        for name, keyword_lists in sorted(section_keywords.items())
    ]
    recipe_summaries = [
        Corpus(name=name, keywords=aggregate_keywords(keyword_lists, top_n=min(8, args.top)))
        for name, keyword_lists in sorted(recipe_keywords.items())
    ]

    recurring = recurring_phrases(
        global_keywords[:30],
        *[chapter.keywords[:12] for chapter in chapter_summaries],
        *[section.keywords[:10] for section in section_summaries],
        *[recipe.keywords[:3] for recipe in recipe_summaries],
        min_count=2,
        top_n=30,
    )

    suggestions = select_suggestions(global_keywords)

    output_json_path = (ROOT / args.output_json).resolve() if not Path(args.output_json).is_absolute() else Path(args.output_json).resolve()
    output_md_path = (
        (ROOT / args.output_markdown).resolve()
        if not Path(args.output_markdown).is_absolute()
        else Path(args.output_markdown).resolve()
    )
    output_json_path.parent.mkdir(parents=True, exist_ok=True)
    output_md_path.parent.mkdir(parents=True, exist_ok=True)

    payload = {
        "generatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "config": {
            "inputs": inputs,
            "manifest": to_rel_posix(manifest_path) if manifest_path.is_relative_to(ROOT) else str(manifest_path),
            "outputJson": to_rel_posix(output_json_path) if output_json_path.is_relative_to(ROOT) else str(output_json_path),
            "outputMarkdown": to_rel_posix(output_md_path) if output_md_path.is_relative_to(ROOT) else str(output_md_path),
            "top": args.top,
            "phraseLength": {"minWords": 2, "maxWords": 4},
        },
        "summary": {
            "filesScanned": len(json_files),
            "filesWithText": files_with_text,
        },
        "global": {
            "keywords": global_keywords,
        },
        "chapters": [
            {"name": chapter.name, "keywords": chapter.keywords}
            for chapter in chapter_summaries
        ],
        "sections": [
            {"name": section.name, "keywords": section.keywords}
            for section in section_summaries
        ],
        "recipes": [
            {"name": recipe.name, "keywords": recipe.keywords}
            for recipe in recipe_summaries
        ],
        "recurringPhrases": recurring,
        "suggestions": suggestions,
    }

    output_json_path.write_text(json.dumps(payload, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    report = render_markdown(
        files_scanned=len(json_files),
        files_with_text=files_with_text,
        inputs=inputs,
        global_keywords=global_keywords,
        chapter_summaries=chapter_summaries,
        section_summaries=section_summaries,
        recipe_summaries=recipe_summaries,
        recurring=recurring,
        suggestions=suggestions,
    )
    output_md_path.write_text(report, encoding="utf-8")

    json_out = to_rel_posix(output_json_path) if output_json_path.is_relative_to(ROOT) else str(output_json_path)
    md_out = to_rel_posix(output_md_path) if output_md_path.is_relative_to(ROOT) else str(output_md_path)
    print(f"Wrote {json_out}")
    print(f"Wrote {md_out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
