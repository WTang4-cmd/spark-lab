# 六个要素 —— 替代"六页"

**用户的提议:** 6 页能不能直接改成 6 个 factors?

**能。而且比"6 段"好。**

---

## 一、为什么 factor 比 section 好

**段落可以重叠,要素不能。**

**要素是一个问题。两个问题是同一个,那就是一个问题。** 而两段可以写同一件事 ——
**这正是我们现在实际发生的情况**(见 `SIX-PAGER-SECTIONS-DESIGN.md`:Problem Statement 打印 current_state)。

**所以"六要素"自带一个段落不具备的性质:它逼你把重复合并掉。**

---

## 二、六个要素

| # | 要素 | 回答什么 | 由哪几段合并 |
|---|---|---|---|
| **1** | **Problem and evidence** | 什么问题、怎么知道的、**试过什么** | Problem + Current State + Lessons Learned |
| **2** | **What changes** | 会变成什么样、对谁 | Future State |
| **3** | **What it's worth** | 值多少:成本、收入、工时 | Business Value + Cost Reduction + Revenue |
| **4** | **What it takes** | 要什么资源、怎么走、谁负责 | Resources + Implementation Path |
| **5** | **What could go wrong** | 会怎么失败、怎么兜住 | Risks |
| **6** | **How we'll know** | 怎么判断成了 | Success Metrics |

### 第 1 条是关键设计

**把 "Lessons Learned" 和 "为什么不用现成的" 折进 "Problem and evidence" 里。**

**理由:** "怎么知道的" 和 "试过什么" 是同一个问题的两面。
**而 "为什么不用现成的",答案就是 "我们试过"。**

**Amazon 把 Lessons 单列,是因为它的备忘录要给一个不熟悉背景的读者。**
**我们的评审是同一批人,他们知道试过什么 —— 所以它属于"evidence",不属于独立章节。**

---

## 三、Tenets 放不进去,而这是一条信息

**Tenets 不是这个项目的一个要素,是对这个项目的一个约束。**

| | 要素 | 约束 |
|---|---|---|
| 生命周期 | 只在这一份文档里 | **每个门禁都生效** |
| 例子 | "值多少钱" | "不因为想上线而先接外部服务" |
| 该放哪 | **文档** | **记录(record)** |

**建议:Tenets 放在记录上,不进六要素。**

**如果一定要放进去,那就是七个** —— 也可以,只是它和另外六个不是同一类东西,
评审时会被当成"又一个要填的框"。

---

## 四、这样一改,门禁检查表自然成立

**六个要素,每个只有三种状态:**

```
answered        有答案,而且有依据
needs_author    机器写不出,等人填
not_answered    空着
```

**这和 I1–I9 是同一个模式。不需要新发明。**

**而 PDF 的 DRAFT 状态就自动成立了:**

> 六个要素里几个 `needs_author`,页脚就写几个。

---

## 五、要素 → 记录字段的映射(可行性核对)

| 要素 | 记录里的字段 | 引擎能写吗 |
|---|---|---|
| 1 Problem and evidence | `problem_statement` `current_state` + 人工补"试过什么" | **部分** |
| 2 What changes | `proposed_solution` | ✅ |
| 3 What it's worth | `business_value` `cost_reduction_potential` `revenue_potential` `expected_time_savings` | ✅ **但只能是"等级"或作者写过的数字** |
| 4 What it takes | `complexity` `assessment` + 人工补"谁负责" | **部分** |
| 5 What could go wrong | `risk` | ✅ 等级,说明需人工 |
| 6 How we'll know | 人工 | ❌ **引擎完全没有这个信息** |

**第 6 条是最该注意的:引擎不知道"怎么算成功"。** 现在文档里那段 Success Metrics 是模板话,
**而它恰恰是 DGM 最会追问的一条。**

---

## 六、要做的改动

| # | 改动 | 范围 |
|---|---|---|
| 1 | `_buildSixPager` 的 11 段 → 6 要素 | 生成器 |
| 2 | 每要素带 `state: answered / needs_author / not_answered` | 生成器 + 数据 |
| 3 | 记录上增加 `tenets`(跨门禁) | 记录 schema |
| 4 | PDF 页脚显示未完成要素数 | 打印样式 |

**1 和 2 是同一件事,改生成器。3 是 schema。4 是样式。**

**风险提示:3 改记录结构,要迁移已有 5 条记录(补空 tenets)。** 这是唯一要小心的一步。
