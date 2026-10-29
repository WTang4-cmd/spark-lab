# 六页文档 —— 段落设计(给"自动生成 PDF"用)

**问题:** 11 段比 Amazon 的 6 段复杂;加 3 段变 14;FAQ 对油田行业陌生;而最终要自动生成 PDF。

---

## 一、不是段数问题,是重复问题

**实测代码里有一处直接重复:**

```js
{
  key: 'problem_statement', title: 'Problem Statement',
  body: [r.problem_statement === d.problem_statement ? d.current_state : r.problem_statement,
         d.current_state]
}
```

**当记录的 problem 与引擎推导的一致时,Problem Statement 打印的就是 `current_state`。**
**两段说同一件事 —— 而且它们挨着。**

**三处真实重叠:**

| 重叠 | 性质 |
|---|---|
| **Problem / Current State** | **同一段话**(代码可证) |
| **Business Value / Cost Reduction / Revenue Opportunity** | 都是价值,拆成三段 |
| **Resources Required / Implementation Path** | "要什么"和"怎么走"互相引用 |

**11 段里有 3 段是重复的 → 合并后 8 段。**

---

## 二、合并后的结构(7 段)

```
1  Executive Summary
2  Problem and Current State        ← 合并
3  Future State
4  Business Value                   ← 成本 + 收入 + 工时,一段三个数
5  What It Takes                    ← Resources + Implementation
6  Risks
7  Success Metrics
```

**加上 Tenets 和 Lessons Learned → 9 段。**

**为什么 9 段不算多:** Amazon 那六段是**论证**,要说服人;我们这份是**商业论证**,
要回答问题。**问题本来就比论点多个三四个。**

**但前提是每一段回答一个不同的问题。** 现在的 11 段里有三段回答的是同一个。

---

## 三、FAQ 对油田行业陌生 —— 内容对,标签错

**用户判断:FAQ 这个形式对油田行业比较陌生。**

**同意。而在油田语境里,FAQ 读起来像供应商发来的宣传材料。**

**但 FAQ 想干的事,在油田评审里是标准的:**

| Amazon 的 FAQ 在问 | 油田评审会问的 |
|---|---|
| 客户会问什么 | **怎么保证不耽误生产?** |
| 为什么不那样做 | **为什么不用现成的?** |
| 失败怎么办 | **出了事谁负责?** |
| 成本多少 | **HSE 怎么过的?** |
| — | **现场的人愿意用吗?** |

**内容一模一样,只是没人管它叫 FAQ。**

**建议改名,三选一:**

| 名字 | 语域 |
|---|---|
| **Anticipated questions** | 中性,最接近原文 |
| **Questions the panel will ask** | 明确指向评审,最具体 |
| **Challenges and answers** | 最像油田文档 —— **评审提的是"问题"不是"疑问"** |

**我倾向第三个。** 但它要你定 —— **因为这是给 CHG 的人看的,你的语感比我的准。**

---

## 四、既然系统要自动生成 PDF,那么关键问题是:能生成的部分之外的怎么办

**这是最要紧的一节。**

**有三样东西,引擎永远生成不出来:**

| 部分 | 为什么 |
|---|---|
| **Tenets** | "宁可吃亏也不让步的东西"是价值判断 |
| **Lessons Learned** | 涉及已经发生过的事 |
| **Anticipated questions** | 要回答"我们放弃了什么" |

**而 PDF 是"看起来完成了"的东西。** 所以有一个陷阱:

> **如果生成的 PDF 里这三段是空的,读者会以为漏了;如果是编的,读者会当真。**

**两种都糟。**

### 建议:PDF 分两种状态

```
① DRAFT(现在就能生成)
   全部段落,但三块人工内容显示为明确的占位:
   ▸ TENETS — not yet written. The author must state what this
     work will not compromise on.
   而不是空着,也不是编一段

② FINAL(三块填完之后才可生成)
```

**这个设计的三个好处:**

**① 缺口是可见的** —— 一份 PDF 里有几处方框写着"还没写",没人能假装它完成了

**② 它给了作者一个明确任务** —— 不是"你完善一下",是"这三段你写"

**③ 它让"六页"这个承诺变成真的** —— 因为填完的那份确实是六页,而现在这份只是排版好的骨架

**一条具体的做法:** DRAFT 的页脚印上

> **DRAFT — 3 sections await the author.** 

**页眉页脚是每页都会出现的,所以缺口藏不住。**

---

## 五、所以要做的事,按顺序

| # | 事 | 影响 |
|---|---|---|
| 1 | **合并三处重复**(11 → 8) | 少三段废话,而且不再自相矛盾 |
| 2 | **加 Tenets 和 Lessons**(8 → 10 段,其中 7 段可生成) | 补上引擎编不出来的两块 |
| 3 | **FAQ 改名**(按你选的那个) | 同一个东西,换个油田听得懂的名字 |
| 4 | **PDF 分 DRAFT / FINAL** | 让缺口可见,而不是靠自觉 |

**1、2、3 是内容和结构,4 是生成逻辑。**

**4 是最容易被忽略的,也是最容易让整件事变成"看起来做完了"的。**

---

## 六、一句话

**11 段不复杂,重复才复杂。9 段不冗长,因为每一段回答一个不同的问题。**

**而"自动生成 PDF"真正要决定的是:机器写不出来的那三段,是藏起来,还是亮出来。**
