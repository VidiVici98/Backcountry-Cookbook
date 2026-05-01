# Backcountry Cookbook — Book Map

Rough outline of the full book as defined by `data/index.json`. Non-recipe sections include a one-sentence purpose and concept tags. Recipe pages are marked as such.

---

## Front Matter

| Entry | Type | Purpose |
|---|---|---|
| Front Cover | cover | Title page |
| Table of Contents (Page 1) | toc | — |
| Table of Contents (Page 2) | toc | — |

---

## Chapter 1 — Foundations

**Cover:** Foundations chapter art

### Preface
**Purpose:** Sets reader expectations for how the book works — recipes as systems, not just instructions.
**Tags:** philosophy, recipe-system, field-variables, calorie, fuel, water
**Headings:** Why This Book Exists · Recipes as Systems · The Real Backcountry Variables · What Makes a Good Trail Meal · How to Read the Numbers · Why the Continuation Pages Matter

---

### How to Use This Book
**Purpose:** Orients the reader to use the book as a field reference alongside recipes, not just a recipe list.
**Tags:** navigation, field-reference, troubleshooting
**Headings:** Start With the Recipe, Then Read the System · Use the Book Like a Working Manual

---

### Field Cooking Philosophy
**Purpose:** Explains the core tradeoffs in backcountry cooking strategy, then (in the same page) contains an extensive wildlife food storage and bear safety section.
**Tags:** philosophy, tradeoffs, cook-system-alignment, efficiency, morale, bear-safety, animal-food-storage, bear-hang, odor-control, cold-soak-odor
**Headings:** The Core Tradeoffs · Cook System Alignment · Efficiency vs. Experience · Adaptability · Bear / Critter Safety vs Human Food Safety · What Counts as Food to Animals · Bear Bags, Canisters, and Odor-Resistant Sacks · Cooking Away From Camp · Bear Hang Basics · Small Critters Matter Too · Odor Control and Clean Camp Habits · Cold-Soak and Snack Systems · When Food Is Compromised by Animals

> ⚠️ Note: The bear/critter safety content occupies the back half of this page and is a separate topic bolted onto the Field Cooking Philosophy file.

---

### Safe Food Preparation & Handling
**Purpose:** Covers the full range of outdoor food safety — handwashing, cross-contamination, cook temperatures, the danger zone, coolers, cold-soak safety, and high-risk people.
**Tags:** food-safety, handwashing, cross-contamination, cook-temperature, danger-zone, cooler, cold-soak, leftovers, dishwashing
**Dependencies:** Should precede any recipe sections that use raw meat
**Headings:** The Four Rules That Matter Most · Foodborne Illness: What You're Trying to Prevent · Handwashing in the Field · Cross-Contamination Control · Cook Temperatures · Holding Temps and the Danger Zone · Coolers and Perishable Foods · Outdoor Water Safety for Cooking · Raw Meat Outdoors · Eggs, Dairy, and Soft Foods · Leftovers and Batch Cooking · Dishwashing Without a Sink · No-Cook and Cold-Soak Safety · High-Risk People · A Simple Camp Food Safety Flow

---

### Calorie Density & Meal Design
**Purpose:** Teaches calorie-per-gram thinking and efficient meal composition.
**Tags:** calorie-density, meal-design, fat, protein, carbs, energy-timing, food-weight
**Headings:** What High-Calorie Density Means · Designing Efficient Meals · Energy Timing · Practical Optimization

---

### Ingredient Sourcing & Storage
**Purpose:** Covers sourcing, shelf life, moisture control, packaging, dietary restrictions, nutritional substitutions, and spice kit construction.
**Tags:** sourcing, shelf-life, moisture, packaging, dietary-restrictions, allergens, vegetarian, vegan, gluten-free, dairy-free, spice-packets, DIY
**Headings:** Sourcing for the Field · Shelf Life Considerations · Moisture & Contamination Control · Packaging Strategies · Practical Storage Tips · Dietary Restrictions on Trail · Nutrition and Weight Tradeoffs · Allergy Food Safety · Vegetarian and Vegan Trail Proteins · Gluten-Free and Wheat-Free Swaps · Dairy-Free Alternatives · Low-Sodium, High-Calorie, and Other Nuances · DIY Spice Packets · What Spices to Carry · Single Spices vs Blends · Moisture and Clumping · Using Spices Well

