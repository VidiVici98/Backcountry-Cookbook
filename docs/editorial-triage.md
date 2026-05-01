# Editorial Triage — Backcountry Cookbook

Findings based on the book map. Only sections with meaningful structural or content-development issues are listed. Normal sections that appear complete are not commented on.

---

## Finding 1

**Section:** Make-Ahead Meals → Make-Ahead Philosophy

**Issue type:** Topic appears misplaced / wrong file content

**Why it matters:** `data/content/make-ahead/make-ahead-philosophy.json` contains Solar Cooking content (id: `solar-cooking`, title: "Solar Cooking"). The Make-Ahead chapter therefore opens with Solar Cooking rather than any introduction to make-ahead cooking. The chapter has no actual philosophy or intro section. A reader opening the Make-Ahead chapter gets zero context before landing on dehydration and meal planning content. Meanwhile, Solar Cooking also appears correctly in the Alternative Cooking chapter from `alternative-cooking/solar.json`, so the content is duplicated.

**Related section(s):** Alternative Cooking → Solar Cooking; Make-Ahead chapter intro gap

**Smallest useful fix:** Replace the content in `make-ahead/make-ahead-philosophy.json` with actual Make-Ahead Philosophy content (a brief intro to the why and how of prepping meals before the trip — different from the separate Home Dehydration section). Remove or redirect the manifest entry to prevent duplicating Solar Cooking. Alternatively, if a make-ahead philosophy page doesn't exist yet, the manifest entry needs to point to a new file.

**Confidence:** High

---

## Finding 2

**Section:** Stoveless Cooking → Stoveless Weight Savings (appears twice)

**Issue type:** Concept is repeated without adding new value

**Why it matters:** `data/content/stoveless/stoveless-weight-savings.json` is listed twice in `index.json` under two different titles: "Stoveless Cooking Weight Savings" and "Stoveless Weight Savings Breakdown." The renderer will produce identical content on back-to-back pages with different TOC entries pointing to the same material. This wastes pages and will confuse readers.

**Related section(s):** Stoveless Cooking chapter intro

**Smallest useful fix:** Remove the second index entry for this file. If a separate "breakdown" page was intended, create a distinct JSON file for it.

**Confidence:** High

---

## Finding 3

**Section:** Foundations → Field Cooking Philosophy

**Issue type:** Topic appears misplaced; safety content may be disconnected

**Why it matters:** The second half of `field-philosophy.json` contains a large, distinct bear and critter safety section — approximately 15 content blocks covering bear canisters, bear hang techniques (with image and step-by-step list), critter-specific tables, odor control checklists, cold-soak jar security, and animal-compromised food disposal. This content does not belong in "Field Cooking Philosophy." The philosophy section covers tradeoffs, cook-system alignment, and adaptability. The bear/critter content is food storage and wildlife safety.

The nearest logical home for this content is adjacent to `food-safety.json`, which already covers handwashing, cross-contamination, temperatures, and danger zone — but does not cover bear hangs or animal food security. As currently placed, a reader skimming "Field Cooking Philosophy" may not register the detailed bear safety content, and a reader looking for bear storage guidance has no obvious path to find it.

**Related section(s):** Safe Food Preparation & Handling; Stoveless Cookware (cold-soak odor risk is repeated there)

**Smallest useful fix:** Split the animal/bear content into a separate content file and add it to the manifest after `food-safety.json` in Foundations, or append it to `food-safety.json`. Remove it from `field-philosophy.json` so that page can focus on its stated topic.

**Confidence:** High

---

## Finding 4

**Section:** Camp Kitchens → Fuel, Weight & Efficiency Tradeoffs

**Issue type:** DIY/project content may belong near another DIY/project topic; section may need clearer structure

**Why it matters:** `logistics.json` packs five distinct topics into one very long page: fuel efficiency theory, pot cozy rationale, pot cozy DIY build (with images and step-by-step checklist), windscreen rationale, windscreen DIY build (with images, spec table, and flame behavior table), and fuel efficiency habits. The pot cozy and windscreen are both DIY fabrication projects. The DIY Alcohol Stove project lives in the Backpacking Stoves chapter. A reader looking for DIY gear projects has to find them across two different chapters with no connection between them. The page is also structurally unwieldy — it mixes reading-level content (tradeoff tables) with build-instruction content (checklist + images) without clear section breaks.

