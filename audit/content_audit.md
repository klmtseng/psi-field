# Ψ-Field Validity Audit — 第一段：內部機械審計

**審計日期：** 2026-07-10  
**受審版本：** git HEAD（含 P5 修復後的還原提交 d41c0fe）  
**工具腳本：** `audit/scripts/coverage_count.py`, `activity_check.py`, `spec_diff.py`（可重跑，唯讀）

---

## 受測宣稱核對

| 宣稱 | 結果 |
|------|------|
| 1. validator 完整實作 §8.1 八項且注入錯誤全被抓 | PASS（條件） |
| 2. engine 同 seed 重放確定性、無 instance 專屬邏輯、零 runtime 文本生成 | PASS |
| 3. simulator 統計正確：epoch spiral 3.10%、psi-field 三 seed ~1.5%、五結局全>0% | PARTIAL — 見 C3 |
| 4. psi-field 內容無 L0/L1 正典違規 | PASS（條件）— 見 C2 |
| 5. 除已申報候選正典 5 項外，內容與 §11.1 一致 | FLAG — 見 C1/#30 |

---

## C1 — 覆蓋重數（Challenge #12）

**指令：** `python3 audit/scripts/coverage_count.py`

| 項目 | 規格 §11.1 | 實際 | 結論 |
|------|-----------|------|------|
| 事件 | 10 | 10 | PASS（PF-E01..E10 全對應） |
| 旗標 | 8 | 9 | FLAG-P2：多一個 `stopped_observing`（group=choice）|
| 結局 | 4 | 5 | FLAG-P2：多一個 `unfinished_observation`（有 `_note:候選正典`）|

**EXTRA 旗標：** `stopped_observing` — 被 PF-E07 choice B 種下、被 quiet_life ending 引用，在 quiet_life gate 機制中有實際作用，但未出現在 §11.1 旗標表。**屬候選正典但無明文申報記錄**（僅 `_note` 在 endings.json，旗標本身無申報）。

**confirmation 結局條件偏離：**
- §11.1 / §7.5：`coordinates_confirmed` + insight≥40
- 實際：`coordinates_confirmed` + `symbol_found` + insight≥40
- `symbol_found` 為額外強制條件，未見 §11.1 申報說明——屬**已知偏離但部分無申報文件**。

**quiet_life 結局條件偏離：**
- §11.1：「全程未種 obsession 且主動選擇停止觀測的隱藏線」
- 實際：`flags:stopped_observing` + `forbiddenFlags:obsession` + `insight≥20,lte≤35`
- 加了 insight 範圍門檻（lte≤35 防止高 insight 走 confirmation）——合理化設計但同樣未在 §11.1 申報。

**已申報候選正典清單（從 _note/git commits 重建）：**
1. `unfinished_observation` 結局（endings.json `_note` 標記）
2. `stopped_observing` 旗標（無明文，從 E07-B 機制推斷）
3. `symbol_found` 加入 confirmation 條件（commit c03b2ee message）
4. quiet_life insight 範圍門檻（commit a4a4f59 message）
5. PF-E02 requiredFlags=['cube_witnessed']（未見申報文件）

**FLAG-P2：候選清單僅從 git log 和 _note 重建，無集中申報文件（無 CANDIDATES.md）。宣稱「5 項已申報」但查無單一入口文件可核對完整清單。**

---

## C2 — 事實核對（Challenge #2）

**指令：** `grep -r "新竹" content/psi-field/`、人工判斷座標

**§3.2 A4：** 座標 24.9837 N, 121.5411 E 指向「新竹市某空地」

**驗證：**
- 新竹市中心：24.81°N, 120.97°E
- 121.54°E 在新北市南側（板橋/永和一帶）或台北市（信義 121.57°E），距新竹市約 57 公里
- 本機無法 WebFetch 確認，但基本地理判斷明確：該座標**不在新竹市行政範圍**