> ⚠️ Note: This file blends three distinct topics — ingredient logistics, dietary restriction planning, and a DIY spice kit project — with no clear transitions. The "subsection" block used near the end is not a supported renderer type.

---

## Chapter 2 — Camp Kitchens

**Cover:** Camp Kitchens chapter art

### Choosing Your Cooking System
**Purpose:** Overview of primary cook system options and how to match them to trip type.
**Tags:** cook-system, stove-types, canister, alcohol, liquid-fuel, integrated, cold-soak, campfire, decision-factors
**Headings:** Primary System Options · Key Decision Factors · System Tradeoffs · Matching System to Trip Type · Practical Selection Tips

> ⚠️ Note: File section metadata reads "Backpacking Stoves" but the page lives in the Camp Kitchens chapter. Content overlaps with the Backpacking Stove Overview page later in the book.

---

### Fuel, Weight & Efficiency Tradeoffs
**Purpose:** Explains efficiency vs. capability tradeoffs, then includes full DIY construction guides for a pot cozy and a windscreen.
**Tags:** fuel, weight, efficiency, boil-only, simmering, frying, pot-cozy, DIY, windscreen, canister, alcohol, flame-control
**Headings:** Core Tradeoff Categories · Fuel Efficiency vs Capability · Save Fuel With An Insulated Pot Cozy · How to Use a Cozy · Best Insulative Materials · Making Your Own Pot Cozy · Best Meals for Cozy Cooking · Backpacking Stove Windscreens · Why Windscreens Save Fuel · Safe Clearance and Airflow · Making a Basic Foil Windscreen · Using a Windscreen Correctly · Stove Type Matters · Fuel Efficiency Habits · System Weight vs Total Carry Weight · When to Prioritize Each Approach

> ⚠️ Note: This is a very long, multi-topic page. It bundles abstract tradeoff discussion with two separate DIY build projects (cozy + windscreen). The DIY content is separated from the DIY Alcohol Stove page, which appears in the Backpacking Stoves chapter.

---

### Weather & Altitude Considerations
**Purpose:** Describes how cold, wind, and altitude affect cooking performance and fuel consumption.
**Tags:** weather, altitude, cold, wind, fuel-efficiency, boil-point, water-access, snow-melt
**Dependencies:** References windscreen use (covered in previous page) and fuel margin (partially covered in fuel/weight page)
**Headings:** Cold Weather Impacts · Wind Effects on Cooking · Altitude Considerations · Water Availability Challenges · Adjustment Strategies

---

## Chapter 3 — Make-Ahead Meals

**Cover:** Make-Ahead Meals chapter art

### Make-Ahead Philosophy *(file mismatch)*
**Purpose as listed:** Should introduce the philosophy of cooking and prepping meals before a trip.
**Actual file content:** `data/content/make-ahead/make-ahead-philosophy.json` contains Solar Cooking content (id: "solar-cooking"). The chapter opens with Solar Cooking rather than a Make-Ahead Philosophy section.
**Tags:** *(should be: make-ahead, pre-trip-prep, dehydration, meal-systems)*
**See also:** `alternative-cooking/solar.json` — this file appears to be an exact duplicate.

> ⚠️ Critical: This is a content/file mismatch. The Make-Ahead chapter has no philosophy section; it opens with Solar Cooking.

---

### Home Dehydration
**Purpose:** Overview of home dehydration methods and how to design dehydrated components as modular meal parts.
**Tags:** home-dehydration, dehydrator, rehydration, shelf-life, lean-protein, cooked-grains, fat-content
**Headings:** Purpose of Dehydration · What Works Well for Dehydration · Dehydration Methods · Rehydration Behavior · System Integration

---

### Backcountry Meal Planning *(listed under Make-Ahead; file section says Foundations)*
**Purpose:** Ties together calorie targets, daily structure, weight planning, and field execution.
**Tags:** meal-planning, calories, trip-duration, daily-structure, snacks, backup-food, weight
**Dependencies:** Builds on calorie density (Foundations) and cook system choice (Camp Kitchens)
**Headings:** Core Planning Factors · Daily Meal Structure · Weight & Efficiency Balance · Caloric Density Tables · Flexibility & Adaptation · Execution Strategy

