# Ψ-Field 專案總規格書（Master Spec）

> **本文件是給 Claude Code 的單一入口文件。**
> 建議放置為 repo 根目錄的 `CLAUDE.md`，或放入 `docs/` 並在 `CLAUDE.md` 中引用。
> 所有開發、內容生成、驗證行為皆以本文件為最高依據。
> 版本：1.0 ｜ 語言：繁體中文（程式碼與 Schema 為英文）

---

## 0. 快速導覽與開發順序

**你（Claude Code）第一次打開本專案時，依此順序工作：**

1. 讀完本文件全部章節（特別是 §10 Agent 工作憲法）。
2. 依 §9 建立 repo 目錄結構。
3. 依 §7 將 Schema 落地為 `docs/SCHEMA.md` + JSON Schema 檔，**鎖定後不可擅改**。
4. 依 §8 建 `tools/validator`，用 §11.2 的 Epoch of Ashes fixture 作為測試資料，全數通過。
5. 依 §6 逐模組實作 `engine/`（TDD：先寫測試）。
6. 建 `tools/simulator`，跑千次模擬產出統計報告。
7. 將 §11.1 的 Ψ-Field 種子內容入庫（必須先通過 validator）。
8. 最後才做可玩的最小 Web UI。

**核心原則：validator 是一切內容的守門員。沒有 validator 之前，不寫任何新內容。**

---

## 1. 專案概述：一個宇宙，三次坍縮

Ψ-Field 是一個跨媒介科幻 IP，包含三個媒介：**小說《坍縮筆記》**、**AI 影片**、**遊戲**。

三個媒介不是同一個故事的三種改編，而是**同一個節點的三次坍縮**：細節各異、視角各異，但深層結構重疊。媒介之間的細節差異（時間、地點、順序的出入）**不是錯誤，是設定的一部分**。但深層結構（L0/L1 正典）絕對不可違反。

> 差異是特徵。矛盾是錯誤。分界線就是正典層級（§3）。

本 repo 的主要交付物是**遊戲引擎與內容系統**。引擎是宇宙無關的（universe-agnostic）：
- **Instance 1：《灰燼紀元》（Epoch of Ashes）**——獨立 IP，太空殖民地政治策略，作為引擎測試 fixture。
- **Instance 2：Ψ-Field**——本 IP 的遊戲形態，玩家扮演一位漫遊者（**非**小說主角）。

---

## 2. L0 正典：五條定律（凍結，不可違反）

### 第一定律：分支宇宙定律（Law of Branching）
宇宙在每一次量子測量或重大選擇時發生退相干（Decoherence），分裂成多個互不干涉的宇宙分支。退相干完成後，各世界之間**無法交換資訊、無法互相觀測、無法直接干涉**。

### 第二定律：節點潛在定律（Law of Latent Nodes）
每次退相干在 Ψ-Field（意識場）中留下**節點（Node）**。節點是**潛在結構**，不是已寫好的檔案——在被觀測之前不具有確定內容。**觀測即創造。** 節點包含：分支位置、事件關聯結構、機率分布、量子關聯。

### 第三定律：意識共振定律（Law of Cognitive Resonance）
特定神經結構的生物可在特殊狀態（如冥想）下產生量子相干化，與節點共振，使節點的潛在結構開始坍縮。**每次坍縮的結果都是獨立的、不可預測的、不可重複的。**

### 第四定律：反退相干定律（Law of Re-coherence）
共振強度足夠時，不同宇宙分支的資訊會在節點處**短暫干涉**（非真正合併）。大腦將其轉譯為夢境、異世界景象、幻象、預兆。

### 第五定律：敘事重建定律（Law of Narrative Reconstruction）
人類大腦無法直接理解量子資訊，會自動將坍縮訊號轉換成場景、人物、事件（**敘事重建**）。漫遊者看到的「另一個世界」是大腦生成的敘事模型：可能不連續、可能矛盾、但有內在邏輯。**漫遊者永遠無法確認看到的是真實分支資訊還是大腦編造的故事。**