**FLAG-P2（規格層，非內容層）：** A4 錨點的地理描述「新竹市某空地」與座標 24.9837/121.5411 不符。座標位於大台北地區（新北市永和/中和或台北市南側）。內容（PF-E08/E09 文本、endings.json）忠實照抄「新竹」說法，因此錯誤源頭在 §3.2 A4，屬**規格層事實問題**，由人類裁決（是修座標、修地名、或設計為「L3 自由坍縮區」的刻意偏移）。恆真標記：N/A（可能 FAIL）。

**137.5° 黃金角：** 數字正確，地球植物葉序標準值。PASS。

---

## C3 — 閘門實跑證據（Challenge #43、#3）

**validator 閘門（§8.1 八項）：**
- 實跑指令：`npm run validate -- content/psi-field` → `0 error(s), 0 warning(s)`
- 注入錯誤測試：13 個 fixture（dangling-flag、dead-mutex、dead-mutex-unidirectional、flag-leak、flag-leak-ending-ref、timer-complexity、bad-schema、bad-timer-target、bad-once-only、bad-required-resources、bad-default-ending、bad-ending-forbidden-flags、priority-conflict）→ 92/92 PASS
- **恆真標記：** `0 errors` 在合格內容上是「可以 FAIL 的」——3 個修復前提交（c03b2ee、a4a4f59、adbde55）曾有違規被抓到，非建構必然。PASS（非恆真）。

**timer>7 動態上限（§6.2）：**
- validator 的 Check 7 是**靜態總計 > 7**（所有 choice 全計），不是「任一執行路徑的同時活躍計數」。§8.1 第 7 項原文說「任一選項路徑可能導致活躍定時器 > 7 → warning」。
- 實際：psi-field 只有 1 個 timer（PF-E04 choice B `t-lost`），不會觸發；但**靜態計算方法不等於路徑計算**。
- **FLAG-P3（文件層）：** §8.1 第 7 項「任一選項路徑」與 validator 實作「所有 timers 總計」語義不同。對現有內容無影響，但未來高 timer 密度內容可能誤過。

**delayCycles 同時出現兩個檢查點（schema error 和 timer-complexity warning）：**
- `validateTimerSchema` 以 `error` 擋 `delayCycles > 4`，`checkTimerComplexity` 以 `warning` 再查一次。雙重但不矛盾，error 已足夠。PASS。

**simulator 報告可重生：** `npm run simulate -- content/psi-field --runs 1000 --seed 42` 可重跑並覆寫 reports/。PASS。

**simulator 宣稱數字核對：**
- epoch spiral 3.10%：reports/simulator-epoch-of-ashes-1000.md 第 3 節實值 3.10%。PASS。
- psi-field seed 42 spiral：報告第 3 節 1.60%，宣稱「~1.5%」。PASS（四捨五入一致）。
- 五結局全>0%：confirmation 9.4%、dissolution 3.6%、collapse 28.4%、quiet_life 29.9%、unfinished_observation 28.7%。PASS。
- **注意：** 宣稱「三 seed(42/7/123) spiral ~1.5%」——實際僅 seed=42 報告存在於 repo；seed 7/123 數字僅見於 /tmp/psi-field-p5-review.md（非 repo 內）。見 S2。

---

## C4 — meta 旗標（Challenge #13）

**指令：** `grep -r "verified\|approved\|確認" content/ reports/`

- `reports/` 的 simulator report 無 `verified` 類措辭，只有數值結論。PASS。
- `endings.json` 有 `_note: 候選正典，待人類裁決`——明確標注為待定，非自驗。PASS。
- `docs/SCHEMA.md` 有 `[推斷]` 標記——建造者自標，語義清晰非偽造。PASS。

---

## C5 — 快樂路徑以外（Challenge #15、惡意輸入）

**指令：** 手動測試，見上文執行紀錄

1. **malformed JSON（flags.json 非法）：** validator 以 Node.js 例外拋出（SyntaxError via JSON.parse），exit code 1。**不是結構化錯誤訊息**，而是未捕獲例外。
   - FLAG-P2：validator 不捕獲 JSON 解析錯誤——使用者得到原始 Node 堆疊而非友善 `ERROR [schema] flags.json: invalid JSON`。
