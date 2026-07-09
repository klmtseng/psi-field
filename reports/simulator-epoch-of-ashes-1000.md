# Simulator Report — 灰燼紀元（Epoch of Ashes）

**Instance:** `epoch-of-ashes`  
**Runs:** 1000  
**Base seed:** 42  
**Generated:** 2026-07-09T15:52:00.403Z  

## 1. Event Trigger Rates

| Event ID | Name | Type | Trigger Rate | Status |
|----------|------|------|-------------|--------|
| E01 | 運補艦「堅石號」在抵達前48小時失聯。最後訊號顯示航道座標異… | seed | 89.4% | ok |
| E02 | 貿易協會提出新稅率方案，要求大幅下調星屑出口稅換取艦隊保護合… | seed | 96.5% | ok |
| E03 | 七號礦區通道坍塌。初步報告：231名礦工受困。救援窗口估計不… | seed | 89.9% | ok |
| E04 | 商業航道的某節點突然出現鐵衛旗幟的私設關卡。過路商船須繳納「… | reactive | 16.4% | ok |
| E05 | 安全局在地層第七區發現一處武器庫——自製動能槍、通訊干擾器、… | reactive | 63.6% | ok |
| E06 | 偵察報告：流寇艦隊在外環航道集結，規模超過以往任何紀錄。他們… | reactive | 43.8% | ok |
| E07 | 中央星系派遣特派稽查官抵達殖民地。任務書上寫著「例行審計」，… | reactive | 40.3% | ok |
| E08 | 情報局截獲一份加密通訊——鐵衛指揮官、貿易協會代表、議會反對… | compound | 2.9% | rare |
| E09 | 地層十二區爆發了。武裝民眾佔領了三個糧食配給站和一個通訊樞紐… | compound | 3.4% | rare |
| E10 | 撤離艦「曙光號」在外圍軌道啟動了引擎。不是演習。艦長的聲明說… | compound | 13.1% | ok |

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