### 補充規則（同屬 L0）
- **漫遊者（Wanderers）**：能穩定進入共振狀態的少數人。
- **跨漫遊者規則**：不同漫遊者對同一節點的觀測結果細節各異，但深層結構存在**微弱統計關聯**。彼此無法直接驗證經驗。
- **異常關聯事件**：多個漫遊者的觀測異常高度重疊時，代表節點潛在結構極強烈，或有外部因素干預坍縮。

---

## 3. 正典層級與錨點註冊表

### 3.1 正典層級

| 層級 | 名稱 | 內容 | 修改權限 |
|------|------|------|----------|
| **L0** | 宇宙物理 | §2 五條定律全文、觀測即坍縮、坍縮不可重複、統計關聯 | 凍結。任何媒介不得違反 |
| **L1** | 共享正典 | 錨點本質（§3.2）、環境疊加態存在（附錄）、台灣為現實層背景 | 本質不可變，呈現自由 |
| **L2** | 媒介內正典 | 小說主角細節、影片視覺語法、遊戲旗標系統 | 該媒介內約束，不跨媒介 |
| **L3** | 自由坍縮區 | 其餘一切：具體街道、配角、時間點、觀測世界細節 | 鼓勵差異化 |

### 3.2 錨點註冊表（L1）

**A1 黑色立方體**
- 本質：人造裝置或實驗產物。能穿透固體「沉入」現實表層之下。與漫遊者能力啟動/增強有因果關聯。無聲。多數人看不見。
- 揭露矩陣：小說＝目擊＋推測人造＋可追查｜影片＝僅目擊，結尾彩蛋暗示第二個｜遊戲＝保留（玩家可能觀測到「投放」的另一視角）

**A2 那個人**
- 本質：觀測世界中唯一對漫遊者存在產生反應的人。能精準感知觀測者位置。眼神是確認，非敵意非歡迎。該次坍縮結束後同一節點不可重訪。
- 呈現規範：年輕、性別模糊、種族介於之間、表情平靜帶深度。
- **硬性規則：大謎團正典化前，每個媒介中至多出現一次。不得揭露身份、動機、所屬世界。**

**A3 未知文字系統**
- 本質：觀測世界的文字，結構近似中文但不可讀。敘事重建不完全性的視覺證據。
- 跨媒介鉤子：影片中該文字的一個字元以粉筆符號出現在現實層（新竹圍欄）＝「觀測滲透回現實」主線的第一個具象證據。遊戲可作為可收集的環境敘事元素。

**A4 座標 24.9837 121.5411**
- 本質：觀測世界中出現的座標，指向新竹市某空地。工程編號六位中四位重合。
- **硬性規則：跨世界資訊重合必須永遠是「部分的、統計性的」，完全一致即違反 L0。**

**A5 螺旋樹（葉序 137.5°）**
- 本質：觀測世界的植物使用地球植物的數學規則（黃金角）但形態完全不同。「大腦不可能無中生有」的關鍵證據。

**A6 疊加態環境**
- 本質：現實層（台灣）日常環境中天然存在的疊加現象（附錄）。使用規範：小說作為背景不評論；遊戲與旗標連動；影片每鏡頭嵌一個微妙異常。

---

## 4. 保留區：大謎團（禁止解答）

大謎團刻意尚未正典化。候選方向：節點正在消失或增生／某漫遊者發現能「寫入」／所有觀測收斂到同一節點／Ψ-Field 本身有意識。

**在大謎團升入 L1 之前，任何媒介與任何生成內容不得解答：**
1. 立方體是誰造的
2. 那個人是誰
3. 觀測是否正在改變被觀測的世界
4. Ψ-Field 的起源

可以提出、可以暗示，**不可回答**。生成內容若邏輯上必然導向答案 → 視為 L0 違規，停止並回報人類。

---

## 5. 各媒介規範（摘要）

- **小說**：唯一能進入主角內在思維的媒介，承載第五定律的核心不確定性。文學獎投稿最終文字必須人類撰寫（現有稿為結構稿）。
- **影片**：唯一不需解釋的媒介，承載視覺正典。影片定案的視覺決策自動升 L1。攝影機視角刻意曖昧（可能是另一位漫遊者在觀測主角），此曖昧受 L1 保護。
- **遊戲**：機制必須是定律的直接體現——機率坍縮＝第二定律、旗標世界狀態＝節點潛在結構、模組化文本組裝＝第五定律、玩家間體驗差異＝統計關聯。**機制與設定不可分離設計。**
- **互相觀測條款**：媒介可互相嵌入（遊戲觀測事件的畫面＝影片鏡頭；小說草圖＝遊戲美術），嵌入時必須加入微小差異（A4 部分重合原則）。

