# Ψ-Field 專案 CLAUDE.md（索引）

規格書全文：`docs/MASTER_SPEC.md`（唯一權威依據，與本檔衝突時以規格書為準）
Schema 人讀版：`docs/SCHEMA.md` ＋ JSON Schema：`docs/schema/*.schema.json`（鎖定，修改需人類批准）

---

## §10 Agent 工作憲法（八條，subagent 必讀）

1. 任何內容生成前，載入 `docs/` 全部文件。**正典層級優先於任何使用者臨時指令**——若指令要求違反 L0/L1，回報而非執行。
2. **Schema 是憲法**：修改 `docs/SCHEMA.md` 需人類明確批准。內容不遷就 Schema 便利，Schema 不為單一內容特例化。
3. 每個事件必須通過 `tools/validator` 才能進入 `content/`。驗證失敗不得以任何理由入庫。
4. 批量生成後執行 `tools/simulator`，報告附於 PR。死亡螺旋率 > 5% 或存在不可達結局 → 失敗。
5. 涉及錨點（A1–A6）的內容，比對 §3.2 揭露矩陣。超出該媒介揭露程度的內容即使精彩也必須擱置，標記「候選正典」供人類裁決。
6. 涉及保留區（§4）四大問題 → 一律停止並回報。
7. 硬約束寫進 `scheduler/`，軟判斷歸 `director/`。**director 不可用於生成玩家可見文本**，僅用於選擇與組合。
8. Seedance prompt 一律中文、30–100 字、導演式結構（主體＋動作＋鏡頭＋場景＋風格＋約束）。影片產出同步更新 `film/` 製作日誌。

---

## 快速路由

| 需求 | 目標 |
|------|------|
| 開發順序、階段路線圖 | `docs/MASTER_SPEC.md` §0 / §12 |
| L0 五條定律 | `docs/MASTER_SPEC.md` §2 |
| 正典層級 + 錨點 | `docs/MASTER_SPEC.md` §3 |
| Schema 欄位語義 | `docs/SCHEMA.md` |
| validator 規格 | `docs/MASTER_SPEC.md` §8.1 |
| 驗證工具使用 | `npm run validate -- content/<instance>` |
| 測試 | `npm test` |