**Related section(s):** Backpacking Stoves → DIY Alcohol Stove; Weather & Altitude Considerations (windscreens also referenced there)

**Smallest useful fix:** Add a visible section header or callout at the start of the DIY build content that signals the shift from theory to project. If the book has a DIY cluster intent, add a cross-reference note connecting windscreen/cozy content to the alcohol stove page. A structural split into two pages (fuel theory + DIY builds) would be more maintainable but is a larger change.

**Confidence:** Medium

---

## Finding 5

**Section:** Foundations → Ingredient Sourcing & Storage

**Issue type:** Concept is split across sections in a confusing way; section may need a diagram, table, or callout

**Why it matters:** `ingredients.json` covers three largely separate topics without transitions: (1) sourcing and packaging logistics, (2) dietary restrictions with full comparison tables, and (3) a DIY spice packet project. The page title ("Ingredient Sourcing & Storage") does not signal dietary restriction planning or spice kit DIY. The spice section begins abruptly with an `intro` block mid-page with no section heading bridging from the allergy content above it. Additionally, a `subsection` block type is used near the end ("Using Spices Well") — this type is not listed as supported in the renderer's block system, which may cause a rendering error.

**Related section(s):** Calorie Density & Meal Design (overlaps on protein/fat guidance); Backcountry Meal Planning (also covers calorie tables)

**Smallest useful fix:** Add a clear heading before the dietary restrictions section and before the spice section to signal topic shifts. Check whether `subsection` renders correctly — if not, convert to `section` + `paragraph`. The longer fix is to split dietary restrictions and spice kit content into separate pages, but that's a content development decision.

**Confidence:** Medium

---

## Finding 6

**Section:** Camp Kitchens → Choosing Your Cooking System / Backpacking Stoves → Types of Backpacking Stoves

**Issue type:** Concept is repeated without adding enough new value

**Why it matters:** Both `cook-systems.json` (Camp Kitchens) and `backpacking-stoves.json` (Backpacking Stoves) present a stove-type comparison table with identical category rows (canister, liquid fuel, alcohol, integrated, cold soak/campfire) and similar strengths/limitations framing. The two pages do add some different content — cook-systems is broader (includes cold soak and campfire), while backpacking-stoves focuses on flame-and-fuel stoves — but the reader will encounter nearly the same table twice within the first half of the book. This is the most prominent overlap between chapters and may make both sections feel thin in retrospect.

**Related section(s):** Cook-systems.json (Camp Kitchens); backpacking-stoves.json (Backpacking Stoves)

**Smallest useful fix:** Confirm whether the Camp Kitchens page is meant to be a high-level system-selection overview (all options including stoveless and campfire) while the Backpacking Stoves page is meant to be a deeper technical comparison (stove hardware only). If so, add a brief cross-reference note in each and differentiate scope more clearly. If they have truly redundant intent, merge or remove one.

**Confidence:** Medium

---

## Finding 7

**Section:** Backcountry Meal Planning (Make-Ahead chapter)

**Issue type:** Thin or underdeveloped section; missing practical detail

**Why it matters:** The "Caloric Density Tables" section in `meal-planning.json` contains two tables with identical headers. The first table has only two rows (Beef Jerky and Summer Sausage). The second table is complete with 10 items. This appears to be an incomplete draft table that was never removed. It creates a confusing double-table block with no explanation of why the first table is different.

**Related section(s):** Calorie Density & Meal Design (Foundations)

**Smallest useful fix:** Remove the two-row table. It is clearly a fragment of the complete table below it.

**Confidence:** High

---

## Finding 8

**Section:** Water Safety chapter vs. Safe Food Preparation & Handling (Foundations)

**Issue type:** Section depends on information that may not appear before it; concept is split across sections in a confusing way

**Why it matters:** `food-safety.json` (Foundations, Chapter 1) contains a section titled "Outdoor Water Safety for Cooking" that addresses cold-soak water safety and the need to treat water before cold soaking. It correctly appears before the stoveless recipes. The formal Water Safety chapter (Chapter 8) covers waterborne illness, treatment methods, and field hygiene, but it appears after all cooking chapters — including the Stoveless chapter, which is heavily focused on cold soaking.

