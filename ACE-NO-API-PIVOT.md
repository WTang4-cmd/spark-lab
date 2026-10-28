# ACE 没有 API —— 转向

**ACE 的答复:** *"Ace is designed for human interaction through its UI (Teams, Web app, Mobile app), and
there is no published/documented API or developer interface for internal system-to-system calls."*

**这条答复是一句否定,而且和我们看到的其他证据一致**(Hatem 一直推荐 Workspaces),所以按它的事实处理。**但它没给链接,所以按我们自己的规则,要和 Hatem 确认一句。**

---

## 这意味着什么

**不是"没获批",是"产品不提供"。** 三种情况的应对完全不同:

| 情况 | 应对 | 这一个 |
|---|---|---|
| 有 API,没批准 | 找审批人 | ✗ |
| 有 API,没宣传 | 找文档 | ✗ |
| **设计上就是给人用的** | **换方案或等产品演进** | ✅ |

**所以 Hatem 之前建议 Workspaces 不是敷衍 —— 那是 ACE 唯一支持的用法。** 这一点应该让他知道我们理解了。

---

## 真正的需求不是 ACE

**是一个我们能调用的、已批准的模型端点。**

| 方案 | 数据出境 | 可行性 | 代码状态 |
|---|---|---|---|
| **Azure OpenAI(SLB 租户内)** | **不出** | **最可能** | **`provider: 'azure'` 已支持** |
| 本地模型(Ollama / vLLM) | 不出 | 可行,需运维 | `provider: 'local'` 已支持 |
| ACE | — | **无接口** | — |
| 第三方(OpenAI 直连) | 出 | 最难 | `provider: 'llm'` |

**关键区分:Azure OpenAI 和 OpenAI 是两家服务。** 前者跑在 SLB 自己的 Azure 租户里,数据不出境 —— **这也是你从 KSA 那个 DPM 得到的启发。**

**而且代码里这四种模式都已经留好了位置。** 换供应商 = 改配置 + 写服务端路由,不是重写。

---

## 第二个障碍:ACE 没有数据处理说明

**ACE 自己也答不出提示词存哪、存多久、谁能读、是否用于训练。** 它找到的只有 SLB 的**通用**隐私政策,没有 ACE 专门的。

**这一条比"没有 API"更严重,而且两者独立:**

| 障碍 | 性质 | 怎么解决 |
|---|---|---|
| 没有程序化接口 | 用法不支持 | 换端点 |
| **没有数据处理说明** | **治理空白** | **换端点也要问同样的问题** |

**为什么它卡住我们自己的规则:**

架构里的 **I8** 要求任何记录内容流向外部服务时,有一份 `egress_assessment`,内容包含:什么内容送过去、依据什么分级、**之后怎么处理**。

**第三个问题现在没有答案。** 所以这份评估填不出来 —— 只能写"retention unknown",而那不是评估,是待办。

### 正确的问题不是"存在哪"

**ACE 答不了,那要问写政策的人。要问的是:**

> **"Is there a completed DPIA or privacy assessment for ACE that covers prompt retention and use?"**

**为什么这个问法更好:**

| 答案 | 意味着 |
|---|---|
| 有 | 那份文件里有全部答案,不用问 ACE |
| **没有** | **ACE 还没走完隐私评估 → 不该承载记录内容** |

**问谁:** 不是 Hatem,是 **Integrity / Privacy** 那条线 —— ACE 给的链接本身就指向 `IntegrityPortal` 和 `MH-EthicsCompli`。

### 一个未经验证的参照

**Azure OpenAI 企业部署的公开说法是"默认不用客户提示词训练,滥用监控可配置"** —— 正好补上 ACE 缺的那块。

**但不作为依据。** 那是微软的通用政策,SLB 自己的部署可能有不同配置。**同样要问:"有没有针对我们这套部署的隐私评估?"**

---

## 这一条对项目意味着什么

**真正的结论不是"ACE 不好",而是:**

> **任何要承载员工提交内容的 AI 服务,都必须先有一份说得清去向的说明。** 这句话对 ACE 成立,对 Azure OpenAI 也成立。

**而我们的门户现在不做任何 AI 调用,所以不受影响** —— 它的确定性引擎把流程跑通了。**这也说明了为什么"先把不依赖 AI 的部分做完"是对的。**

---

## 给 Hatem 的邮件

**只问两件事,而且都不催他。**

> Hi Hatem,
>
> Thank you — that is the clearest answer I have had, and it settles the integration question. To
> confirm my understanding: ACE is a UI product with no published API for system-to-system calls, so the
> structuring I described cannot be built on it as it stands, regardless of approval.
>
> That leaves two questions, and both are quick.
>
> **1. Is a programmatic interface on the ACE roadmap?** If it is, I would rather design toward it and
> wait than build against something else. If it is not, that is a useful answer too and I will stop
> asking.
>
> **2. If not ACE, which model endpoint should a business application use here?** The pattern I am aware
> of is Azure OpenAI inside the SLB tenant, because the data then stays in the estate and the egress
> question does not arise. Is there an approved deployment, and who do I ask for access?
>
> For context on why a Workspace does not fit: the portal needs the structured fields back inside the
> same request that captures the idea. A person opening a workspace, pasting a paragraph and copying the
> result back adds a step to capture rather than removing one, and capture is the problem I am trying to
> solve. I understand now that this is a product-shape issue rather than an access issue.
>
> One thing for completeness: the portal works today on a deterministic engine. The model improves the
> quality of the structured fields — the gap is real, the deterministic engine writes generic prose —
> but nothing about the portal depends on your answer to ship.
>
> Best regards,
> Tang Wei
> Spark Lab · CHG Well Construction · WTang4@slb.com

---

## 为什么这样写

**① 先说"这是最清楚的答案"**

**对方给了一个否定答复,你感谢它 —— 这会让后面的两个问题更容易得到回答。** 而且这是真的:一个明确的"没有"比三个月的"再看看"有用。

**② 第 1 问给了"如果不在路线图上"的出口**

*"If it is not, that is a useful answer too and I will stop asking."*

**这句话让对方可以毫无负担地说"没有"。** 否则他会倾向于模糊回答,避免让你失望。

**③ 第 2 问才是真正的请求**

**而且它把 ACE 摘出去了** —— 你不是在说"你们不够好",而是在问"那该用哪个"。

**④ 主动承认 Workspaces 是产品形态问题**

*"I understand now that this is a product-shape issue rather than an access issue."*

**这一句会改变他对你的判断** —— 从"这个业务方一直没听懂"变成"他听懂了,而且没有怪我"。

**⑤ 主动说"不阻塞上线"**

**这是最有力的一句。** 它让整个请求从"求你"变成"告知进度",而你手上确实有一个能跑的版本。

---

## 对 DGM 怎么说

> "ACE has no programmatic interface — it is a UI product. That is not an approval issue, so no amount of
> escalation changes it. The question is now which approved model endpoint we should use, and the standard
> answer is Azure OpenAI inside our own tenant, which also keeps the data in the estate. The portal works
> today without any model; this only affects the quality of the structured fields."

**注意最后一句。** 不要把"AI 没接上"说成"项目没完成" —— **它是不一样的两件事,而且后者不成立。**
