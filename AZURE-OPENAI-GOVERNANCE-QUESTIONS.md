# 问 ACE / Copilot 的四个问题 —— Azure OpenAI 能不能用

**背景:** 门户需要一个能被程序调用、返回结构化 JSON、数据不出境的模型端点。
**候选:** ACE Scheduled Prompts(技术上未知)或 Azure OpenAI(技术上确定,政策上未知)。

**下面四个问题按顺序问。第 4 个是决定性的。**

---

## 第 1 问:有没有现成的部署

> Is there an approved Azure OpenAI deployment inside SLB that an internal business application can
> call today — not a proof of concept, a deployed model endpoint with quota allocated?
>
> If yes, link the internal page that describes it and how to request access. If no, say so plainly.

**为什么这样问:**
- **"not a proof of concept"** 挡掉"我们做过试点"这种回答
- **"with quota allocated"** 是关键 —— 有资源不等于有配额
- **"if no, say so plainly"** 让否定答案容易给

---

## 第 2 问:开通流程是什么

> What is the process for an internal application to get access to Azure OpenAI — an ordinary IT
> request, or a separate generative AI review? How long does it typically take, and who approves it?

**为什么这样问:**
- **"ordinary IT request, or a separate generative AI review"** 直接把可能性摆出来,对方不用自己想
- **"how long"** 是你要的第二个日期

---

## 第 3 问:网络能不能通(最容易被忽略的)

> If an application is hosted on a standard SLB-managed server rather than inside Azure, can it reach
> an Azure OpenAI endpoint? Is a private endpoint or VNet integration required, and who arranges it?

**为什么这样问:**
- **很多企业的默认答案是"不能"** —— 这条能提前暴露
- **"who arranges it"** 避免拿到"需要配置"这种没有下文的回答

---

## 第 4 问:政策上允不允许(决定性)

> **Is ACE the only sanctioned route to a generative model for SLB applications, or may a business
> application call Azure OpenAI directly?**
>
> If there is a policy that governs this, link it. If ACE is the only route, say so plainly — that
> is a useful answer and it changes what I build.

**为什么这是决定性的:**

**如果答案是"只有 ACE"**,那么:
- Azure OpenAI **技术上完全可行,但组织上不可用**
- 继续做等于给自己埋一个合规问题
- **这条线应该立刻停,把资源全部放在 ACE 那条路上**

**如果答案是"可以直接调"**,那么:
- 我们有了一条不依赖 ACE 路线图的路
- 剩下的只是流程和时间

**"that is a useful answer and it changes what I build"** —— 这句话让"只有 ACE"成为一个体面的答案,而不是拒绝。

---

## 加问:如果都没答案,找谁

> If you cannot answer these, who owns the decision on which model endpoint an internal application
> should use at SLB?

**在三个技术问题都无解时,问人名比继续问系统有用。**

---

## 怎么读回答

| 回答 | 判断 |
|---|---|
| 给了**内部链接**(wiki / SharePoint / 政策编号) | ✅ **可信** —— 去读文档 |
| 说得详细但**没有链接** | ⚠️ **当"不知道"** |
| **"I don't have access to that information"** | ✅ **好答案**,没编 |
| "generally" / "typically" / "in most cases" | ❌ **在猜** |
| "you should contact the IT service desk" | ⚠️ **等于没答**,但可以顺着问"哪个团队" |

**这和之前 ACE 的表现一致:** 它能答产品行为,答不了架构和治理。**Copilot 可能对 IT 政策知道得多一些,但同样要链接。**

---

## 一次问一个

**四个一起发,会得到一段总结。总结是最容易编的东西。**

**按 4 → 1 → 2 → 3 的顺序问也可以** —— 因为第 4 问如果答"只有 ACE",前三个就不用问了。