> ⚠️ Note: The caloric density tables section contains a clearly incomplete first table (only 2 rows: Beef Jerky and Summer Sausage) immediately before a complete 10-item table with the same headers.

---

### Planning For Fuel & Water Usage
**Purpose:** Connects fuel and water as linked planning resources and explains how terrain drives meal strategy.
**Tags:** fuel-planning, water-planning, fuel-water-linked, desert, alpine, batch-cooking
**Headings:** Core Philosophy · Fuel Planning Principles · Water Planning Principles

---

### Make-Ahead Recipes
- *RECIPE:* Dehydrated Soup
- *RECIPE:* Protein Bars
- *RECIPE:* Maple Beef Jerky
- *RECIPE:* DIY Trail Mix (GORP)

---

## Chapter 4 — Stoveless Cooking

**Cover:** Stoveless Cooking chapter art (sidebar style)

### Stoveless Weight Savings *(listed twice in index.json)*
**Purpose:** Detailed math of stoveless vs. stove system weight tradeoffs, including fuel use per meal and water weight offsets.
**Tags:** stoveless, weight, fuel-math, canister, alcohol, water-weight, calorie-density, break-even
**Headings:** The Weight You Actually Remove · Fuel Use Per Meal · What Changes Fuel Use · Canister Math · Alcohol Fuel Math · Water Weight Can Erase Stove Savings · Break-Even Thinking · Food Weight and Calorie Density · The Real Question

> ⚠️ Critical: This page appears twice in the manifest under different titles ("Stoveless Cooking Weight Savings" and "Stoveless Weight Savings Breakdown"), causing the same content to render twice.

---

### Stoveless Cookware Options
**Purpose:** Covers cold-soak containers, bag vs. jar tradeoffs, sizing, mixing technique, and cleanup without hot water.
**Tags:** stoveless, cold-soak, containers, jar, bag, sealing, odor, cleanup, water-measurement
**Headings:** What Stoveless Gear Actually Needs to Do · Cold Soak Jars · Bags for Rehydration · Jar vs Bag Decision · Sizing for Expansion · Shaking, Stirring, and Mixing · Carry Position While Soaking · Utensils and Small Tools · Measuring Water Without a Cup · Cleanup Without Hot Water · Odor and Food Storage · A Minimal Stoveless Kit

---

### Stoveless Food Selection
**Purpose:** Lists calorie-dense no-cook and cold-soak foods with ratios, timing, and troubleshooting for cold hydration.
**Tags:** stoveless, cold-soak, calorie-density, rehydration-ratios, food-selection, soaking-technique
**Headings:** No-Cook and Cold-Soak Foods · Cold-Soak Staples · Calorie Density: Why Some Stoveless Meals Fail · Rehydration Ratios and Technique · Cold-Soak Technique That Actually Works

> ⚠️ Note: File starts directly with a `section` block, not an `intro` block — minor inconsistency with all other content pages.

---

### Stoveless Recipes
- *RECIPE:* Pina Colada Energy Balls
- *RECIPE:* Chia Pudding
- *RECIPE:* Cold Soak Smoothie
- *RECIPE:* Pizza Wraps
- *RECIPE:* Ramen Pad Thai
- *RECIPE:* Almost Instant Cheesecake
- *RECIPE:* Bean Burrito
- *RECIPE:* Ramen Carbonara
- *RECIPE:* Instant Custard
- *RECIPE:* Garlic Parmesan Ramen
- *RECIPE:* Jerky Noodles

---

## Chapter 5 — Backpacking Stoves

**Cover:** Backpacking Stoves chapter art

### Types of Backpacking Stoves
**Purpose:** Overview of stove types, selection factors, and boil-vs-cook capability.
**Tags:** stove-types, canister, liquid-fuel, alcohol, integrated, solid-fuel, boil, simmer, wind, fuel-availability
**Dependencies:** Companion to Choosing Your Cooking System (Camp Kitchens)
**Headings:** Core Stove Types · Key Factors to Consider · Boil vs. Cook · [checklist]

