# Ψ-Field Schema（人讀版）

> 本文件是 §7 的落地版。**鎖定後不可擅改**；修改需人類明確批准。
> JSON Schema 機器可讀版：`docs/schema/*.schema.json`
> 版本：1.0 ｜ 依據：MASTER_SPEC.md §7

---

## 推斷說明（§7 未明說、依範例與 §11 反推的決策）

以下標記 **[推斷]** 的設計是在 §7 未明說時根據 §7.3 範例、§11 種子內容與引擎架構邏輯推導的。

1. **[推斷]** `flag.mutex` 可為空陣列（`[]`），表示無互斥關係——依 §7.1 範例與 §11.1 旗標表反推。
2. **[推斷]** `event.requiredFlags`、`event.forbiddenFlags`、`event.stateModifiers`、`event.comboOverrides`、`choice.timers`、`choice.consequence.modifiers`、`character.reactions` 可為空陣列/空物件——依 §7.3 範例反推。
3. **[推斷]** `event.cycleRange` 為可選欄位（`null` 表示無限制）——§7.3 範例有此欄位，§11 表格未對每事件明說，故推論為可選。
4. **[推斷]** `choice.effects` 可以對任意資源名稱做加減，值為整數——依 §7.3 範例反推；資源集合由 instance 自訂（§7.2）。
5. **[推斷]** `ending.condition.flags` 為旗標 id 陣列（all required），`ending.condition.resources` 為資源條件物件——依 §7.5 範例與 §11.1 結局表反推。
6. **[推斷]** `ending.condition` 的 `flags` 與 `resources` 均可省略（各自可為空）。
7. **[推斷]** `timer.id` 為選填識別符——§7.3 範例有 `"id": "t-lost"`，但 §8.1 驗證規則未明說必填，保留為必填以利 validator 識別與去重。
8. **[推斷]** `stateModifiers[].priority` 型別為正整數；§8.1 說「無 priority 或同 priority 衝突 → warning」，故 priority 為必填。
9. **[推斷]** `character` 型別為可選模組（§7.4 明說「可選」），本 Schema 定義其格式供未來使用。
10. **[推斷]** `event.probabilityModifiers` 的值為整數（正負均可，對應機率加法）——依 §6.3 公式 `clamp(base + Σ modifiers, 0, 100)` 反推。

---

## Flag

| 欄位 | 型別 | 必填 | 說明 |
|------|------|------|------|
| `id` | string | ✓ | 唯一識別符（snake_case） |
| `name` | string | ✓ | 人讀名稱 |
| `group` | string | ✓ | 分組名稱；同組旗標可設互斥 |
| `mutex` | string[] | ✓ | 互斥旗標 id 清單；空陣列表示無互斥 **[推斷]** |
| `description` | string | — | 可選說明 |

**互斥規則**（§6.2）：同組互斥旗標不可同時活躍，validator 強制。

> **命名慣例（A2 類角色遭遇旗標）**：A2 類角色遭遇事件（§3.2 A2 錨點、§8.1 Check 6）所種下的旗標必須以 `person_` 前綴命名（如 `person_encountered`、`person_lost`）。validator Check 6 依此前綴識別 A2 類事件並強制要求 `onceOnly: true`。未以 `person_` 開頭的旗標不受此強制，即使語義上代表角色遭遇。

---

## Instance

| 欄位 | 型別 | 必填 | 說明 |
|------|------|------|------|
| `id` | string | ✓ | 唯一識別符 |
| `name` | string | ✓ | 顯示名稱 |
| `maxCycle` | integer | ✓ | 最大遊戲循環數 |
| `defaultEnding` | string | — | maxCycle 到達且無結局條件成立時回傳的結局 id；未指定則維持現行 null 行為 |
| `resources` | object | ✓ | 資源定義映射（key = resource id） |
| `resources[key].name` | string | ✓ | 資源顯示名稱 |
| `resources[key].initial` | integer | ✓ | 初始值 |
| `resources[key].zeroConsequence` | string\|null | ✓ | 降至 0 時觸發的結局 id（格式：`"ending:<id>"`）或 null |
| `resources[key].maxConsequence` | string\|null | — | 升至上限時觸發的結局 id **[推斷]**；§7.2 範例有 `maxConsequence`，可選 |

> **資源值域 [0, 100]，引擎強制**：`applyEffects` 後先執行崩潰條件判定（`checkResourceCollapse`），再 clamp 所有資源至 [0, 100]。崩潰條件使用 clamp 前的原始值（`≤0` / `≥100`）；clamp 後後續 cycle 不會累積超界值。

---

## Event

| 欄位 | 型別 | 必填 | 說明 |
|------|------|------|------|
| `id` | string | ✓ | 唯一識別符 |
| `type` | "seed"\|"reactive"\|"compound" | ✓ | 事件類型（§6.3） |
| `baseProbability` | integer [0–100] | ✓ | 基礎機率；seed=100, compound=0 |
| `cycleRange` | [integer, integer]\|null | — | 有效 cycle 範圍 **[推斷]** |
| `onceOnly` | boolean | ✓ | 觸發後是否永久移出事件池 |
| `tension` | "high"\|"mid"\|"low"\|"rest" | ✓ | 張力標記（§6.7） |
| `requiredFlags` | string[] | ✓ | 全部滿足才解鎖（compound 核心機制） |
| `requiredResources` | object | — | `{ resourceId: { gte?: integer, lte?: integer } }` 資源門檻；任一不滿足 → 機率 0（與 requiredFlags 同層，在 calcProbability 檢查）；引用的資源名必須存在於 instance.resources（validator error） |
| `forbiddenFlags` | string[] | ✓ | 任一存在則排除 |
| `probabilityModifiers` | object | ✓ | `{ flagId: integer }` 活躍旗標對機率的加減 |
| `frame` | string | ✓ | 固定情境描述（Layer 1） |
| `stateModifiers` | StateModifier[] | ✓ | 狀態修飾片段（Layer 2） |
| `comboOverrides` | ComboOverride[] | ✓ | 旗標組合模板（Layer 2 高頻組合） |
| `choices` | Choice[] | ✓ | 玩家選項，至少 1 個 |