2. **缺必填欄位（frame 缺失）：** `ERROR [schema] events[0](E1): 'frame' must be string`。PASS。
3. **循環定時器：** 現有 schema check 要求 spawnsEvent 必須存在且 delayCycles 1-4，無法直接建立循環（spawnsEvent 需存在，引擎不遞迴建立）。結構上不可能產生循環。PASS（設計安全）。

---

## C6 — 可重跑性（Challenge #22）

- seed 記錄：simulator 報告 header 含 `Base seed: 42`、`Runs: 1000`、`Generated: <ISO timestamp>`。PASS。
- 環境記錄：Node.js 版本未記錄於報告（`node --version` = v22.23.1）。FLAG-P3（次要）。
- 重跑指令：`npm run simulate -- content/psi-field --runs 1000 --seed 42` → 報告可重現。PASS。

---

## C7 — 版權（原創性）

- 文本全部繁體中文，無外部作品引用或抄錄。PASS。
- 「黃金角 137.5°」為自然數學事實，無版權爭議。PASS。

---

## S1 — 不可重生資產

- **repo 是 local-only git（單機單點）**：`git log` 確認；無 remote 設定。
- **唯一不可重生項：** `/tmp/psi-field-p5-review.md`（fresh-context P5 對抗審查報告）在 `/tmp`，重開機即失，且**未 commit 進 repo**。
- **FLAG-P1：** P5 審查是本宣稱「已通過 validator+simulator 報告」的第三方驗證核心文件，但它在 `/tmp`。若機器重啟，此審查記錄永久消失。repo 內 git log 中 `d41c0fe "docs(reports): update simulator report — P5 review restoration round"` 說明是依 P5 審查結果修復後重跑 sim，但審查原文本身不在 repo。
- reports/ 可由 simulator 重生。PASS。

---

## S2 — 交付物端到端

- `runGame` 被 simulator 以 `content/psi-field` 正式內容跑過 1000 次，報告在 repo。PASS。
- **P5 fresh-context 審查報告（`/tmp/psi-field-p5-review.md`）：** 存在且有內容（確認讀到）。但位於 /tmp，見 S1-FLAG-P1。
- seed 7/123 的 simulator 報告：未見 repo 內對應檔案；僅 /tmp review 裡有數字引用。**FLAG-P2：宣稱 3 seed 全通過但只有 seed=42 的報告在 repo。**

---

## S3 — 未來檢定力

- 無 A/B 統計比較宣稱，此項不適用。PASS。

---

## S4 — 已知簡化集中清單

- **無集中清單**：簡化分散在 SCHEMA.md 的 `[推斷]` 標記（8 條）、git commit messages、/tmp review 的 P2/P3 段落。
- **FLAG-P3：** 建議建立 `docs/SIMPLIFICATIONS.md` 集中列出已知簡化（validator timer 路徑計算 vs 靜態計算、characters 層在 psi-field 未使用等）。現況可接受但維護風險高。

---

## S5 — 極限

**定時器 ≤7 上限誰強制？**
- §6.2 說 validator 強制。
- validator 實作：靜態總計，非動態路徑計算——不能真正保證「同時活躍≤7」。
- engine/scheduler 無執行時上限檢查（grep `activeTimers.length > 7` → 0 hits）。
- **FLAG-P2：** 「同時活躍定時器 ≤7」在引擎和 validator 都沒有被確定性強制——只有靜態加總的 warning 和 schema 的 delayCycles≤4 error。§6.2 宣稱 validator 強制是**半真**。

**maxCycle×3 安全帽語義：** `while !state.ended && iterations < maxCycle*3`。若 maxCycle=20 則最多跑 60 次 cycle（每次 cycle++，但若 candidates=0 則跳過不 cycle++）。語義是「最多 60 次 runCycle 呼叫」而非「最多 60 個 cycle」。現有內容不會撞到，但設計語義不完全等同「60 個 cycle」。FLAG-P3（次要）。

---

## S6 — 孤兒雙入口

- 所有 content/ 寫入路徑：手動 JSON 編輯 → validator → commit。無兩個 agent 同時寫同一檔的風險。PASS（local-only 單機）。

