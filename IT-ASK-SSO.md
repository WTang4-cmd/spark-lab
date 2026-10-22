# IT ask · Single sign-on for Spark Lab

**Why this document exists**: Spark Lab records who decided what. It currently cannot, because
nobody is signed in and every name is typed by hand. This is the one ask that fixes it.

---

## The email to send

**Subject:** Spark Lab (CHG Well Construction) — request to reuse the existing SSO pattern

Hello,

I am building Spark Lab, an internal portal for CHG Well Construction. It captures ideas,
runs them through prioritisation and a six-week experiment, and records each decision with
the person who made it.

**The problem:** a decision record is only worth something if the name on it is real. Today
there is no sign-in, so the person scoring a record types their own name into a box. That is
a self-declaration, not an audit trail, and it is the part of the design I cannot finish
without you.

**What I am asking for:** the standard SSO sign-in for an internal web application, so that
when a colleague opens the portal their identity — and only their identity — is attached to
everything they do.

**What I am asking for, plainly:** please point me at **whatever the standard internal pattern
is** for SSO on a small internal web app, and the registration it uses. I do not need
anything built for this. If a standard pattern exists — and I assume it does, because every
internal tool has to sign people in somehow — I would like to be a consumer of it.

**What I need technically** — and I will do all of this myself if you tell me which
registration to use:

| Item | Detail |
|---|---|
| Protocol | OIDC / SAML, whichever is standard here |
| Claims needed | the user's email (UPN) and display name. Nothing else is required to start |
| Claims nice to have | group or role membership, if groups already exist for the business lines (WCD / WCF / WCM / WCE) |
| Where it lands | a single authenticated identity on each request |
| Hosting | an SLB-managed server, not a laptop, once approved |

**What I am not asking for:** no new identity provider, no new directory, no user provisioning
from your side. I am asking to be a consumer of what already exists.

**What I can answer myself** if it helps: the app is a static front end and a small Node
service. I control both, so the redirect URI, the session handling and the role mapping are
mine to build. I only need the registration and the claim names.

Thank you — happy to walk through it in ten minutes if that is faster.

---

## 为什么这么写

**邮件里完全没有提沙特,也不要提。** 你担心得对 —— 沙特那位现在是 Asia VP,提"我想学他们"
风险大于收益,而收益本来就是零。

**不需要提。** 你需要的只是一句"这里做内部工具的标准方式是什么"。**这个问题本身完全正常** ——
每个内部系统都要签人。IT 会告诉你标准路径,如果 IT 自己提到别的区域,那是他们说的,不是你提的。

**关键认知:"有先例"这个信息对你的价值,是让你知道这件事可行 —— 不是让你拿来当论据。**
知道就够了,不用引用。

**"我自己做" 被反复强调** —— IT 最怕的是"又给我一个要运维的系统"。这个邮件说的是:
给我注册和字段名,剩下的我全包。

**技术细节用表格给了 6 行就够。** IT 不需要读长文档。

---

## 怎么找到 IT

按成功率排序,不是按流程正规度:

### 1. 先问沙特那套是谁做的(最快)

这是唯一一条**几乎不会失败**的路。你已经知道那个系统存在,那就一定有人负责它。

问法:**"那个门户的 SSO 是谁做的?我想复用同样的方式。"**

**为什么最快**:对方不需要评估风险,只需要告诉你一个名字或者一个注册名。而且一旦走通,
你后面所有事都在"已批准的模式"里。

**找谁问**:告诉你沙特 portal 的那个人 —— 或者任何用过它的人,顺着他问 IT 对接人。

### 2. 本地 IT business partner(次快)

SLB 通常每个站点有对口的 IT BP。**他不一定能批,但他知道该找谁。**

问法:**"我要做一个内部网页工具,需要 SSO。流程是什么?谁批?"**

### 3. IT Service Desk / 服务单

正规入口。**慢,但留痕。** 如果前两条都问不到,走这条。

关键:**工单标题写 "SSO for internal web app — reuse existing pattern"**,不要写"申请新系统" ——
那会被分到完全不同的队列。

### 4. ACE(已经在联系)

你已经有 `IT-RESPONSE-ACE.md` 在跟 ACE 谈 AI 接口。**顺带问一句 SSO 该找谁。**

ACE 是 AI 团队,不一定管身份,但他们肯定知道内部工具的接入流程。

### 5. 通过 DGM 往上推(最后手段)

如果上面都不通,**这不是技术问题,是优先级问题** —— 那就该由 DGM 说"这个要做"。

**但这个不该是第一步。** 先用第 1 条 —— 90% 的情况下,问对人五分钟就解决了。

---

## 给你的判断

**不要等着 SSO 才继续做事。** 它挡住的只有"署名",不挡住:

- 结构化采集
- 评分和决策逻辑
- 试验和验证流程
- 收益核算

**这些都已经是真的。** SSO 接上之后,只是把现在**手填的名字**换成**会话里的名字** ——
数据模型不用改,因为接缝已经留好了(`actor || patch.decided_by`)。

**所以推进顺序是:先演示,拿到 DGM 的认可,再拿这个认可去要 IT 的资源。**
现在去要 SSO,你是一个人在要。演示之后去要,你背后有一个业务需求。

---

## 演示时怎么处理这个问题

到评分区时,主动说这一句:

> *"These names are typed in today, because there is no sign-in yet. That is the one piece
> I need from IT — and the Saudi portal already does exactly this, so it is a reuse, not a
> new build."*

**主动说 = 你已经在管这件事。被问出来 = 系统有漏洞。** 同一件事,两种观感。