---

## 6. 引擎架構

### 6.1 三層分工：規則管「不能」，AI 管「最好」

```
┌─────────────────────────────────────┐
│  Director 層（AI Agent，可選）        │ ← 軟判斷：從合格候選中選最適合的
├─────────────────────────────────────┤
│  Scheduler / Rules 層（確定性）       │ ← 硬約束:旗標、資源、觸發條件、機率
├─────────────────────────────────────┤
│  Data 層（Schema + 預製內容庫）        │ ← 靜態、版本控制、人工審核
└─────────────────────────────────────┘
```

- 規則層先跑，把候選從全部事件縮小到「符合條件的」子集。
- Director 從子集中選擇（事件、修飾片段組合、順序），**絕不生成玩家可見文本**。
- Director 不可用時，fallback 到純規則模式（加權隨機＋優先級截斷），系統不得因此壞掉。

### 6.2 旗標系統（Flags）

- 旗標是事件之間的**共享介面**：一個旗標同時修改多個事件的機率（因果網，非因果鏈）。
- 旗標有**分組（group）**與**互斥（mutex）**：同組互斥旗標不可同時活躍，validator 強制。
- 複雜度上限：同時活躍的定時器 ≤ 7 個；單一定時器延遲 ≤ 4 個 Cycle。

### 6.3 事件三型

| 類型 | baseProbability | 說明 |
|------|-----------------|------|
| `seed` | 100 | 保證進入事件池，玩家選擇種下/消除旗標 |
| `reactive` | 5–10 | 機率被活躍旗標的 modifiers 推高或壓低 |
| `compound` | 0 | 需 requiredFlags 全部滿足才解鎖＝多條故事線交會的獨特事件 |

機率計算：`prob = clamp(base + Σ modifiers[activeFlags], 0, 100)`；requiredFlags 不滿足 → prob = 0。

### 6.4 定時器與回響事件（Timers & Echo Events）

- 選項可埋設定時器：`{ flag, delayCycles, spawnsEvent, cancelledByFlags }`。
- 定時器到期且旗標仍活躍 → 回響事件強制進入候選池。
- 中途若 cancelledByFlags 中任一旗標被種下 → 定時器銷毀，回響永不發生。
- 這實現「不處理，三個 Cycle 後爆發；處理了，原事件消失」的因果邏輯。

### 6.5 四層模組化文本組裝（第五定律的機制化）

玩家看到的每段劇情由零件拼裝，**全部預寫、零 runtime 生成**：

1. **Frame（骨幹）**：事件的固定情境描述，寫一次永久複用。
2. **State Modifiers（狀態修飾）**：每個旗標對應一小段，依 priority 排序，**最多疊加 3 段**。高頻旗標組合寫 **comboOverrides**（組合模板取代個別片段）。
3. **Character Reactions（角色反應）**：每角色一組模板，依關係值＋旗標＋**記憶層**（上次互動結果）選擇。
4. **Consequence（後果組裝）**：base 描述＋依旗標追加的 modifiers。

### 6.6 角色記憶層

每個角色維護小型狀態機：`{ lastInteractionCycle, lastOutcome, consecutiveSupport, consecutiveRefusal }`。反應模板選擇同時參考當下旗標與互動歷史，避免角色「每次都像失憶」。

### 6.7 張力曲線

每事件標註 `tension: high | mid | low | rest`。Scheduler 追蹤最近 3 個 Cycle 的張力序列；連續 2 個 high 之後，high 事件的有效機率 ×0.5，rest/low ×1.5（Director 存在時由其裁量，規則模式用此係數）。

### 6.8 Director 層規格（可選模組）

- **輸入**（≤300 tokens）：`{ activeFlags, recentSummary(最近3 Cycle 的事件id+張力+選擇), candidates:[{id, prob, tension}], modifierCandidates }`
- **輸出**（≤80 tokens）：`{ selectedEventId, selectedModifierIds(≤3, 有序), rationale(一句話) }`
- 模型建議：小型快速模型即可（選擇任務，非生成任務）。
- 成本模型：每 Cycle 2–3 次呼叫，全程 40–60 次，屬營運可忽略成本。