---

### DIY Alcohol Stove
**Purpose:** Step-by-step guide to building a pressurized soda-can alcohol stove.
**Tags:** alcohol-stove, DIY, ultralight, fuel-type, denatured-alcohol, HEET, fire-safety, flame-visibility
**Dependencies:** Companion to windscreen content in logistics.json (Camp Kitchens)
**Headings:** Why Use an Alcohol Stove · How It Works · Build Process Overview · Fuel and Performance

---

### Boil-Only Cooking
**Purpose:** Establishes boil-only as the efficient backbone of backcountry cooking and describes the basic method.
**Tags:** boil-only, fuel-efficiency, rehydration, dehydrated-meals, cozy, instant-foods
**Headings:** Why It Works · Common Boil-Only Foods · Basic Method · Fuel Efficiency / Limitations

> ⚠️ Note: File is missing top-level `type` and `section` metadata fields present in most other content files.

---

### Simmer Cooking Techniques
**Purpose:** Explains when and how to use controlled simmering, fuel impact, and common mistakes.
**Tags:** simmer, flame-control, fuel-cost, sauces, texture, one-pot
**Headings:** What Simmering Actually Does · When to Use It · Basic Simmer Method · Fuel Impact / Skill Requirement · Common Mistakes

> ⚠️ Note: File is missing top-level `type` and `section` metadata fields.

---

### Pan Frying & Searing
**Purpose:** Describes pan frying technique, when it adds value, fuel cost, and common mistakes.
**Tags:** pan-fry, browning, texture, oil, heat-control, fuel-cost, cookware
**Headings:** What Frying Adds · When to Use It · Basic Frying Method · Gear Considerations / Fuel Impact · Common Mistakes

---

### Backpacking Stove Recipes
- *RECIPE:* Unstuffed Peppers
- *RECIPE:* Breakfast Quesadillas
- *RECIPE:* Cheesy Taco Hashbrowns
- *RECIPE:* Bacon Bell Pepper Frittata
- *RECIPE:* Meatloaf
- *RECIPE:* Cheeseburger Baozi
- *RECIPE:* One-Pot Thanksgiving
- *RECIPE:* Red Lentil Sloppy Joes
- *RECIPE:* Breakfast Rice
- *RECIPE:* Loaded Trail Grits
- *RECIPE:* Trail Oatmeal
- *RECIPE:* Simple Shepherd's Pie
- *RECIPE:* Hearty Potato Chowder
- *RECIPE:* Cheddar Chicken Casserole
- *RECIPE:* Trail Pancakes
- *RECIPE:* Classic Chili Mac
- *RECIPE:* Mochi
- *RECIPE:* Steamed Bread Pudding
- *RECIPE:* Cinnamon Rolls
- *RECIPE:* Campsite Dump Cake
- *RECIPE:* Trail Fudge

---

## Chapter 6 — Campfire Cooking

> ⚠️ Note: In index.json, the cover entry appears *before* the chapter-divider entry — reversed compared to every other chapter.

**Cover:** Campfire Cooking chapter art

### Fire Safety & Ethics
**Purpose:** Covers fire regulations, Leave No Trace fire principles, active safety protocols, and ethical mindset.
**Tags:** fire-safety, regulations, LNT, ethics, wind, extinguishment
**Headings:** Fire Regulations & Local Restrictions · Leave No Trace Principles · Fire Safety Protocols · Ethical Cooking Mindset

---

### Mastering Fire Building
**Purpose:** Explains the materials progression (tinder → kindling → fuel), fire structures for different cooking goals, and heat management.
**Tags:** fire-building, tinder, kindling, fuel-wood, teepee, log-cabin, dakota-fire-hole, coal-bed, heat-management
**Headings:** Fire Building Fundamentals · Material Selection · Fire Structures for Cooking · Heat Management

---

### Cooking Over Coals
**Purpose:** Explains why coals are better than flame for cooking, how to build a coal bed, and how to control heat through spacing and distance.
**Tags:** coal-cooking, heat-control, coal-bed, grates, skewers, dutch-oven, hardwood
**Headings:** Why Coals Work Better Than Flame · Building a Cooking-Grade Coal Bed · Heat Control Techniques · Cooking Equipment Over Coals · Common Mistakes

