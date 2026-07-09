# Ψ-Field 第一批正典內容 — 對抗式審查 (P5, fresh-context)

## 機器閘門複驗
- validate: 0 error / 1 warning (flag-leak: stopped_observing) — 重現成功
- sim seed42: spiral 2.30%; confirmation 2.2 / dissolution 3.3 / collapse 15.2 / quiet_life 64.0 / unfinished 15.3
- sim seed7:  spiral 2.30%; conf 3.0 / diss 3.2 / collapse 16.1 / quiet 62.3 / unfinished 15.4
- sim seed123:spiral 3.50%; conf 2.1 / diss 4.2 / collapse 16.3 / quiet 61.7 / unfinished 15.7
- 分布跨 seed 穩定；死亡螺旋皆 <5% PASS。E09 觸發率 2.3%（rare 但可達）。

## P1 — 正典違規 / 必修
（無 L0/L1 硬違規。四問未被解答、A2 僅 E04、A4/A5 部分重合寫法正確、第五定律不確定性在每個 consequence/ending 都保留。查過，正典紅線沒破。）

## P2 — 建議
- **[中信心] 未申報的 Schema 偏離：confirmation 結局門檻**。§11.1/§7.5 寫 `coordinates_confirmed`+insight≥40；實作為 `coordinates_confirmed`+`symbol_found`+insight≥60。多綁一個 flag、門檻 +20 —— 這直接壓低了主結局可達率（見下）。建造者只申報了 E06，未申報此項與 E08。**要求補申報並給合理化理由，否則視為悄悄改正典。**
- **[中信心] E08 門檻偏離**：§11.1 insight≥30，實作 insight≥45（requiredResources）。同上，未申報。
- **[高信心] confirmation 2.2% 過低**：對應小說結尾的主結局，隨機策略下比 dissolution 還罕見。三重門檻（兩 flag + insight≥60）是主因。真人玩家意圖導向雖會拉高，但主結局稀有度不該低於「代價型」結局。建議：門檻回退到規格的 insight≥40、且拿掉 `symbol_found` 強制（或降為擇一），預期可把 confirmation 拉到 8–12%。
- **[高信心] quiet_life 64% 失真**：§11.1 明列為「隱藏線」，隨機下卻是預設結局。根因＝E06-C「什麼都不做」種 `stopped_observing`，而 E06 觸發率 99%、E06 為 onceOnly:false 反覆出現，隨機三選一約 1/3 機率一按就直達終局。真人也會覺得「太容易放下」。建議（純數值/條件層，不動機制）：(a) quiet_life condition 增設 `insight` 或 cycle 下限，讓「放下」需先有投入；或 (b) 把「種 stopped_observing」從 E06-C 移到一個較晚出現的 rest 事件；或 (c) 令 stopped_observing 僅在 maxCycle 結算時判定而非即時終局。任一即可把 quiet_life 壓回隱藏線量級。

## P3 — 吹毛求疵 / 文本
- **[驗證器缺陷，需標注]** flag-leak 檢查（index.ts:347-379）只掃事件層，不掃 endings。`stopped_observing` 實際被 quiet_life 的 `condition.flags` 引用（checkDanglingFlags 有掃 forbiddenFlags 卻沒掃 condition.flags/referenced），故誤報。建造者「1 warning 是誤報」的解釋成立；但這是 validator 真缺陷：修法＝checkFlagLeak 的 referenced 集合併入 endings 的 condition.flags/forbiddenFlags。**建議修 validator 而非長期容忍誤報。**
- 文本最弱三段（給方向，不代改）：
  1. E04 frame 只有兩句「有一個人背對你站著。」相較 §7.3 其餘事件的密度明顯單薄，是全庫最短 frame。方向：補一兩句室內空間的第二人稱現在式感官細節，與 E05「你回到那個室內空間」的描述對齊（現在 E05 比 E04 本體還具體，錨點事件反而最空）。
  2. E08-A consequence「一個大一，一個少三」語感突兀（像口算稿），與周圍文學語調不一致。方向：改為描述性而非算式口吻。
  3. quiet_life 首句「你不是一個戲劇性的決定」主詞錯位（你≠決定）。方向：「這不是一個戲劇性的決定」。

## E06 required 改動裁決建議
- 事實：§11.1 E06 required=`reality_bleed`（語義＝現實滲透已發生後才在現實層看到異常）；實作改為 `cube_witnessed`，且 probabilityModifiers 保留 reality_bleed:30。
- 語義評估：**改動破壞了 §11.1 的因果前提**。E06 本意是「滲透主線」的果——前提是 reality_bleed 已種下。改成 cube_witnessed（Cycle1 幾乎必得）等於第3 Cycle 起、reality_bleed 尚未發生就能觸發，E06 的 stateModifier 甚至寫「這已經是本週第三次了…觀測世界元素開始在現實層出現」——但此時玩家可能根本沒有 reality_bleed，文本在說一件設定上還沒發生的事。這是 L1/§11.1 語義漂移，非單純觸發優化。
- 裁決建議：**還原 required=`reality_bleed`**。若擔心觸發率過低（E06 現 99% 是因為門檻被放寬），正確做法是調 baseProbability / probabilityModifiers，而非放寬 required 前提。若堅持保留 cube_witnessed，則 E06 的「本週第三次…現實層出現」stateModifier 必須改成僅在 reality_bleed 活躍時才顯示（移進 reality_bleed 的 stateModifier，frame 保持中性），否則文本自述與旗標狀態矛盾＝L0 敘事一致性風險。**傾向前者（還原）。**

## 結局分布調整建議（彙總，數值層）
1. quiet_life：加 gate（insight≥20 或 cycle≥8），或延後 stopped_observing 的植入點 → 目標 20–30%。
2. confirmation：門檻回 insight≥40、symbol_found 改非強制 → 目標 8–12%。
3. 兩項合計釋出的機率會自然回流 unfinished/collapse/dissolution，維持代價型結局張力。
4. 重跑 1000×3 seed 驗證死亡螺旋仍 <5%、五結局仍全可達後再入庫。

## 未申報偏離總帳（要求建造者補交代）
E06 required（已申報）、E08 insight 門檻 30→45、confirmation 結局 +symbol_found & 40→60。後兩者建造者宣稱「正典紅線自查全過」時未提，屬 R2 驗證不完整。