---

## 7. 資料 Schema

以下為權威 Schema，落地為 `docs/SCHEMA.md` 與 JSON Schema 檔後**鎖定**。修改需人類明確批准。

### 7.1 Flag

```json
{
  "id": "reality_bleed",
  "name": "現實滲透",
  "group": "perception",
  "mutex": [],
  "description": "觀測經驗開始滲透回主角對現實的感知"
}
```

### 7.2 Instance（資源定義由 instance 自訂）

```json
{
  "id": "psi-field",
  "name": "Ψ-Field：漫遊者",
  "maxCycle": 20,
  "resources": {
    "reality":   { "name": "現實感",   "initial": 70, "zeroConsequence": "ending:dissolution" },
    "resonance": { "name": "共振強度", "initial": 30, "zeroConsequence": null },
    "strain":    { "name": "身體負荷", "initial": 20, "maxConsequence": "ending:collapse" },
    "insight":   { "name": "線索",     "initial": 0,  "zeroConsequence": null }
  }
}
```

### 7.3 Event

```json
{
  "id": "PF-E04",
  "type": "reactive",
  "baseProbability": 8,
  "cycleRange": [3, 10],
  "onceOnly": true,
  "tension": "high",
  "requiredFlags": [],
  "forbiddenFlags": ["person_encountered"],
  "probabilityModifiers": { "systematic_records": 30, "reality_bleed": 15 },
  "frame": "這次的畫面比以往都清楚。你的視角飄進一個室內空間……有一個人背對你站著。",
  "stateModifiers": [
    { "flag": "systematic_records", "priority": 2, "text": "你下意識開始記錄細節——牆面的顏色代碼、裝置的形狀分類。" },
    { "flag": "reality_bleed", "priority": 1, "text": "這個空間讓你想起白天在捷運上瞥見的某個反射。你甩不掉這個聯想。" }
  ],
  "comboOverrides": [],
  "choices": [
    {
      "id": "A",
      "label": "撐住，不要逃",
      "effects": { "strain": 20, "resonance": 15, "insight": 10 },
      "plantsFlags": ["person_encountered"],
      "removesFlags": [],
      "timers": [],
      "consequence": {
        "base": "那個人緩慢地轉過身來。眼神精準地落在你的位置上。",
        "modifiers": { "reality_bleed": "而在眼神接觸的瞬間，你聞到了現實中臥室的味道——兩個世界在這一秒重疊了。" }
      }
    },
    {
      "id": "B",
      "label": "立刻脫離",
      "effects": { "strain": 10, "reality": -5 },
      "plantsFlags": ["person_encountered"],
      "removesFlags": [],
      "timers": [
        { "id": "t-lost", "flag": "person_lost", "delayCycles": 1, "spawnsEvent": "PF-E05", "cancelledByFlags": [] }
      ],
      "consequence": {
        "base": "你猛地睜開眼睛。心跳如鼓。鼻腔裡有鐵鏽味。",
        "modifiers": {}
      }
    }
  ]
}
```

### 7.4 Character（可選，Ψ-Field 起始包暫不使用）

```json
{
  "id": "char_x",
  "name": "…",
  "reactions": { "default": "…", "high_trust": "…", "low_trust": "…", "flag:xxx": "…" },
  "memoryRules": { "coldAfterRefusal": true, "warmAfterSupport": 2 }
}
```

### 7.5 Ending

```json
{
  "id": "confirmation",
  "name": "不是幻覺",
  "condition": { "flags": ["coordinates_confirmed"], "resources": { "insight": { "gte": 40 } } },
  "tone": "open",
  "text": "……"
}
```

---

## 8. 驗證工具規格

### 8.1 `tools/validator`（結構驗證，CI 必跑）

對 `content/` 每個 instance 執行：

