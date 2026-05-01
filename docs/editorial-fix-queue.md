# Editorial Fix Queue

Actionable items from the triage, grouped by priority. Each item references the full triage finding number.

---

## High Priority

These are structural errors or content-correctness problems visible to any reader.

---

**H1 — Wrong content in Make-Ahead Philosophy (Finding 1)**
`data/content/make-ahead/make-ahead-philosophy.json` contains Solar Cooking content, not a Make-Ahead Philosophy section. The Make-Ahead chapter opens with a completely unrelated topic.
- Replace file content with an actual Make-Ahead Philosophy section.
- Verify `alternative-cooking/solar.json` is the correct solar file and the manifest entry for it is right.
- The Make-Ahead chapter currently has no framing intro — this is the only place for it.

---

**H2 — Stoveless Weight Savings rendered twice (Finding 2)**
`data/content/stoveless/stoveless-weight-savings.json` is listed twice in `index.json`. Same content appears on two consecutive pages.
- Remove the second manifest entry (the one titled "Stoveless Weight Savings Breakdown").
- If a separate breakdown page was intended, create a new file for it.

---

**H3 — Duplicate/incomplete calorie table in Meal Planning (Finding 7)**
`meal-planning.json` has a two-row table (Beef Jerky, Summer Sausage) immediately before a complete 10-row table with the same headers.
- Delete the two-row table. It is an unfinished fragment.

---

**H4 — Campfire chapter cover/divider order reversed (Finding 11)**
In `index.json`, the Campfire chapter has `cover` before `chapter-divider`. All other chapters are `chapter-divider` → `cover`.
- Swap the two entries in the manifest.

---

## Medium Priority

These are content placement and development problems that affect reader comprehension but do not break the book.

---

**M1 — Bear/critter safety appended to wrong page (Finding 3)**
The back half of `field-philosophy.json` is a detailed bear/wildlife food storage section (bear hangs, animal tables, odor control, cold-soak odor, compromised food disposal). It is misplaced inside "Field Cooking Philosophy."
- Move or split this content into a dedicated section adjacent to `food-safety.json`.
- Update the manifest to add the new section in the right location.
- This also removes a structural imbalance where `field-philosophy.json` is much longer than its stated purpose requires.

---

**M2 — Ingredient Sourcing & Storage covers three unrelated topics (Finding 5)**
`ingredients.json` runs from sourcing logistics → dietary restrictions → spice kit DIY with no transitions. A `subsection` block near the end may not render.
- Add section-level heading before the dietary restrictions block and before the spice section to signal topic shifts.
- Check whether the `subsection` block at "Using Spices Well" renders. If not, convert to `section` + `paragraph`.
- Splitting into separate pages is optional but would improve findability.

---

**M3 — Cook systems overview overlaps with Backpacking Stoves overview (Finding 6)**
`cook-systems.json` (Camp Kitchens) and `backpacking-stoves.json` (Backpacking Stoves) both present nearly identical stove-type comparison tables.
- Clarify scope: Camp Kitchens version should cover all system types (stoveless, campfire, stove) as a trip-planning decision framework. Backpacking Stoves version should focus on stove hardware comparison.
- Add a short cross-reference sentence in one or both pages.

---

**M4 — Water Safety chapter appears after all cold-soak content (Finding 8)**
The full Water Safety chapter (pathogens, treatment methods, hygiene) is in Chapter 8, after all stoveless cold-soak recipes and content in Chapter 4. The only earlier water safety content is a brief section in `food-safety.json`.
- Add a cross-reference callout in `stoveless-food.json` pointing to the Water Safety chapter for treatment method details.
- Consider adding a matching forward reference in the `food-safety.json` water section.

---

**M5 — Alcohol stove safety is incomplete for a DIY build (Finding 12)**
`make-alcohol-stove.json` warns about flame invisibility but omits that there is no shutoff valve, and gives no guidance on fueling precautions or spill risk.
- Add a short callout covering: no valve to shut off the stove, allow fuel to exhaust or smother safely, avoid fueling a warm stove.

---

**M6 — Smoking & Drying mentions safety risk without explaining it (Finding 9)**
Cold smoking "does not fully cook food—requires prior safety preparation" with no explanation of what that means.
- Add one callout or short list stating the preparation needed (e.g., salt cure or full brine before cold smoking) and the spoilage risk if skipped.

---

## Low Priority

These are improvements worth noting but unlikely to confuse most readers.

---

**L1 — DIY projects split across chapters without cross-reference (Finding 4)**
Pot cozy DIY and windscreen DIY are in Camp Kitchens (`logistics.json`). Alcohol stove DIY is in Backpacking Stoves. No cross-references connect them.
- Add a note in the DIY Alcohol Stove section pointing to the windscreen and cozy content in Camp Kitchens.
- Optionally add section headers in `logistics.json` to signal the shift from theory to DIY build instructions.

---

**L2 — Field Dehydration section is thin and disconnected (Finding 10)**
`alternative-cooking/dehydration.json` covers field dehydration methods at a high level with no practical detail and no link to the Home Dehydration section in Make-Ahead.
- Add a cross-reference callout pointing to Home Dehydration.
- If field dehydration (improvised in-field) is meaningfully different from home dehydration, add one concrete example or practical note to distinguish them.

---

**L3 — Meal Planning page appears in Make-Ahead chapter but belongs conceptually in Foundations**
`meal-planning.json` has section metadata of "Foundations" but is placed in Chapter 3 (Make-Ahead). The calorie planning and trip structure content it covers would naturally precede cook system selection.
- Low-urgency placement note. Confirm whether this placement is intentional (making meal planning part of the "plan ahead" chapter) or an oversight.

---

*End of fix queue.*
