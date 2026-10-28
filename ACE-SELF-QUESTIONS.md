# 问 ACE 自己的问题

**一次问一个,不要一次全发。** 一次问一个,它才会去查;一次发七个,它会写一段总结 —— 而总结就是最容易编的东西。

**每个问题都要链接。没有链接的答案,当"不知道"处理。**

---

## 最想问的一个

> **"Is ACE designed to be called by another system, or only by a person using the interface?"**
> **If there is an API for internal applications, link the documentation. If there is not, say so plainly.**

**为什么这个最重要:**

**它决定我们面对的是"产品缺口"还是"文档缺口"。**

| 答案 | 意味着 |
|---|---|
| **有 API,只是没宣传** | 这是发现的问题 → 找到文档就能做 |
| **没有,设计上就是给人用的** | 这是产品决定 → Hatem 必须往上推,不是他能定的 |
| **有,但要单独开** | 这是流程问题 → 问开通周期 |

**这一个答案,决定后面所有对话的性质。**

---

## 其余六个

### 1. 数据到底出不出境(最关键的技术问题)

> "Where does ACE run in SLB terms — which Azure tenant and subscription? And when ACE calls GPT, Gemini or Claude, is that call made from inside the SLB tenant, or to the model providers' own endpoints?
>
> Please link the internal document that states this rather than summarising it."

**为什么问:** 如果模型也在 SLB 租户内,**整个 egress assessment 可能不需要** —— 这是最省事的一条路。

**注意:** 这问题的答案必须是"哪个租户",不是"安全的"。

### 2. 提示词存不存

> "When I type a prompt into ACE, where is it stored, for how long, and who can read it? Is it used for model training or evaluation? Link the data-handling or privacy statement for ACE."

**为什么问:** 我们的门户外传的是员工写的想法描述。**如果这些进了 ACE 的训练或评估集,那是一个必须提前知道的事。**

### 3. 能不能固定模型

> "Can a caller pin a specific model — for example GPT 5.2 rather than Auto? If Auto is used, how is the routing decided, and is the same input guaranteed to route to the same model twice?"

**为什么问:** 我们的输出是 13 个固定字段。**路由变化会让字段数或枚举值漂移。**

### 4. 支不支持结构化输出

> "Does ACE support structured output — a JSON schema supplied with the request, or a JSON mode? Link the API reference section if it exists."

**为什么问:** 这是我们的硬需求。**提示词凑出来的 JSON 和 schema 约束出来的 JSON,可靠性差一个数量级。**

### 5. 认证模型

> "If an internal application calls ACE, how does it authenticate — a service principal, an API key, managed identity? Whose credential is it, and how is it rotated?"

**为什么问:** 决定我们的服务端怎么写,也决定这台服务器要不要存密钥。

### 6. 找谁

> "Who owns the ACE integration and API roadmap, and what is the process to request access for an internal SLB application?"

**为什么问:** 有时候问对一个名字,比问对十个技术问题有用。

---

## 怎么读它的回答

| 它的回答 | 你的判断 |
|---|---|
| 给了**wiki 链接或 API 文档** | ✅ **可信** —— 去读文档,不要读它的总结 |
| 描述得很详细但**没有链接** | ⚠️ **当"不知道"处理。** 越详细越可疑 |
| **"I don't have access to that information"** | ✅ **这是好答案** —— 至少它没编 |
| 说"generally"、"typically"、"in most deployments" | ❌ **这就是在猜** |

**这和我们在门户里定的规则是同一条:** `observed` 和 `stated` 要分开。**ACE 说的"我记得是这样"和文档写的"是这样",不是一回事。**

---

## 一个附带收获

**如果你问第 1 条它答不上来,那本身就是信息** —— 说明 ACE 的架构细节不在它的知识范围里,那么"Hatem 说底层是 GPT"这种转述也不能作为依据。

**这时候更该问 Thao 或 Azure 平台组,而不是继续问 ACE。**