1. **Schema 合法性**：所有 JSON 符合 §7。
2. **旗標懸空**：被引用（modifiers/required/forbidden/planted/removed/timers）但未定義 → error。
3. **旗標洩漏**：被種下但無任何事件可消除、且無任何事件引用 → warning。
4. **死事件**：requiredFlags 組合在 mutex 規則下不可能同時成立 → error。
5. **定時器目標**：spawnsEvent 必須存在 → error。
6. **onceOnly 一致性**：A2 類事件（角色遭遇）必須 onceOnly → error。
7. **複雜度上限**：任一選項路徑可能導致活躍定時器 > 7 → warning。
8. **修飾疊加**：stateModifiers 無 priority 或同 priority 衝突 → warning。

### 8.2 `tools/simulator`（統計驗證）

跑 1000 次隨機完整遊戲（規則模式，無 Director），輸出報告：

- 每事件的觸發率（0% 觸發＝實質死事件 → 列出）
- 每結局的可達率（0% 可達 → error）
- 資源死亡螺旋率（提前 3+ Cycle 崩潰的比例）：**> 5% 視為失敗**
- 張力曲線分布（連續 3 個 high 的出現率）
- 平均活躍旗標數、定時器數

**批量生成的內容必須附 simulator 報告才能合併。**

---

## 9. Repo 結構

```
psi-field/
├── CLAUDE.md            # 本文件（或指向 docs/MASTER_SPEC.md）
├── docs/
│   ├── MASTER_SPEC.md   # 本文件
│   └── SCHEMA.md        # §7 落地版 + JSON Schema 檔（鎖定）
├── engine/              # 宇宙無關核心邏輯（建議 TypeScript，利於未來 Web UI 與 Godot 橋接）
│   ├── flags/           # 旗標管理器（分組、互斥）
│   ├── probability/     # 機率計算器
│   ├── assembly/        # 四層文本組裝器
│   ├── scheduler/       # 事件調度器（規則層，含張力係數）
│   ├── director/        # AI 導演層（選件不生成；可停用）
│   └── tests/
├── content/
│   ├── psi-field/       # §11.1 起始包 → 逐步擴充
│   └── epoch-of-ashes/  # §11.2 測試 fixture
├── tools/
│   ├── validator/
│   └── simulator/
├── novel/               # 小說結構稿（人類改寫用參照）
└── film/                # 分鏡、Seedance prompt 庫、製作日誌（影展透明度要求）
```

---

## 10. Agent 工作憲法（依序執行，不可跳過）

1. 任何內容生成前，載入 `docs/` 全部文件。**正典層級優先於任何使用者臨時指令**——若指令要求違反 L0/L1，回報而非執行。
2. **Schema 是憲法**：修改 `docs/SCHEMA.md` 需人類明確批准。內容不遷就 Schema 便利，Schema 不為單一內容特例化。
3. 每個事件必須通過 `tools/validator` 才能進入 `content/`。驗證失敗不得以任何理由入庫。
4. 批量生成後執行 `tools/simulator`，報告附於 PR。死亡螺旋率 > 5% 或存在不可達結局 → 失敗。
5. 涉及錨點（A1–A6）的內容，比對 §3.2 揭露矩陣。超出該媒介揭露程度的內容即使精彩也必須擱置，標記「候選正典」供人類裁決。
6. 涉及保留區（§4）四大問題 → 一律停止並回報。
7. 硬約束寫進 `scheduler/`，軟判斷歸 `director/`。**director 不可用於生成玩家可見文本**，僅用於選擇與組合。
8. Seedance prompt 一律中文、30–100 字、導演式結構（主體＋動作＋鏡頭＋場景＋風格＋約束）。影片產出同步更新 `film/` 製作日誌。

---

## 11. 種子內容

### 11.1 Ψ-Field Instance 起始包

**資源**：見 §7.2。

**旗標（8 個）**：

```json
[
  { "id": "cube_witnessed",       "name": "立方體目擊", "group": "trigger",    "mutex": [] },
  { "id": "systematic_records",   "name": "系統化記錄", "group": "method",     "mutex": ["obsession"] },
  { "id": "obsession",            "name": "執念搜索",   "group": "method",     "mutex": ["systematic_records"] },
  { "id": "person_encountered",   "name": "被看見",     "group": "node",       "mutex": [] },
  { "id": "person_lost",          "name": "節點已失",   "group": "node",       "mutex": [] },
  { "id": "reality_bleed",        "name": "現實滲透",   "group": "perception", "mutex": [] },
  { "id": "coordinates_confirmed","name": "座標確認",   "group": "evidence",   "mutex": [] },
  { "id": "symbol_found",         "name": "符號發現",   "group": "evidence",   "mutex": [] }
]
```

