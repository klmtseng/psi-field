# Simulator Report — Ψ-Field：漫遊者

**Instance:** `psi-field`  
**Runs:** 1000  
**Base seed:** 42  
**Generated:** 2026-07-09T16:13:16.033Z  

## 1. Event Trigger Rates

| Event ID | Name | Type | Trigger Rate | Status |
|----------|------|------|-------------|--------|
| PF-E01 | 你看見它的那一刻，手裡的咖啡杯幾乎脫手。一個黑色正方體，邊長… | seed | 100.0% | ok |
| PF-E02 | 深夜。你躺在床上，不打算入睡。你把意識收窄，試圖找回白天的那… | seed | 100.0% | ok |
| PF-E03 | 今晚的節點比前幾次都穩定。你的視角落在一片空地的邊緣——那裡… | reactive | 96.8% | ok |
| PF-E04 | 這次的畫面比以往都清楚。你的視角飄進一個室內空間……有一個人… | reactive | 86.5% | ok |
| PF-E05 | 你回到那個室內空間——或者說，你試圖回到它。節點還在，結構還… | reactive | 39.9% | ok |
| PF-E06 | 你沒有刻意進入觀測狀態——你只是在等捷運。但在玻璃車廂門的反… | reactive | 99.0% | ok |
| PF-E07 | 你把所有的觀測紀錄攤開在桌上——手寫的、打字的、用手機錄音轉… | reactive | 83.7% | ok |
| PF-E08 | 你在觀測世界的某個建築外牆看見了一組數字。不是符號系統的文字… | compound | 17.6% | ok |
| PF-E09 | 你去了那個新竹空地。白天，晴天，一切都非常正常——雜草、土地… | compound | 2.3% | rare |
| PF-E10 | 你不記得今天早上是怎麼出門的。你站在一個交叉路口，包包在肩上… | compound | 27.5% | ok |

## 2. Ending Reachability

| Ending ID | Name | Reach Rate | Status |
|-----------|------|-----------|--------|
| (none/maxCycle) | — | 0.0% | — |
| collapse | 身體崩潰 | 15.2% | ok |
| confirmation | 不是幻覺 | 2.2% | ok |
| dissolution | 現實感消解 | 3.3% | ok |
| quiet_life | 放下 | 64.0% | ok |
| unfinished_observation | 未完成的觀測 | 15.3% | ok |

## 3. Resource Death-Spiral Rate

> Definition: game ended via resource collapse ending **before cycle 17** (i.e., 3+ cycles early).

| Metric | Value |
|--------|-------|
| Death-spiral count | 23 / 1000 |
| Death-spiral rate | **2.30%** |
| Threshold | 5.00% |
| Status | PASS ✓ |

## 4. Tension Curve Distribution

| Metric | Value |
|--------|-------|
| Consecutive-3-high occurrences | 2 total across all runs |
| Avg occurrences per game | 0.002 |
| Games with ≥1 triple-high | 0.20% of runs |

## 5. Average Active Flags & Timers (end-of-game snapshot)

| Metric | Value |
|--------|-------|
| Avg active flags at game end | 4.38 |
| Avg active timers at game end | 0.00 |

## Summary

**Result: PASS ✓**

All §8.2 checks passed:
- No unreachable endings
- Death-spiral rate 2.30% ≤ 5%