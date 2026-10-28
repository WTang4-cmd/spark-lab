# ACE 集成通道 —— 更正与工单

**上一轮结论作废。** 我说过"ACE 没有 API,所以去问别的端点"。**这是错的。**

---

## 更正

| 我之前写的 | 实际情况 |
|---|---|
| ACE 不提供接口,是产品形态死路 | **有集成职能、有 API 路线图、有正式申请流程** |
| 该换方案 | **该走流程** |
| 问 Hatem | **问错团队了** |

**关键的一句:**

> **"The ACE integration and API roadmap are jointly owned by the Digital Enterprise Systems (DES) and Data & Analytics (D&A) teams in Pune."**

**一个存在"API roadmap"的产品,不是"没有 API",是"接口还没有对外开放或公开。"**

**这两件事的应对完全不同 —— 前者要换方案,后者要提工单。**

---

## 我们一直在问错人

```
Hatem                → ACE Product Owner      管产品
DES + D&A (Pune)     → 集成与 API 路线图      ← 该问这里
IT Digital Enablement / AI Governance → 治理
```

**Hatem 回答"没有 API",在他的职责范围内是对的** —— 他管产品界面,不管系统间集成。**他建议用 Workspaces,是因为那是产品能力范围内的用法。**

**而集成有一条正式的 ESM 通道,我们一次都没走过。**

---

## 隐私问题有了具体入口

**答复里提到:** *"Governance support: IT Digital Enablement pillar; AI Governance — Aligned with Controlled AI Tools principles."*

**`Controlled AI Tools` 很可能就是那份治理登记的名字。**

**所以隐私问题该这样问:**

> "Is ACE registered under **Controlled AI Tools**, and what does that registration record about prompt retention and access? If there is a completed assessment, please link it."

**比"提示词存哪"好问得多** —— 它指向一个具体的登记项,而不是让对方向你解释整个系统。

---

## 先别提工单 —— 先问一个名字

**用户的判断是对的,而且这一点很容易被忽略:**

> **上一张单的路径就是:服务台解决不了 → 升级给产品负责人。再提一张,大概率还是这条路径。**

**所以"再提一张单"本身不是解法。** 但两件事要分开:

| 写法 | 会去哪 |
|---|---|
| "我需要 ACE 的帮助",或业务应用选错 | 服务台 → 升级 → Hatem |
| **"集成/API 请求,按 ACE 文档归 DES & D&A Pune 所有"** | **有机会直接进集成组** |

**关键在"点名"。不点名就按默认路由走。**

**而更好的做法是不参加抽签。** 已经有一条到 Hatem 的直接通道,那就用它问一句:

### 给 Hatem 的短信(不是提问,是请求转接)

> Hi Hatem,
>
> One follow-up, and it is a small one.
>
> I understand from the ACE documentation that the integration and API roadmap sits with the Digital
> Enterprise Systems and Data & Analytics teams in Pune, rather than with the product. Before I raise
> another ticket — the last one came to you, which is probably where it would land again — could you
> point me at the right person on that side, or forward the request to them?
>
> The ask is one page and I have attached it. One stateless call: text in, thirteen fields out. Nothing
> bespoke, and not urgent.
>
> If it is simpler to say "there is nothing on the roadmap, stop asking", that is a perfectly good
> answer and it closes the loop for me.
>
> Best regards,
> Tang Wei

**为什么这封比工单好:**

**① 它承认了路由问题,而不是假装没有。** *"the last one came to you, which is probably where it would land again"* —— 这句话让他知道你不是在浪费他时间。

**② 它给了一个不用帮忙的出口。** *"If it is simpler to say there is nothing on the roadmap, that is a perfectly good answer"* —— **允许对方说 no,回复率会高得多。**

**③ 它请求的是转接,不是解答。** **转接是他一秒钟能做的事;解答需要他去问别人。** 求小的,得到的多。

---

## 隐私问题完全不要经过 Hatem

**`Controlled AI Tools` 的登记和保留期,归 AI Governance / Integrity —— 和产品负责人无关。**

**而且这个问题和接口问题最好分开走:**

| 问题 | 走哪 |
|---|---|
| 有没有接口 | Hatem 转接 → DES/D&A |
| 保留期与访问 | **Integrity / Privacy**,独立问 |

**混在一张单里,会被当成一个问题转一圈回到起点。**

---

## 要提的工单

**路径:** ESM → Information Technology → IT – Need Help? → **Create an IT Ticket for Business Application** → Business Application 选 **"Ace (SLB's Internal Generative AI Application)"**

**Short description**

```
ACE integration — programmatic endpoint for an internal web application
```

**Description**

```
We are building Spark Lab, an internal CHG Well Construction portal that captures staff ideas and
structures each one into an Innovation Record of thirteen fixed fields.

We would like ACE to provide the structuring. One stateless call: a paragraph of text in, JSON out
against a schema we supply. No conversation, no retrieval, no agent loop, no memory. It is called
once when a person presses submit, so it sits behind a form rather than in a chat.

We are not asking ACE to build anything bespoke. If an integration route already exists, tell us what
it is. If it is on the roadmap, tell us roughly when and what we should design against in the
meantime.

Two specific questions:

1. Is there a programmatic interface today, or only the UI? If it is on the roadmap, which release.
2. Under Controlled AI Tools, what is recorded about prompt retention and access? We need to complete
   an egress assessment before sending any record content, and that assessment requires knowing what
   happens to the text after the call.

Attached is a one-page interface specification: the request body, the thirteen fields with their
permitted values, a worked example and an acceptance test. It is enough for an engineer to say yes or
no without a meeting.

Not urgent. The portal works today on a deterministic engine; this improves the quality of the
structured fields rather than enabling the product.
```

**Attachment:** `ACE-INTERFACE-SPEC.md` 转成 PDF

---

## 为什么这份工单这么写

**① 让"不紧急"出现在正文里**

*"Not urgent. The portal works today..."*

**这句话会提高回复质量** —— 对方不必为了赶期给你一个仓促答复,而你确实不急。

**② 两个问题分开问,因为归口可能不同**

接口 → DES/D&A;**保留期 → AI Governance**。**同一个工单里问,但分成两条**,便于他们分派。

**③ 主动说"不是要你们定制"**

*"We are not asking ACE to build anything bespoke."*

**这是集成团队最担心的** —— 需求变成开发任务。**先说不是,他们才愿意往下看。**

**④ 附一页纸,而不是长篇**

**工程师看一眼就能答 yes/no**,不用开会。

---

## 现在给 Hatem 的邮件要改

**之前那封问"路线图上有没有接口" —— 那该问 DES/D&A,不是他。**

**给他的信改成知会 + 一句感谢:**

> Hi Hatem,
>
> Thanks — your answer was clear and it led me somewhere useful. I have raised an ESM ticket against
> the Ace business application for the integration question, since I understand the API roadmap sits
> with DES and D&A rather than with the product.
>
> I also understand now why Workspaces was your suggestion: the portal needs the fields inside the
> capture request, and a workspace needs a person in front of it. That is a product-shape question,
> not something you were withholding.
>
> If there is an ACE release where this becomes possible, I would like to know so I can design toward
> it rather than around it.
>
> Best regards,
> Tang Wei

**这封信的作用是收尾,不是提问。** 它让 Hatem 知道你听懂了、没有怪他、而且走了正确的通道 —— **以后需要他帮忙时,他还会帮。**