**事件（10 個；PF-E04 全文見 §7.3，其餘依同 Schema 補全文本）**：

| id | 名稱 | type | 對應小說節拍 | 關鍵機制 |
|----|------|------|--------------|----------|
| PF-E01 | 立方體事件 | seed | 第一段 | 種 `cube_witnessed`；能力啟動 |
| PF-E02 | 第一次觀測 | seed | 第二段 | resonance 起跳；選「記錄」種 `systematic_records`、選「著迷」種 `obsession` |
| PF-E03 | 螺旋樹 | reactive | 第四段 | `systematic_records` +40；insight 上升；A5 錨點 |
| PF-E04 | 那個人 | reactive, onceOnly | 第九天 | 見 §7.3；A2 錨點；不管選什麼都種 `person_encountered`（本能反應設計可在文本層表現） |
| PF-E05 | 搜索無果 | reactive | 第五段 | required `person_lost`；`obsession` +35；reality −  |
| PF-E06 | 疊加察覺 | reactive | 滲透主線 | required `reality_bleed`；A6 錨點；玩家開始在現實層看到異常 |
| PF-E07 | 排不出的時間線 | reactive | 第六段 | `systematic_records` +30；insight 門檻事件 |
| PF-E08 | 座標 | compound | 第七段 | required `systematic_records`＋insight≥30；種 `coordinates_confirmed`；A4 錨點（**四位重合，不可全同**） |
| PF-E09 | 圍欄上的符號 | compound | 影片鉤子 | required `coordinates_confirmed`＋`reality_bleed`；種 `symbol_found`；A3 錨點 |
| PF-E10 | 滲透加劇 | compound | 門檻時刻 | required `reality_bleed`＋`obsession`；strain 大增；通往 dissolution 結局的岔口 |

**結局（4 個）**：
- `confirmation`（不是幻覺）：`coordinates_confirmed` ＋ insight ≥ 40。開放式，對應小說結尾。
- `dissolution`（現實感消解）：reality ≤ 0。漫遊者代價的體現。
- `collapse`（身體崩潰）：strain ≥ 100。
- `quiet_life`（放下）：全程未種 `obsession` 且主動選擇停止觀測的隱藏線。

**Ψ-Field instance 專屬規則**：`person_encountered` 種下後，PF-E04 永久排除（onceOnly＋forbiddenFlags 雙保險）——這是 L0「坍縮不可重複」的機制化，也是本 instance 的情感核心。

### 11.2 Epoch of Ashes 測試 Fixture（獨立 IP，僅供引擎測試）

**資源**：treasury（財政）、military（軍事）、stability（民心）、starDust（星屑），初始 60/50/55/50。

**旗標（8 個）**：`iron_expand`（鐵衛擴張）、`council_scrutiny`（議會稽查）、`under_armed`（地層武裝）、`pirate_emboldened`（流寇囂張）、`central_doubt`（中央質疑）、`trade_debt`（貿易負債）、`morale_high`（軍心高漲，與 `pirate_emboldened` 建議設同組互斥以測試 mutex）、`reform_seed`（改革火種）。

**事件（10 個）**：
- seed：E01 運補艦失聯（4 選項分別種 iron_expand / council_scrutiny / pirate_emboldened / under_armed）、E02 貿易稅改革、E03 七號礦區坍塌
- reactive：E04 航道私設關卡（iron_expand +55, council_scrutiny −20, pirate_emboldened +15）、E05 底層武器庫曝光（under_armed +50, iron_expand +15, reform_seed −25）、E06 流寇艦隊集結（pirate_emboldened +45, morale_high −15, trade_debt +20）、E07 中央特派稽查（central_doubt +45, trade_debt +20, reform_seed −15）
- compound：E08 三方密謀（required: iron_expand＋council_scrutiny）、E09 全面暴動（required: under_armed＋trade_debt）、E10 撤離艦啟示（required: central_doubt＋pirate_emboldened）

