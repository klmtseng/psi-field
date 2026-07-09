# Candidate Canon — 待人類裁決清單

本文件集中列出所有超出 §11.1 規格或屬候選正典的設計偏離，等待人類明確核准或拒絕後才能升為正典或撤回。  
**來源**：`audit/content_audit.md`（C1/C2/P2）、git log、本輪 VA 修復清單。

---

## CC-01 — `symbol_found` 加入 confirmation 結局條件（已實作）

| 項目 | 內容 |
|------|------|
| **現值** | `endings.json` confirmation 條件：`["coordinates_confirmed", "symbol_found"]` + insight≥40 |
| **規格值** | §11.1 / §7.5：`coordinates_confirmed` + insight≥40（無 `symbol_found`） |
| **實作理由** | PF-E09 圍欄符號事件（A3 錨點）的完成證明；`symbol_found` 旗標讓 confirmation 結局代表「多證據交匯」而非單點確認 |
| **待裁決問題** | 是否核准 `symbol_found` 作為 confirmation 的必要前提？若否，應從 condition.flags 移除。 |

---

## CC-02 — `stopped_observing` 旗標（已實作）

| 項目 | 內容 |
|------|------|
| **現值** | `flags.json` 含 `stopped_observing`（group=choice）；PF-E07 choice B 種下；quiet_life 結局引用 |
| **規格值** | §11.1 旗標表共 8 個，不含 `stopped_observing` |
| **實作理由** | quiet_life 隱藏結局需要「主動選擇停止觀測」的旗標記錄，純粹 obsession-absent 無法區分從未嘗試與主動放棄 |
| **待裁決問題** | 是否核准 `stopped_observing` 為第 9 個正典旗標？若否，quiet_life 結局條件需重新設計。 |

---

## CC-03 — quiet_life 結局 insight 窗口 `{gte: 20, lte: 35}`（已實作）

| 項目 | 內容 |
|------|------|
| **現值** | `endings.json` quiet_life 條件：`stopped_observing` + forbiddenFlags:obsession + insight {gte:20, lte:35} |
| **規格值** | §11.1：「全程未種 obsession 且主動選擇停止觀測的隱藏線」（無 insight 範圍限制） |
| **實作理由** | lte:35 防止高 insight 玩家（已達 confirmation 路徑）意外走 quiet_life；gte:20 確保玩家有基本探索後才能「放下」 |
| **待裁決問題** | 是否核准 `{gte:20, lte:35}` 的 insight 窗口？窗口數值是否需調整？ |

---

## CC-04 — `unfinished_observation` 結局（已實作，五結局）

| 項目 | 內容 |
|------|------|
| **現值** | `endings.json` 含第 5 個結局 `unfinished_observation`；作為 `defaultEnding` 於 maxCycle 觸發 |
| **規格值** | §11.1 結局共 4 個（confirmation / dissolution / collapse / quiet_life） |
| **實作理由** | maxCycle 到達而無結局成立時需要一個 fallback，避免遊戲無結局終止；「未完成的觀測」語義符合 L0 第五定律 |
| **待裁決問題** | 是否核准第 5 個結局？若否，maxCycle 觸發應採哪個現有結局為 fallback？ |

---

## CC-05 — PF-E02 `requiredFlags: ["cube_witnessed"]`（已實作）

| 項目 | 內容 |
|------|------|
| **現值** | `PF-E02.json` requiredFlags: ["cube_witnessed"] |
| **規格值** | §11.1 PF-E02 為 seed 類型，無前提旗標（seed 事件 baseProbability=100，理應無條件入池） |
| **實作理由** | 第一次觀測（E02）在敘事上需要立方體事件（E01）先發生；requiredFlags 強制敘事順序 |
| **待裁決問題** | 是否核准此前提？若核准，PF-E02 type 是否應改為 "reactive"？ |

---

## CC-06 — PF-E05 choice B `removesFlags: ["person_lost"]`（本輪新增）

| 項目 | 內容 |
|------|------|
| **現值** | `PF-E05.json` choice B removesFlags 增加 "person_lost"（本輪 VA 修復） |
| **規格值** | §11.1 未規定 PF-E05 的 removes 關係 |
| **實作理由** | 阻斷 PF-E05 連刷：choice B「承認節點已關閉」移除 person_lost 旗標，使 PF-E05（requiredFlags: person_lost）退出候選池；搭配 cycleRange [4,14] 共同限制重複觸發 |
| **待裁決問題** | 是否核准此 removes 關係？是否核准 cycleRange 改為 [4,14]（原為 [4,20]）？ |

---

## CC-07 — PF-E05 `cycleRange` 限縮為 [4, 14]（本輪新增）

| 項目 | 內容 |
|------|------|
| **現值** | `PF-E05.json` cycleRange: [4, 14] |
| **規格值** | 此前為 [4, 20]；§11.1 未明定 cycleRange |
| **實作理由** | 限制 PF-E05 在後期 cycle（15-20）不再出現，使後期事件空間開放給其他事件；搭配 CC-06 共同防連刷 |
| **待裁決問題** | 見 CC-06（同一修復組合，一起裁決）。 |

