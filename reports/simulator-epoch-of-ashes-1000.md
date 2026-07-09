# Simulator Report — 灰燼紀元（Epoch of Ashes）

**Instance:** `epoch-of-ashes`  
**Runs:** 1000  
**Base seed:** 42  
**Generated:** 2026-07-09T11:37:43.415Z  

## 1. Event Trigger Rates

| Event ID | Name | Type | Trigger Rate | Status |
|----------|------|------|-------------|--------|
| E01 | seed | 89.4% | ok |
| E02 | seed | 96.5% | ok |
| E03 | seed | 89.9% | ok |
| E04 | reactive | 15.6% | ok |
| E05 | reactive | 63.4% | ok |
| E06 | reactive | 42.9% | ok |
| E07 | reactive | 39.8% | ok |
| E08 | compound | 3.0% | rare |
| E09 | compound | 3.3% | rare |
| E10 | compound | 12.7% | ok |

## 2. Ending Reachability

| Ending ID | Name | Reach Rate | Status |
|-----------|------|-----------|--------|
| (none/maxCycle) | — | 9.7% | — |
| bankruptcy | 財政崩潰 | 0.7% | ok |
| defenseless | 無防之地 | 0.1% | ok |
| iron_order | 鐵律 | 0.7% | ok |
| reform_achieved | 改革者 | 83.8% | ok |
| revolution | 民變 | 5.0% | ok |

## 3. Resource Death-Spiral Rate

> Definition: game ended via resource collapse ending **before cycle 17** (i.e., 3+ cycles early).

| Metric | Value |
|--------|-------|
| Death-spiral count | 43 / 1000 |
| Death-spiral rate | **4.30%** |
| Threshold | 5.00% |
| Status | PASS ✓ |

## 4. Tension Curve Distribution

| Metric | Value |
|--------|-------|
| Consecutive-3-high occurrences | 820 total across all runs |
| Avg occurrences per game | 0.820 |
| Games with ≥1 triple-high | 82.00% of runs |

## 5. Average Active Flags & Timers (end-of-game snapshot)

| Metric | Value |
|--------|-------|
| Avg active flags at game end | 2.46 |
| Avg active timers at game end | 0.12 |

## Summary

**Result: PASS ✓**

All §8.2 checks passed:
- No unreachable endings
- Death-spiral rate 4.30% ≤ 5%

---

## Appendix: Fixture Corrections (data layer only — engine/docs untouched)

### Root cause
Compound events E08/E09/E10 had `baseProbability: 0` and `probabilityModifiers: {}`.
Per §6.3 formula `prob = clamp(base + Σ modifiers[activeFlags], 0, 100)`, even when
`requiredFlags` were satisfied the effective probability remained 0 → events permanently dead.

Additionally, initial resource values were too low, causing 26.8% of games to collapse
3+ cycles early (death-spiral rate far exceeding the 5% gate).

### Corrections applied

**1. E08 probabilityModifiers (content/epoch-of-ashes/events/E08.json)**
- Before: `{}`
- After: `{ "iron_expand": 50, "council_scrutiny": 50 }`
- Trigger rate before: 0.0% → after: 3.0%

**2. E09 probabilityModifiers (content/epoch-of-ashes/events/E09.json)**
- Before: `{}`
- After: `{ "under_armed": 50, "trade_debt": 50 }`
- Trigger rate before: 0.0% → after: 3.3%

**3. E10 probabilityModifiers (content/epoch-of-ashes/events/E10.json)**
- Before: `{}`
- After: `{ "central_doubt": 50, "pirate_emboldened": 50 }`
- Trigger rate before: 6.3% → after: 12.7% (was partially reachable via timer from E09-C)

**4. Instance initial resources (content/epoch-of-ashes/instance.json)**
- Before: treasury=60, military=50, stability=55, starDust=50
- After: treasury=90, military=50, stability=95, starDust=65
- Death-spiral rate before: 26.80% → after: 4.30%
- Validator re-run: 0 errors, 0 warnings ✓