### StateModifier

| 欄位 | 型別 | 必填 | 說明 |
|------|------|------|------|
| `flag` | string | ✓ | 觸發此修飾的旗標 id |
| `priority` | integer | ✓ | 排序依據；同 priority → warning **[推斷]** |
| `text` | string | ✓ | 修飾文本片段 |

### ComboOverride

| 欄位 | 型別 | 必填 | 說明 |
|------|------|------|------|
| `flags` | string[] | ✓ | 旗標組合（all required） |
| `text` | string | ✓ | 組合模板文本 |

### Choice

| 欄位 | 型別 | 必填 | 說明 |
|------|------|------|------|
| `id` | string | ✓ | 選項識別符（通常 A/B/C/D） |
| `label` | string | ✓ | 顯示文字 |
| `effects` | object | ✓ | `{ resourceId: integer }` 資源變動 |
| `plantsFlags` | string[] | ✓ | 種下的旗標 id |
| `removesFlags` | string[] | ✓ | 移除的旗標 id |
| `timers` | Timer[] | ✓ | 埋設的定時器 |
| `consequence` | Consequence | ✓ | 後果組裝（Layer 4） |

### Timer

| 欄位 | 型別 | 必填 | 說明 |
|------|------|------|------|
| `id` | string | ✓ | 定時器唯一識別符 **[推斷]** |
| `flag` | string | ✓ | 此定時器監測的旗標 id |
| `delayCycles` | integer [1–4] | ✓ | 延遲 Cycle 數（§6.2 上限 4） |
| `spawnsEvent` | string | ✓ | 到期後強制進入候選池的事件 id |
| `cancelledByFlags` | string[] | ✓ | 任一種下即銷毀定時器 |

### Consequence

| 欄位 | 型別 | 必填 | 說明 |
|------|------|------|------|
| `base` | string | ✓ | 基礎後果描述 |
| `modifiers` | object | ✓ | `{ flagId: string }` 依旗標追加的片段 |

---

## Character（可選模組）

| 欄位 | 型別 | 必填 | 說明 |
|------|------|------|------|
| `id` | string | ✓ | 唯一識別符 |
| `name` | string | ✓ | 角色名稱 |
| `reactions` | object | ✓ | `{ "default"\|"high_trust"\|"low_trust"\|"flag:<id>": string }` |
| `memoryRules` | MemoryRules | ✓ | 角色記憶規則（§6.6） |

### MemoryRules

| 欄位 | 型別 | 必填 | 說明 |
|------|------|------|------|
| `coldAfterRefusal` | boolean | — | 拒絕後冷淡 |
| `warmAfterSupport` | integer | — | 連續支持 N 次後熱情 |

---

## Ending

| 欄位 | 型別 | 必填 | 說明 |
|------|------|------|------|
| `id` | string | ✓ | 唯一識別符 |
| `name` | string | ✓ | 結局名稱 |
| `condition` | EndingCondition | ✓ | 達成條件 |
| `tone` | string | ✓ | 情感基調（如 "open"、"tragic"） |
| `text` | string | ✓ | 結局文字 |

### EndingCondition

| 欄位 | 型別 | 必填 | 說明 |
|------|------|------|------|
| `flags` | string[] | — | 所需旗標 id 陣列（all required）**[推斷]** |
| `resources` | object | — | `{ resourceId: { gte?: integer, lte?: integer } }` **[推斷]** |
| `resourceCollapse` | string | — | 資源名稱；當該資源觸發 zeroConsequence/maxConsequence 時啟動 **[推斷]** |
| `forbiddenFlags` | string[] | — | 任一列出旗標活躍則該結局不成立（engine checkEndings 支援）；引用旗標必須已定義（validator error） |

> **防誤讀注記（resourceCollapse）**：崩潰結局的實際觸發源是 `instance.resources` 中對應資源的 `zeroConsequence`（或 `maxConsequence`）指向的 ending id；`ending.condition.resourceCollapse` 欄位僅供分類統計與 simulator 辨識用，**不是**引擎觸發崩潰的判斷依據。若兩者 id 不一致，以 `zeroConsequence`/`maxConsequence` 的指向為準。

> **結局判定順序**：同 cycle 多結局滿足時，依 `endings.json` 陣列序取**第一個**符合條件者。資源崩潰結局（`resourceCollapse`）由 `checkResourceCollapse` 獨立提前觸發，優先於旗標結局（flag-based endings）；旗標結局中，`confirmation` 應排在 `quiet_life` 之前（`endings.json` 已按此序）。

---

## 變更記錄

- 2026-07-09 使用者批准新增 requiredResources / forbiddenFlags / defaultEnding 三選填欄位
