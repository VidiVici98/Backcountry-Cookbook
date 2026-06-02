# Recto/Verso Placement Audit (Spread-Based)

## Layout Configuration

- includeFrontCoverSpacer: true
- renderFrontCoverSpacer: false

## Cover + Spacer + First 10 Interior Pages

| Page | Rendered Page Index | Physical Page Index | Physical Side | Render Mode |
|---|---:|---:|---|---|
| Cover | 1 | 1 | RIGHT/RECTO | rendered |
| Front Cover Spacer | n/a | 2 | LEFT/VERSO | model-only |
| Copyright | 2 | 3 | RIGHT/RECTO | rendered |
| Preface | 3 | 4 | LEFT/VERSO | rendered |
| How to Use This Book | 4 | 5 | RIGHT/RECTO | rendered |
| About the Author | 5 | 6 | LEFT/VERSO | rendered |
| About the Author | 6 | 7 | RIGHT/RECTO | rendered |
| About the Author | 7 | 8 | LEFT/VERSO | rendered |
| Table of Contents | 8 | 9 | RIGHT/RECTO | rendered |
| Table of Contents | 9 | 10 | LEFT/VERSO | rendered |
| Table of Contents | 10 | 11 | RIGHT/RECTO | rendered |
| page--recto-blank-1 | 11 | 12 | LEFT/VERSO | rendered |

## Verification Summary

- Total recipes checked: 47
- Total dividers checked: 10
- Recipes failing recto requirements: 0
- Dividers failing recto requirements: 0
- Total blank pages inserted: 12
- Remaining failures: 0

## Root Cause Analysis

- incorrectParityOrigin: false
- incorrectRectoDetection: false
- incorrectBlankPageInsertion: true
- coverInteriorOffsetAssumptions: false
- spreadPositionCalculationErrors: false
- legacyModelFailures: 0
- physicalVsLegacyDisagreements: 0
- redundantBlankInsertions: 12

## Recipes

| Title | Rendered Page Index | Physical Page Index | Physical Side | Result |
|---|---:|---:|---|---|
| Dehydrated Soup | 82 | 83 | RIGHT/RECTO | PASS |
| Protein Bars | 84 | 85 | RIGHT/RECTO | PASS |
| Maple Beef Jerky | 86 | 87 | RIGHT/RECTO | PASS |
| DIY Trail Mix | 88 | 89 | RIGHT/RECTO | PASS |
| Pina Colada Energy Balls | 112 | 113 | RIGHT/RECTO | PASS |
| Chia Pudding | 114 | 115 | RIGHT/RECTO | PASS |
| Cold Soak Smoothie | 116 | 117 | RIGHT/RECTO | PASS |
| Pizza Wraps | 118 | 119 | RIGHT/RECTO | PASS |
| Ramen Pad Thai | 120 | 121 | RIGHT/RECTO | PASS |
| Almost Instant Cheesecake | 122 | 123 | RIGHT/RECTO | PASS |
| Bean Burrito | 124 | 125 | RIGHT/RECTO | PASS |
| Ramen Carbonara | 126 | 127 | RIGHT/RECTO | PASS |
| Instant Custard | 128 | 129 | RIGHT/RECTO | PASS |
| Garlic Parmesan Ramen | 130 | 131 | RIGHT/RECTO | PASS |
| Jerky Noodles | 132 | 133 | RIGHT/RECTO | PASS |
| Unstuffed Peppers | 150 | 151 | RIGHT/RECTO | PASS |
| Breakfast Quesadillas | 152 | 153 | RIGHT/RECTO | PASS |
| Cheesy Taco Hashbrowns | 154 | 155 | RIGHT/RECTO | PASS |
| Bacon Bell Pepper Frittata | 156 | 157 | RIGHT/RECTO | PASS |
| Meatloaf | 158 | 159 | RIGHT/RECTO | PASS |
| Cheeseburger Baozi | 160 | 161 | RIGHT/RECTO | PASS |
| One-Pot Thanksgiving | 162 | 163 | RIGHT/RECTO | PASS |
| Red Lentil Sloppy Joes | 164 | 165 | RIGHT/RECTO | PASS |
| Breakfast Rice | 166 | 167 | RIGHT/RECTO | PASS |
| Loaded Trail Grits | 168 | 169 | RIGHT/RECTO | PASS |
| Trail Oatmeal | 170 | 171 | RIGHT/RECTO | PASS |
| Simple Shepherd's Pie | 172 | 173 | RIGHT/RECTO | PASS |
| Hearty Potato Chowder | 174 | 175 | RIGHT/RECTO | PASS |
| Cheddar Chicken Casserole | 176 | 177 | RIGHT/RECTO | PASS |
| Trail Pancakes | 178 | 179 | RIGHT/RECTO | PASS |
| Classic Chili Mac | 180 | 181 | RIGHT/RECTO | PASS |
| Mochi | 182 | 183 | RIGHT/RECTO | PASS |
| Steamed Bread Pudding | 184 | 185 | RIGHT/RECTO | PASS |
| Cinnamon Rolls | 186 | 187 | RIGHT/RECTO | PASS |
| Campsite Dump Cake | 188 | 189 | RIGHT/RECTO | PASS |
| Trail Fudge | 190 | 191 | RIGHT/RECTO | PASS |
| Campfire Baked Muffins | 208 | 209 | RIGHT/RECTO | PASS |
| Campfire Baked Potato | 210 | 211 | RIGHT/RECTO | PASS |
| Stuffed French Toast | 212 | 213 | RIGHT/RECTO | PASS |
| Foil Philly Cheese | 214 | 215 | RIGHT/RECTO | PASS |
| Dutch Baby Pancakes | 216 | 217 | RIGHT/RECTO | PASS |
| Campfire Donut Holes | 218 | 219 | RIGHT/RECTO | PASS |
| Simple Apple Crisp | 220 | 221 | RIGHT/RECTO | PASS |
| Dutch Oven Lasagna | 222 | 223 | RIGHT/RECTO | PASS |
| Trail Flatbread | 224 | 225 | RIGHT/RECTO | PASS |
| Campfire Calzone | 226 | 227 | RIGHT/RECTO | PASS |
| Chicken Pot Pie | 228 | 229 | RIGHT/RECTO | PASS |

## Dividers

| Title | Rendered Page Index | Physical Page Index | Physical Side | Result |
|---|---:|---:|---|---|
| Foundations of Backcountry Cooking | 12 | 13 | RIGHT/RECTO | PASS |
| Camp Kitchens | 46 | 47 | RIGHT/RECTO | PASS |
| Make-Ahead Meals | 64 | 65 | RIGHT/RECTO | PASS |
| Stoveless Cooking | 90 | 91 | RIGHT/RECTO | PASS |
| Backpacking Stoves | 134 | 135 | RIGHT/RECTO | PASS |
| Campfire Cooking | 192 | 193 | RIGHT/RECTO | PASS |
| Advanced & Alternative Cooking Methods | 230 | 231 | RIGHT/RECTO | PASS |
| Water Safety | 240 | 241 | RIGHT/RECTO | PASS |
| Appendix | 248 | 249 | RIGHT/RECTO | PASS |
| Untitled | 258 | 259 | RIGHT/RECTO | PASS |