---

## S7 — 機會成本

放棄方向：Director 層（§6.8）實作為 stub（`engine/director/` 目錄不存在），目前 fallback 到純規則模式。這是已知 deferred 設計選擇，未明文記錄成本。

---

## Challenge 回答（精選同型）

**#3 恆真句：** validator PASS 在真實內容上不是建構必然——修復前提交曾有 error 被抓到。CLEAR。

**#6 偽控制組：** simulator 測試是統計性（1000 runs 隨機策略）非行為對照；無「無 X 版本」的對照組跑法。但 §8.2 的目的是統計可達性而非行為因果，此處不適用偽控制組批評。CLEAR。

**#7 子系統靜默空轉 — 實資料零覆蓋清單：**

| 子系統 | psi-field 使用率 | epoch-of-ashes 使用率 | 結論 |
|--------|----------------|-----------------------|------|
| comboOverrides | 2/10 事件有（E09,E10） | 1/10 有（E08） | 有實際覆蓋 |
| cancelledByFlags | 0/所有 timers | 2 個 timers 有 | **psi-field: 零覆蓋** |
| character reactions（Layer 3）| characters.json 不存在 | characters.json 不存在 | **兩 instance 均零覆蓋** |
| 記憶層（characterMemory）| engine 實作但 characters=[] | 同左 | **兩 instance 均零覆蓋** |
| delayCycles>1（多 cycle 延遲）| 1 個 timer，delayCycles=1 | 兩個 timers，delayCycles=2/3 | psi-field timer 都是最短延遲 |

**FLAG-P2：character reactions / 記憶層在兩個 instance 均零覆蓋**（§6.6 描述這是 Layer 3 文本組裝的核心機制）。§7.4 說「Ψ-Field 起始包暫不使用」為已知設計選擇，但 epoch-of-ashes 作為引擎測試 fixture 也未使用，表示 Layer 3 從未被端到端測試過。

**cancelledByFlags** 在 psi-field 零覆蓋——唯一 timer（`t-lost`）沒有 cancelledByFlags。epoch-of-ashes 有 2 個 timer 有 cancelledByFlags，此路徑有覆蓋。

**#12 覆蓋重數：** 見 C1。

**#15 guarded assert：** `grep -n "if.*assert"` → 無此模式。CLEAR。

**#19 死參數：** `tension` 欄位全部有值（high/mid）且在 scheduler.tensionCoefficient 裡被讀取。cycleRange 全有值且在 probability.calcProbability 裡被讀取。`defaultEnding` 在 instance 有值且 scheduler maxCycle 觸發時使用（simulator 報告 unfinished_observation 28.7%）。CLEAR。

**#20 數值組合使機制失效：** 無追逐/速度機制，不適用。strain/reality 均有觸發路徑（3 結局 >0%）。CLEAR。

**#30 派工禁令：** 見 spec_diff.py 輸出。PF-E02 多了 `requiredFlags:['cube_witnessed']`（spec 為空）。此偏離有邏輯動機（第一次觀測需先看到立方體）但無申報文件。FLAG-P2。

**#31 模擬用拋棄式實例：** 每次 `runGame` 呼叫 `makeInitialState` 建立全新 state，無跨 run 的 singleton 殘留。PASS。

**#32 死碼機制可達性：** 唯一 timer `t-lost` delayCycles=1，若 `person_lost` flag 活躍 1 cycle 後強制加入 PF-E05。PF-E05 simulator 觸發率 48.2%（遠>0）。PASS。

**#43 驗證證據在 repo 內：** 92 個測試在 `engine/tests/` 和 `tools/validator/tests/` 全可重跑。simulator 報告在 `reports/`。**P5 對抗審查報告不在 repo**（FLAG-P1，見 S1）。

**#1-#11/#14/#16-#18/#21-#29/#33-#42/#44-#48：** 此專案無量化研究/金融/時序/教材/localStorage 等不適用類型。已查，CLEAR。

---

## FLAG 分級清單

### P1（必修）