選項的 plants/removes 關係：E01-A 種 iron_expand；E02-A 種 trade_debt＋council_scrutiny 並移除 iron_expand；E04-B 移除 iron_expand；E05-C 種 reform_seed 移除 under_armed；E06-A 種 morale_high 移除 pirate_emboldened＋trade_debt；E07-A 移除 central_doubt＋iron_expand；E08-A 移除 council_scrutiny＋under_armed；E09-B 種 reform_seed 移除 under_armed＋trade_debt；E10-B 種 reform_seed 移除 central_doubt＋pirate_emboldened。其餘依此邏輯補全文本即可——**此 fixture 的用途是讓 validator/simulator 有真實資料可測，文本品質不需打磨。**

---

## 12. 開發階段路線圖

| Phase | 交付物 | 完成標準 |
|-------|--------|----------|
| 1 | Repo 骨架＋docs/＋Schema 鎖定 | Schema 通過人類審核 |
| 2 | tools/validator | Epoch fixture 全數通過；故意注入的 8 類錯誤全被抓到 |
| 3 | engine/ 四模組（flags→probability→assembly→scheduler）| 單元測試覆蓋；Epoch fixture 可跑完整 20 Cycle |
| 4 | tools/simulator | 千次模擬報告產出；Epoch fixture 死亡螺旋率 < 5% |
| 5 | Ψ-Field 起始包入庫＋AI 批量擴充 | 每批附 validator＋simulator 報告 |
| 6 | 最小可玩 Web UI | 完整跑通 Ψ-Field instance 一輪 |
| 7 | director/ 層（可選）| 可開關；關閉時體驗不劣化為壞掉 |

---

## 13. 一致性檢查清單（人類審核與 CI 共用）

- [ ] L0：每次觀測都是一次性坍縮，無重訪、無存檔重讀式重複觀測
- [ ] L0：跨世界資訊重合皆為部分重合，無完全一致
- [ ] L0：漫遊者之間無法直接驗證彼此經驗
- [ ] L1：錨點使用未超出該媒介揭露矩陣
- [ ] 保留區四大問題未被解答
- [ ] 「那個人」在該媒介中至多出現一次
- [ ] 疊加態元素以背景存在，未被角色明確指認（除非已批准的轉折點）
- [ ] 遊戲內容：validator＋simulator 雙重通過
- [ ] 文學獎投稿稿件：最終文字為人類撰寫

---

## 附錄：環境疊加態場景目錄（濃縮版，L1 素材庫）

台灣日常環境中「看似矛盾的事物自然並存」＝Ψ-Field 存在的日常證據。八個正典場景：

| 場景 | 疊加內容 | Ψ-Field 暗示 |
|------|----------|---------------|
| A 廟宇與封裝廠 | 金爐紙錢灰燼被無塵室空調氣流捲入通風口 | 兩種理解世界的方式疊加於同一節點 |
| B 深夜便利商店 | 工程師與濕透的廟會陣頭隊員並肩，各自存在於各自的世界 | 第一定律的日常版：分支互不干涉 |
| C 新舊建築縫隙 | 民國六十年公寓與玻璃帷幕大樓之間兩公尺縫隙裡的蕨類 | 縫隙＝節點最容易浮現處 |
| D 鐵皮屋頂天際線 | 同一畫面四層時間：鐵皮/水塔/大樓/山 | 「同一地方的不同版本」的放大版 |
| E 通勤列車冥想 | 全車人戴耳機各自退相干，主角只是做得更徹底 | 現代人隨時在退相干 |
| F 算命攤位 | 籤筒與智慧手機並用的算命師 | 某些「算命」＝粗糙的節點觀測 |
| G 水泥叢林榕樹 | 樹根、磚磚、電線、變壓器融為一體不可拆分 | 節點與現實的關係 |
| H 雨中號碼機 | 無人領取的號碼紙、無人閱讀的報紙、自行運作的機器 | 資訊在無觀測者時以潛在形式存在 |

使用規範：小說＝背景描寫不評論｜遊戲＝可與旗標連動（如 `reality_bleed` 活躍時縫隙發出微光）｜影片＝每鏡頭嵌一個微妙異常。

---

*「不是創造，而是使其坍縮為可見。」——本規格書對所有創作與開發行為的最終定義*