A reader following the book sequentially will encounter cold-soak recipes in Chapter 4 with only the brief water safety note in `food-safety.json` as background. The fuller treatment of pathogens, treatment method comparison, and hygiene does not appear until Chapter 8, by which point the reader has already worked through all cold-soak and stove recipes.

**Related section(s):** Safe Food Preparation & Handling (Foundations); Water Treatment Methods (Water Safety); Stoveless Food Selection (cold-soak water note)

**Smallest useful fix:** Add a cross-reference callout in `stoveless-food.json` or the stoveless chapter intro pointing to the Water Safety chapter for treatment method details. Alternatively, add a brief cross-reference in the Foundations water safety section pointing forward to the full Water Safety chapter.

**Confidence:** Medium

---

## Finding 9

**Section:** Advanced & Alternative Cooking Methods → Smoking & Drying

**Issue type:** Safety or caution content may be missing or buried

**Why it matters:** `smoking-drying.json` notes that cold smoking "does not fully cook food—requires prior safety preparation" but does not state what that preparation involves. There are no temperatures, no guidance on how to confirm safe preservation, and no callout about spoilage risks unique to smoking vs. dehydration. The section is shorter than most others in the book and reads more like a category overview than actionable guidance.

**Related section(s):** Home Dehydration (Make-Ahead); Field Dehydration (Alternative Cooking)

**Smallest useful fix:** Add a callout or note explaining what "prior safety preparation" means for cold smoking (e.g., pre-curing with salt, brining, or using only fully dried product). This is the minimum needed to prevent a safety gap in a section that explicitly mentions food safety risk.

**Confidence:** Medium

---

## Finding 10

**Section:** Advanced & Alternative Cooking Methods → Field Dehydration

**Issue type:** Thin or underdeveloped section; topic may need cross-reference

**Why it matters:** `alternative-cooking/dehydration.json` covers sun drying, open-air drying, and DIY dehydrators at a high level, but lists only general principles for each. It does not overlap with or clearly connect to `make-ahead/home-dehydration.json`, which covers the same subject from a pre-trip-preparation angle. A reader wanting to dehydrate food in the field rather than at home has no practical temperatures, times, or food-specific guidance. The "DIY Dehydrators" section says they "can be powered by stove heat or solar exposure" with no details on construction or use.

**Related section(s):** Home Dehydration (Make-Ahead); Smoking & Drying (same chapter)

**Smallest useful fix:** Add a cross-reference note pointing to the Home Dehydration page in the Make-Ahead chapter. If field dehydration is genuinely distinct (i.e., improvised in-field methods), distinguish it explicitly from the home version with at least one concrete example or practical guidance block.

**Confidence:** Medium

---

## Finding 11

**Section:** Campfire Cooking chapter — manifest ordering

**Issue type:** Topic appears misplaced (structural/rendering)

**Why it matters:** In `index.json`, the Campfire Cooking chapter has its `cover` entry before its `chapter-divider` entry. Every other chapter has `chapter-divider` first, then `cover`. This inconsistency may produce a visible rendering difference in the final output (the divider page appearing after the cover rather than before it).

**Related section(s):** All other chapter orderings in the manifest

**Smallest useful fix:** Swap the order of the two entries in `index.json` so the `chapter-divider` appears before the `cover`, matching all other chapters.

**Confidence:** High

---

## Finding 12

**Section:** Backpacking Stoves → DIY Alcohol Stove

**Issue type:** Safety or caution content may be missing or buried

**Why it matters:** The DIY Alcohol Stove section includes a warning that alcohol flames are invisible in daylight, but it does not mention: (a) that alcohol stoves have no shutoff valve — the only way to extinguish is starving the flame or waiting for fuel to run out, (b) what to do if the stove tips and burning alcohol spreads, or (c) spill risk during fueling. For a DIY build used in the field, these are practical safety points that a first-time builder would not know. The fire-restrictions callout at the end is appropriate but does not replace these use-safety notes.

**Related section(s):** Fire Safety & Ethics (Campfire chapter, same concept of fire restrictions)

**Smallest useful fix:** Add a callout or short list covering the no-shutoff characteristic and fueling precautions. These are one or two sentences each, not a major addition.

**Confidence:** Medium

---

*End of triage findings.*