---

### Dutch Ovens & Fire Baking
**Purpose:** Covers Dutch oven physics, top/bottom heat balance, coal placement strategy, and common applications.
**Tags:** dutch-oven, cast-iron, baking, braising, coal-placement, fire-baking, one-pot
**Headings:** Why Dutch Ovens Work · Heat Management Principles · Common Dutch Oven Applications · Coal Placement Strategy

---

### Campfire Recipes
- *RECIPE:* Campfire Baked Muffins
- *RECIPE:* Campfire Baked Potato
- *RECIPE:* Stuffed French Toast
- *RECIPE:* Foil Philly Cheese
- *RECIPE:* Dutch Baby Pancakes
- *RECIPE:* Campfire Donut Holes
- *RECIPE:* Simple Apple Crisp
- *RECIPE:* Dutch Oven Lasagna
- *RECIPE:* Trail Flatbread
- *RECIPE:* Campfire Calzone
- *RECIPE:* Chicken Pot Pie

---

## Chapter 7 — Advanced & Alternative Cooking Methods

**Cover:** Advanced & Alternative chapter art
*(No recipes in this chapter)*

### Smoking & Drying
**Purpose:** Overview of cold and hot smoking techniques and how they combine with drying for field food preservation.
**Tags:** smoking, drying, preservation, cold-smoking, hot-smoking, fish, jerky, shelf-life
**Headings:** Why Smoke and Dry Food · Cold Smoking · Hot Smoking · Field Drying Integration

---

### Solar Cooking
**Purpose:** Describes solar cooker principles, advantages, and limitations as a supplemental fuel-free method.
**Tags:** solar-cooking, passive-cooking, fuel-free, weather-dependent, supplemental
**Headings:** How Solar Cooking Works · Advantages · Limitations · Field Use Considerations

> ⚠️ Note: This content also appears in `make-ahead/make-ahead-philosophy.json` (duplicate file). That file renders in the Make-Ahead chapter as "Make-Ahead Philosophy."

---

### Field Dehydration
**Purpose:** Covers field-usable dehydration methods — sun drying, open-air drying, and improvised dehydrators.
**Tags:** field-dehydration, sun-drying, open-air-drying, DIY-dehydrator, moisture-removal
**Headings:** Why Dehydrate Food · Sun Drying · Open-Air Drying · DIY Dehydrators

---

### Sprouts & Microgreens
**Purpose:** Introduces sprouting seeds as a way to add fresh, living food to a long-duration backcountry diet.
**Tags:** sprouts, microgreens, fresh-food, nutrition, long-duration, water-quality, mold-risk
**Headings:** Why Grow Fresh Greens · Basic Sprouting Method · Field Considerations

---

## Chapter 8 — Water Safety

**Cover:** Water Safety chapter art (sidebar style)

### Understanding Waterborne Illnesses
**Purpose:** Lists common pathogens, symptoms, and prevention checklist.
**Tags:** water-safety, waterborne-illness, giardia, cryptosporidium, e-coli, norovirus, prevention
**Headings:** Common Waterborne Pathogens · Symptoms of Infection · Prevention Methods

---

### Water Treatment Methods
**Purpose:** Compares boiling, filtration, UV, and chemical treatment methods with tradeoffs for each.
**Tags:** water-treatment, boiling, filtration, UV, chemical-purification, chlorine-dioxide, iodine
**Headings:** Boiling · Filtration · UV Treatment · Chemical Purification

---

### Field Hygiene & Sanitation
**Purpose:** Covers hand hygiene, food storage, cooking area sanitation, and waste disposal in the field.
**Tags:** hygiene, handwashing, food-storage, cooking-area, waste-disposal, LNT
**Headings:** Hand Hygiene · Food Storage · Cooking Area Sanitation · Waste Disposal

---

## Chapter 9 — Appendix

**Cover:** Appendix chapter art

### Reference Guide
*(Rendered by the system as a reference type entry — content not in a separate JSON file)*

---

*End of book map.*