---

## CC-08 — PF-E04 choice A `frame` 擴寫建議（未實作，保留）

| 項目 | 內容 |
|------|------|
| **現值** | PF-E04 frame 停在「有一個人背對你站著」，未揭露轉身動作 |
| **規格值** | §7.3 範例：choice A consequence.base 才描述轉身——兩處語義接近但各有職責 |
| **建議** | frame 補充「你感覺到房間的空氣發生了某種細微的改變」等轉折前徵兆，使 frame 與 consequence 的敘事銜接更自然 |
| **待裁決問題** | 是否擴寫 frame？由人類撰寫還是 AI 草稿後人工修改？ |

---

## CC-09 — A4 座標地理描述（規格層事實，未修）

| 項目 | 內容 |
|------|------|
| **現值** | §3.2 A4：「座標 24.9837 121.5411 指向新竹市某空地」 |
| **實際地理** | 24.9837°N, 121.5411°E 位於大台北地區（新北市永和/中和或台北市南側），距新竹市約 57 km |
| **規格值** | MASTER_SPEC.md §3.2 A4（不動） |
| **待裁決問題** | 三選一：(A) 修座標，改為真正在新竹的數字；(B) 修地名，「新竹市」改為「台北都會區」或「板橋某空地」；(C) 設定為 L3 自由坍縮區的刻意偏移（第五定律：大腦無法完全正確重建現實資訊）。 |

---

---

## CC-10 — `reality_grounded` 旗標（本輪新增）

| 項目 | 內容 |
|------|------|
| **現值** | `flags.json` 含 `reality_grounded`（group=perception）；PF-E06 三選項（A/B/C）均種下；E06 加 forbiddenFlags:["reality_grounded"] |
| **規格值** | §11.1 旗標表共 8 個，不含 `reality_grounded` |
| **實作理由** | PF-E06（疊加察覺）原設計為可重複，導致最多 13 次連刷（reality_bleed 持續活躍時）；新旗標使 E06 首次觸發後不再重複，消除過度重複（門檻 ≤3），同時保持 E06 的機制語義（漫遊者「觀察到後接受，不再重複執著」） |
| **待裁決問題** | 是否核准此旗標？若否，需另設機制防止 E06 連刷。PF-E06 cycleRange 是否維持 [8,20]（現值）？ |

---

## CC-11 — PF-E10 `cycleRange` 改為 [18, 20]（本輪新增）

| 項目 | 內容 |
|------|------|
| **現值** | `PF-E10.json` cycleRange: [18, 20] |
| **規格值** | §11.1 未明定 cycleRange；此前為 [7, 20] |
| **實作理由** | PF-E10 choice B strain +45 是崩潰（collapse）的主要來源；cycleRange [7,20] 時，E10 在 cycle 7-17 觸發會造成 spiral（cycle ≤17=earlyDeathThreshold）；限制到 [18,20] 使 collapse 只在最後 3 個 cycle 觸發，spiral 率降至 0% |
| **待裁決問題** | 是否核准 [18,20]？這意味著「過度疲憊的崩潰」只發生在故事最後 3 個 cycle，符合「長期積累才爆發」的敘事邏輯。 |

---

## CC-12 — 多事件 effects 數值調整（本輪內容層調參）

| 事件 | 欄位 | 舊值 | 新值 | 理由 |
|------|------|------|------|------|
| PF-E03 choice B | strain | 7 | 10 | 補償 E06 不再重複的 strain 損失 |
| PF-E03 choice B | reality | -10 | -15 | 同上（dissolution 路徑） |
| PF-E04 choice A | strain | 5 | 15 | 撐住面對那個人=強烈心理衝擊 |
| PF-E04 choice B | strain | 5 | 10 | 匆忙逃脫也造成負荷 |
| PF-E04 choice B | reality | -10 | -15 | 現實感在逃脫時動搖 |
| PF-E06 choice B | strain | 5 | 10 | 主動召喚比拍照更耗心力 |
| PF-E06 choice B | reality | -8 | -12 | 主動連結造成更大現實模糊 |
| PF-E09 choice B | strain | 8 | 10 | 描摹符號=高風險行為 |
| PF-E09 choice B | reality | -15 | -20 | 觸摸跨世界痕跡衝擊更強 |
| PF-E10 choice B | strain | 8 | 45 | 崩潰門檻事件，高衝擊設計；cycleRange [18,20] 保護 spiral 不觸發 |
| PF-E10 choice B | reality | -15 | -20 | 同上 |

**待裁決問題**：數值是否合適？特別是 E10-B strain +45 在敘事上是否過於誇大？（替代方案：E10-B strain +30，但需確認 collapse 仍可達） |

---

*最後更新：2026-07-10（VA 修復回合）*
