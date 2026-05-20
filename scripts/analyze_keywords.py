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
    "data/indexes",
    "data/index.json",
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
}

NOISE_TOKENS = {
    "json",
    "type",
    "file",
    "src",
    "page",
    "pages",
    "data",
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


@dataclass
class Corpus:
    name: str
    text: str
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
    return bool(re.search(r"(?:^|\s)(?:\.{0,2}/|[a-zA-Z]:\\|[\w-]+/)[^\s]+", text))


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


def phrase_is_useful(phrase: str) -> bool:
    if not phrase:
        return False
    words = [w for w in re.split(r"\s+", phrase) if w]
    if len(words) < 2 or len(words) > 4:
        return False
    if all(len(w) <= 1 for w in words):
        return False
    if any(token in NOISE_TOKENS for token in words):
        return False
    return True


def extract_keywords(text: str, *, top_n: int) -> list[dict[str, Any]]:
    if not text.strip():
        return []

    extractor = yake.KeywordExtractor(
        lan="en",
        n=4,
        dedupLim=0.9,
        dedupFunc="seqm",
        windowsSize=1,
        top=top_n * 4,
    )

    by_phrase: dict[str, float] = {}
    for phrase, score in extractor.extract_keywords(text):
        normalized = normalize_phrase(phrase)
        if not phrase_is_useful(normalized):
            continue
        current = by_phrase.get(normalized)
        if current is None or score < current:
            by_phrase[normalized] = float(score)

    ranked = sorted(by_phrase.items(), key=lambda item: (item[1], item[0]))[:top_n]
    return [{"phrase": phrase, "score": round(score, 6)} for phrase, score in ranked]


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
    description = (
        "Practical backcountry cooking guidance featuring "
        + ", ".join(seo_seed[:-1])
        + (", and " + seo_seed[-1] if len(seo_seed) > 1 else (seo_seed[0] if seo_seed else "trail-ready meals"))
        + "."
    )

    return {
        "kdpKeywords": kdp,
        "subtitlePhrases": subtitle,
        "seoMetaDescriptionLanguage": [
            description,
            "Built for hikers and campers seeking reliable outdoor meal systems with fuel, water, and safety tradeoffs.",
        ],
    }


def recurring_phrases(*groups: list[dict[str, Any]], min_count: int = 2, top_n: int = 20) -> list[dict[str, Any]]:
    counts: Counter[str] = Counter()
    scores: defaultdict[str, list[float]] = defaultdict(list)

    for keyword_list in groups:
        for item in keyword_list:
            phrase = item["phrase"]
            counts[phrase] += 1
            scores[phrase].append(item["score"])

    recurring = []
    for phrase, count in counts.items():
        if count < min_count:
            continue
        avg_score = sum(scores[phrase]) / len(scores[phrase])
        recurring.append({
            "phrase": phrase,
            "occurrences": count,
            "averageScore": round(avg_score, 6),
        })

    recurring.sort(key=lambda item: (-item["occurrences"], item["averageScore"], item["phrase"]))
    return recurring[:top_n]


def summarize_corpora(corpora: dict[str, str], *, top_n: int) -> list[Corpus]:
    summaries: list[Corpus] = []
    for name in sorted(corpora.keys()):
        text = corpora[name]
        summaries.append(Corpus(name=name, text=text, keywords=extract_keywords(text, top_n=top_n)))
    return summaries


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
    for item in global_keywords[:30]:
        lines.append(f"- {item['phrase']} (score: {item['score']})")
    lines.append("")

    lines.append("## Top Keywords by Chapter")
    lines.append("")
    for chapter in chapter_summaries:
        if not chapter.keywords:
            continue
        lines.append(f"### {chapter.name}")
        for item in chapter.keywords[:12]:
            lines.append(f"- {item['phrase']} (score: {item['score']})")
        lines.append("")

    lines.append("## Top Keywords by Section")
    lines.append("")
    for section in section_summaries:
        if not section.keywords:
            continue
        lines.append(f"### {section.name}")
        for item in section.keywords[:10]:
            lines.append(f"- {item['phrase']} (score: {item['score']})")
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

    global_fragments: list[str] = []
    chapter_corpora: defaultdict[str, list[str]] = defaultdict(list)
    section_corpora: defaultdict[str, list[str]] = defaultdict(list)
    recipe_corpora: defaultdict[str, list[str]] = defaultdict(list)

    files_with_text = 0

    for json_path in json_files:
        try:
            payload = read_json(json_path)
        except json.JSONDecodeError:
            continue

        fragments = extract_text_fragments(payload)
        if not fragments:
            continue

        files_with_text += 1
        document_text = " ".join(fragments)
        global_fragments.extend(fragments)

        rel = to_rel_posix(json_path)
        chapter = chapter_map.get(rel) or infer_section_from_path(rel)

        section = None
        if isinstance(payload, dict):
            raw_section = payload.get("section")
            if isinstance(raw_section, str) and raw_section.strip():
                section = clean_inline_markup(raw_section)
        if not section:
            section = infer_section_from_path(rel)

        chapter_corpora[chapter].append(document_text)
        section_corpora[section].append(document_text)

        if rel.startswith("data/recipes/"):
            recipe_name = choose_recipe_name(payload, json_path.stem.replace("-", " ").title())
            recipe_corpora[recipe_name].append(document_text)

    global_text = " ".join(global_fragments)
    global_keywords = extract_keywords(global_text, top_n=args.top)

    chapter_summaries = summarize_corpora(
        {name: " ".join(parts) for name, parts in chapter_corpora.items()},
        top_n=min(25, args.top),
    )
    section_summaries = summarize_corpora(
        {name: " ".join(parts) for name, parts in section_corpora.items()},
        top_n=min(20, args.top),
    )
    recipe_summaries = summarize_corpora(
        {name: " ".join(parts) for name, parts in recipe_corpora.items()},
        top_n=min(8, args.top),
    )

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

    print(f"Wrote {to_rel_posix(output_json_path) if output_json_path.is_relative_to(ROOT) else output_json_path}")
    print(f"Wrote {to_rel_posix(output_md_path) if output_md_path.is_relative_to(ROOT) else output_md_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
