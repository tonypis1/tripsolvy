# Now eval, 2026-12-10

- Cases: 30, models: claude-opus-5-5, claude-haiku-5-5
- Estimated cost of a full real run: €1.1200 (claude-opus-5-5 €1.0926, claude-haiku-5-5 €0.0273)

## Summary

| Model | Score | Pass | Errors | Cost / call | Cost / 100 requests | Total cost | p50 latency | p95 latency |
|---|---|---|---|---|---|---|---|---|
| claude-opus-5-5 | 148/150 | 30/30 | 0 | €0.0111 | €1.11 | €0.3338 | 5004 ms | 6175 ms |
| claude-haiku-5-5 | 146/150 | 30/30 | 0 | €0.0003 | €0.03 | €0.0101 | 3033 ms | 6120 ms |

## Cases

### claude-opus-5-5

| Case | Points | Pass | Cost | Latency | Notes |
|---|---|---|---|---|---|
| rome-lunch-family-stroller-rain | 5/5 | yes | €0.0209 | 6872 ms |  |
| rome-aperitivo-friends-budget | 5/5 | yes | €0.0111 | 4477 ms |  |
| rome-see-couple-closing | 5/5 | yes | €0.0117 | 5165 ms |  |
| rome-late-evening-solo | 5/5 | yes | €0.0117 | 5342 ms |  |
| rome-surprise-slow-morning | 5/5 | yes | €0.0102 | 5140 ms |  |
| rome-family-kids-afternoon | 5/5 | yes | €0.0114 | 5259 ms |  |
| paris-rain-museum-couple | 5/5 | yes | €0.0095 | 4228 ms |  |
| paris-cheap-lunch-solo | 5/5 | yes | €0.0098 | 4180 ms |  |
| paris-family-stroller-lunch | 5/5 | yes | €0.0108 | 4952 ms |  |
| paris-late-drink-friends | 5/5 | yes | €0.0119 | 5818 ms |  |
| paris-slow-see-morning | 5/5 | yes | €0.0107 | 5004 ms |  |
| paris-surprise-rain-budget | 5/5 | yes | €0.0129 | 6127 ms |  |
| barcelona-tapas-friends-evening | 4/5 | yes | €0.0095 | 4453 ms | plan B osm:node:1304 not acceptable |
| barcelona-family-kids-see | 5/5 | yes | €0.0112 | 4984 ms |  |
| barcelona-rain-drink-solo | 5/5 | yes | €0.0108 | 4759 ms |  |
| barcelona-budget-lunch-couple | 5/5 | yes | €0.0095 | 4453 ms |  |
| barcelona-closing-see-slow | 5/5 | yes | €0.0113 | 4495 ms |  |
| barcelona-surprise-late-couple | 5/5 | yes | €0.0113 | 5432 ms |  |
| lisbon-pastry-morning-family-stroller | 5/5 | yes | €0.0090 | 4238 ms |  |
| lisbon-dinner-couple-evening | 5/5 | yes | €0.0107 | 4957 ms |  |
| lisbon-rain-see-solo | 5/5 | yes | €0.0113 | 5118 ms |  |
| lisbon-budget-drink-friends | 5/5 | yes | €0.0114 | 5648 ms |  |
| lisbon-closing-eat-solo-late | 5/5 | yes | €0.0109 | 5454 ms |  |
| lisbon-surprise-slow-afternoon | 5/5 | yes | €0.0109 | 5289 ms |  |
| amsterdam-rain-cafe-couple | 5/5 | yes | €0.0101 | 4678 ms |  |
| amsterdam-family-stroller-see | 5/5 | yes | €0.0096 | 4132 ms |  |
| amsterdam-budget-eat-solo | 5/5 | yes | €0.0090 | 3625 ms |  |
| amsterdam-closing-see-couple | 4/5 | yes | €0.0123 | 6175 ms | reason misses the key constraint (closing_time) |
| amsterdam-late-drink-friends | 5/5 | yes | €0.0105 | 5243 ms |  |
| amsterdam-surprise-family-kids | 5/5 | yes | €0.0119 | 5659 ms |  |

### claude-haiku-5-5

| Case | Points | Pass | Cost | Latency | Notes |
|---|---|---|---|---|---|
| rome-lunch-family-stroller-rain | 5/5 | yes | €0.0005 | 2595 ms |  |
| rome-aperitivo-friends-budget | 4/5 | yes | €0.0002 | 2775 ms | reason misses the key constraint (budget) |
| rome-see-couple-closing | 5/5 | yes | €0.0003 | 3413 ms |  |
| rome-late-evening-solo | 4/5 | yes | €0.0002 | 2513 ms | reason language en, expected it |
| rome-surprise-slow-morning | 5/5 | yes | €0.0006 | 5071 ms |  |
| rome-family-kids-afternoon | 5/5 | yes | €0.0004 | 3488 ms |  |
| paris-rain-museum-couple | 5/5 | yes | €0.0002 | 2565 ms |  |
| paris-cheap-lunch-solo | 5/5 | yes | €0.0002 | 2110 ms |  |
| paris-family-stroller-lunch | 5/5 | yes | €0.0002 | 3175 ms |  |
| paris-late-drink-friends | 5/5 | yes | €0.0002 | 2649 ms |  |
| paris-slow-see-morning | 5/5 | yes | €0.0002 | 1903 ms |  |
| paris-surprise-rain-budget | 5/5 | yes | €0.0002 | 2212 ms |  |
| barcelona-tapas-friends-evening | 5/5 | yes | €0.0002 | 3293 ms |  |
| barcelona-family-kids-see | 5/5 | yes | €0.0003 | 3315 ms |  |
| barcelona-rain-drink-solo | 5/5 | yes | €0.0003 | 2520 ms |  |
| barcelona-budget-lunch-couple | 5/5 | yes | €0.0004 | 4436 ms |  |
| barcelona-closing-see-slow | 4/5 | yes | €0.0005 | 4861 ms | reason misses the key constraint (closing_time) |
| barcelona-surprise-late-couple | 5/5 | yes | €0.0003 | 3033 ms |  |
| lisbon-pastry-morning-family-stroller | 5/5 | yes | €0.0002 | 2317 ms |  |
| lisbon-dinner-couple-evening | 5/5 | yes | €0.0003 | 2463 ms |  |
| lisbon-rain-see-solo | 5/5 | yes | €0.0005 | 4429 ms |  |
| lisbon-budget-drink-friends | 5/5 | yes | €0.0004 | 4814 ms |  |
| lisbon-closing-eat-solo-late | 4/5 | yes | €0.0005 | 6404 ms | plan B osm:node:2301 not acceptable |
| lisbon-surprise-slow-afternoon | 5/5 | yes | €0.0003 | 2444 ms |  |
| amsterdam-rain-cafe-couple | 5/5 | yes | €0.0005 | 5025 ms |  |
| amsterdam-family-stroller-see | 5/5 | yes | €0.0007 | 6120 ms |  |
| amsterdam-budget-eat-solo | 5/5 | yes | €0.0002 | 2682 ms |  |
| amsterdam-closing-see-couple | 5/5 | yes | €0.0003 | 2929 ms |  |
| amsterdam-late-drink-friends | 5/5 | yes | €0.0005 | 5350 ms |  |
| amsterdam-surprise-family-kids | 5/5 | yes | €0.0003 | 3908 ms |  |