| # | 問題 | 檔案:行號 | 重現指令 |
|---|------|-----------|---------|
| P1-01 | P5 fresh-context 審查報告在 /tmp 非 repo，機器重啟後永久消失 | /tmp/psi-field-p5-review.md（在 /tmp，不在 repo） | `ls /tmp/psi-field-p5-review.md` → 現存，重開機後消失 |

### P2（建議修復）

| # | 問題 | 檔案:行號 | 重現指令 |
|---|------|-----------|---------|
| P2-01 | 座標 24.9837/121.5411 在規格 §3.2 A4 被標為「新竹市」但實際位於大台北（新北/台北），距新竹約 57 km | docs/MASTER_SPEC.md:91-94 | 對照 Google Maps 或台灣行政區界資料 |
| P2-02 | 候選正典清單無集中申報文件（5 項僅從 git log/_note 重建） | 無 CANDIDATES.md | `find . -name "CANDIDATES*" -o -name "DEVIATIONS*"` → 0 結果 |
| P2-03 | confirmation 結局多了 `symbol_found` 門檻，未見 §11.1 明確申報（雖已修復入 repo 但文件未補） | content/psi-field/endings.json:5-9 | `python3 audit/scripts/coverage_count.py` |
| P2-04 | seed 7 / seed 123 的 simulator 報告不在 repo，宣稱「三 seed 全通過」無 repo 內證據 | reports/（只有 seed=42） | `ls reports/simulator-psi-field-*.md` → 1 個 |
| P2-05 | 「同時活躍定時器 ≤7」未被引擎或 validator 確定性強制（只有靜態總計 warning）| engine/scheduler/index.ts（無上限 assert）；tools/validator/index.ts:480-511 | `grep "activeTimers.length > 7" engine/scheduler/index.ts` → 0 hits |
| P2-06 | validator 不捕獲 JSON 解析例外，malformed JSON 報出 Node stacktrace 而非友善錯誤 | tools/validator/index.ts:217-220（loadJson 無 try-catch） | `npm run validate -- /tmp/malformed-dir`（手動建壞 JSON 測試）|
| P2-07 | character reactions / 記憶層在兩個 instance 均零覆蓋，Layer 3 從未端到端測試 | content/psi-field/（無 characters.json）；content/epoch-of-ashes/（同） | `python3 audit/scripts/activity_check.py` |
| P2-08 | PF-E02 requiredFlags=['cube_witnessed'] 偏離 §11.1（spec 為 seed 無前提），無申報文件 | content/psi-field/events/PF-E02.json:6 | `python3 audit/scripts/spec_diff.py` |

### P3（吹毛求疵）

| # | 問題 | 檔案:行號 |
|---|------|-----------|
| P3-01 | validator timer-complexity 以靜態總計而非路徑計算，§8.1 第 7 項原文「任一選項路徑」 | tools/validator/index.ts:478-511 |
| P3-02 | simulator 報告未記錄 Node.js 版本 | reports/simulator-psi-field-1000.md |
| P3-03 | maxCycle×3 安全帽計數「runCycle 呼叫次數」非「cycle 數」，兩者在 candidates=0 時不等 | engine/index.ts:53-56 |
| P3-04 | 已知簡化無集中清單（分散在 SCHEMA.md [推斷]、git log、/tmp review） | — |

---

## 實資料零覆蓋清單（Challenge #7）

1. **cancelledByFlags（psi-field）：** 唯一 timer `t-lost` 的 `cancelledByFlags:[]`，此取消路徑在 psi-field 零覆蓋。
2. **character reactions（兩 instance）：** `characters.json` 不存在，Layer 3 文本組裝（§6.5 第 3 層）從未在任何 instance 執行過。
3. **characterMemory（兩 instance）：** engine 實作存在（scheduler 第 304-319 行），但 characters=[] 時整個 for 迴圈跳過，記憶更新邏輯零覆蓋。
4. **delayCycles > 1（psi-field）：** 唯一 timer 為 delayCycles=1，多 cycle 延遲的定時器爆發邏輯在 psi-field 零覆蓋（epoch-of-ashes 有 delayCycles=2,3 覆蓋）。
