# Simulator Report — 灰燼紀元（Epoch of Ashes）

**Instance:** `epoch-of-ashes`  
**Runs:** 1000  
**Base seed:** 42  
**Generated:** 2026-07-09T11:47:20.432Z  

## 1. Event Trigger Rates

| Event ID | Name | Type | Trigger Rate | Status |
|----------|------|------|-------------|--------|
| E01 | seed | 89.4% | ok |
| E02 | seed | 96.5% | ok |
| E03 | seed | 89.9% | ok |
| E04 | reactive | 16.4% | ok |
| E05 | reactive | 63.6% | ok |
| E06 | reactive | 43.8% | ok |
| E07 | reactive | 40.3% | ok |
| E08 | compound | 2.9% | rare |
| E09 | compound | 3.4% | rare |
| E10 | compound | 13.1% | ok |

## 2. Ending Reachability

| Ending ID | Name | Reach Rate | Status |
|-----------|------|-----------|--------|
| (none/maxCycle) | — | 11.5% | — |
| bankruptcy | 財政崩潰 | 0.4% | ok |
| defenseless | 無防之地 | 0.1% | ok |
| iron_order | 鐵律 | 0.9% | ok |
| reform_achieved | 改革者 | 83.4% | ok |
| revolution | 民變 | 3.7% | ok |

## 3. Resource Death-Spiral Rate

> Definition: game ended via resource collapse ending **before cycle 17** (i.e., 3+ cycles early).

| Metric | Value |
|--------|-------|
| Death-spiral count | 31 / 1000 |
| Death-spiral rate | **3.10%** |
| Threshold | 5.00% |
| Status | PASS ✓ |

## 4. Tension Curve Distribution

| Metric | Value |
|--------|-------|
| Consecutive-3-high occurrences | 861 total across all runs |
| Avg occurrences per game | 0.861 |
| Games with ≥1 triple-high | 86.10% of runs |

## 5. Average Active Flags & Timers (end-of-game snapshot)

| Metric | Value |
|--------|-------|
| Avg active flags at game end | 2.48 |
| Avg active timers at game end | 0.12 |

## Summary

**Result: PASS ✓**

All §8.2 checks passed:
- No unreachable endings
- Death-spiral rate 3.10% ≤ 5%