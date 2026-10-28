# DPM 注册 — 填表方案

**结论先行:这是整条链上真正的瓶颈,而且它是一张 ESM 工单。**

```
DPM 工单(36 字段,排队,以月计)
   ↓ 拿到 EAR-AA-xxxx
Entra ID 应用注册(必须填 DPM 编号,否则 "DPM ID not found")
   ↓ 拿到 client_id
OIDC 代码 + 真实登录
   ↓
SAQP + 托管
```

**代码不是关键路径。DPM 工单是。**

---

## 一、"Register 哪个"

DPM 首页 → **Registration** 悬停,三个选项:

| 选项 | 用途 | 我们 |
|---|---|---|
| **Register an Application** | 一个应用 | ✅ **就这个** |
| Register a Software Model | ML 模型 | ✗ |
| Register a Data Flow | 数据流 | ✗ |

**点进去之后注意:** 它**不在 DPM 里完成**,而是打开一张 **ESM 工单**(ServiceNow):
`IT & Digital > IT & Digital Service Catalog > Application Support > OS&IT Systems > DPM > Register an Application`

**所以这是一张排队工单,不是一个表单提交。** 你那个走了 3 个月的 DPM,走的就是这条路。

---

## 二、字段怎么填

### 能直接填的

| 字段 | 值 | 说明 |
|---|---|---|
| Application Short Name | `SPARKLAB` | |
| Application Long Name | `Spark Lab Innovation Operating System` | **不能有缩写** —— 所以别写 CHG/WEC |
| Application Type | **Homegrown** | 自建,不是 Commercial Product |
| Architecture Type | **Web Based** | 浏览器访问的 Web 应用 |
| Deployment Type | **SLB Hosted** | 目标形态 |
| Install Status | **Implementing (In Development)** | 还没上线 |
| Application Users | **SLB Only** | 内部同事 |
| **Data Classification** | **Internal (Private)** | 存的是员工写的想法描述,**不是**客户数据 |
| **Customer Data Classification** | **No Customer Data** | 属实,而且这一条选错会引来一堆审查 |
| Vendor / Publisher | 留空 | 自建 |
| Expected Go Live Date | 待定 | 或填你预期的时间 |

### 只有你能填的

| 字段 | 为什么只有你 |
|---|---|
| **Application Owner** | 你 |
| **Business Owner** | **应该是 DGM** —— 这是治理声明,不是随便填个名字 |
| **Portfolio / Portfolio Owner** | 你们属于哪个产品组合 |
| **Org Unit** | 组织单元 |
| **ValueStream / DigitalOffering** | 归属的价值流 |
| **Business Capability Provided by Application** | 这个应用支撑哪个业务能力 |
| Application URL | **取决于 Q4 的域名回复** |

### 三个需要想清楚的

**① Hosting Operating Model**

选项:`Self Managed` / `D&I` / `Digital Development` / `Third Party Managed` / `Customer Managed`

**这一项直接决定谁来运维。** 选 `Self Managed` = 你的团队自己扛;选 `D&I` = IT 扛。**这和 SAQP 第 6 问是同一个问题**,答案必须一致。

**② Application Deployment Scope**

选项:`Global` / `Global With RU Restriction` / `Russia Only`

**SLB 的标准答案大概率是 `Global With RU Restriction`**(出口管制)。**但我不替你选** —— 选错的后果比问一句大得多。

**③ Primary Software Model**

这里填的是**模型**,不是应用。如果不涉及 AI 模型,应该留空 —— 我们目前只用 ACE 做结构化,不拥有模型。

---

## 三、建议:先问一句,再填表

**在提交这张 36 字段的工单之前,值得先问 DPM 支持组(`A&I-ITSYS-DPM-L2`)一句:**

> "We are registering an internal CHG Well Construction tool. Before I submit the application registration, two
> things: (1) is there an existing portfolio or value stream that a Well Construction innovation tool should
> sit under, and who owns it? (2) For a self-built internal web app with no customer data, which Hosting
> Operating Model is expected — Self Managed or D&I?"

**理由:** Portfolio / ValueStream / Business Capability 这三项是**多选下拉**,选项是 SLB 内部的组织结构。**填错了要么被退回,要么归错部门,以后查都查不到。**

**一句提问省下的返工,比一次退回来的工单少得多。**

---

## 四、这件事怎么跟 DGM 说

**别说"下周就能上线"。**

> "The application works. The blocker is the DPM registration — it is a 36-field service request, and the
> Entra ID registration it unlocks cannot be filed until I have a DPM ID. My own experience with a similar
> DPM is three months in the queue. **The code is not what is holding this up.**"

**这句话准确,而且它把"为什么还没上线"从技术问题变成流程问题** —— 后者是 DGM 能推动的,前者不是。

---

## 五、先例:WEC KSA CI Project Portal(EAR-AA-30318)

**这是最接近的同类应用** —— WEC 的 CI 门户,已上线。它的 DPM 记录可以直接照抄。

### 照抄这些

| 字段 | 值 |
|---|---|
| Application Type | **Homegrown** |
| Architecture Type | **Platform Application** |
| Deployment Type | **Third Party Hosted** |
| Hosting Operating Model | **Self Managed** |
| SaaS | **False** |
| SLB Data Classification | **Internal (Private)** |
| Customer Data Classification | **No Customer Data** |
| Application User | **SLB Only** |
| Domain / Category | **Quality / Integrity Assurance** |
| Business Capability | **Performance Improvement** |
| Business Criticality | **R2 (Risk to Integrity)** |
| Cyber Security Risk | **Tier-4 (Very Low)** |
| Authentication Method | **Entra ID** |
| Application URL | **待定** —— 见下方说明 |

**`Hosting Operating Model = Self Managed` 是最有价值的一条。** 沙特团队自己运维,不交给 D&I —— **SAQP 第 6 问的答案有先例了,而两处必须一致。**

**`Business Capability = Performance Improvement`** 是三个最难填的字段之一,这里直接有了答案。

**关于 Application URL:那个字段填的是 `https://wec.ci.slb.com/`,但据用户确认该域名并不存在。**

**所以那是一个填过的字段,不是一个可用的事实。** 它可能是历史值、占位值,或者记录没更新。

**教训:DPM 里的字段是某人填进去的声明,不是活的事实。** 这和"160 小时"是同一类错误 —— 把记录值当成了观察值。

**可作为参考的只有一点:** 形态是 `*.slb.com` 下的主机名,不是 host:port。**具体叫什么,要问 IT,不能从别人记录里抄。**

### 一个要注意的差别:Spark Lab 不只是一个 CI 门户

**KSA 那个是纯 CI 门户,所以它填 `Domain = Quality`。**

**Spark Lab 覆盖三条线:CI、HTC、Double the Value。** 前两条大概率还在 Quality / Performance Improvement 下,**但 Double the Value 是面向客户和收入的**,不属于 Quality 域。

**所以 Domain / Category 这一项不能照抄,要自己判断:**

| 选项 | 后果 |
|---|---|
| 照抄 `Quality / Integrity Assurance` | 简单,但可能把"Double the Value"类项目归到了错的域 |
| 选一个更宽的域 | 更准确,但可能触发不同的 Portfolio Owner 和审查路径 |

**建议在工单里问一句:**

> "The closest precedent I have is a WEC CI portal registered under Domain Quality / Business Capability
> Performance Improvement. This portal also covers HTC and Double-the-Value workstreams — is Quality the
> right domain, or should it sit somewhere broader?"

**这一句比填错强:** Domain 决定 Portfolio、决定 Business Portfolio Owner、决定审查走谁。**填错以后要改,比现在问一句麻烦得多。**

### 需要改的

| 字段 | KSA 的值 | Spark Lab |
|---|---|---|
| Short Name | WEC KSA CI Project Portal | `SPARK LAB` 之类 |
| Application URL | `https://wec.ci.slb.com/` | **待 Q4 回复**,但形态是确定的 |
| PI Type | LSPI | **大概率更低** —— Spark Lab 不存个人数据 |

### 他们的资格认证状态(照实记录)

| 项 | 状态 |
|---|---|
| DPQP | **No DPQP Needed — LSPI** |
| NAQP | **Not Started** |
| **SAQP** | **`DPM-QP-033027` — Awaiting Requester Input** |
| Legal Review | `RITM1272985` — **Open** |
| TCC Review | `RITM1358618` — **Closed Complete(2026-09-15)** |

**三条结论:**

**① SAQP 在 DPM 里是一条有编号的记录**(`DPM-QP-xxxxxx`),不是邮件往返。

**② 它的状态是 `Awaiting Requester Input`** —— **等待申请人提供材料。这证实了 SAQP 的材料由业务方准备。**

**③ 他们 In Service Date 是 2026-07-15(已上线),而 SAQP 仍未完成。**

**所以先例是:上线可以在 SAQP 完成之前。** 但这有两种解释 —— 要么流程允许,要么他们的合规状态滞后。**别据此认为 SAQP 可以跳过。**

### 他们的人员结构

| 角色 | 他们填的 |
|---|---|
| Application Owner | Abdelhamid Bouhedouf |
| Business Owner | Farhad Gadimov |
| Portfolio Owner | Beatriz Eugenia Gutaqui |
| Business Portfolio Owner | Chanro Choudhary |
| Org Unit Owner | Monica Mirca |
| Solution Architect | Abdelhamid Bouhedouf |
| Enterprise Architect | Yash Mali |
| TCC Representative | Adrian Rotaru |
| Legal Representative | Jaime Castano |

**注意:`Application Owner`、`Solution Architect`、`DevOps Manager`、`Data Contact` 都是同一个人。**

**小团队一人多角是常态 —— 所以 Spark Lab 这几个可以都是你,但 `Business Owner` 应该是 DGM。**

---

## 六、还需要确认的

**KSA 那份给了 Domain、Category、Business Capability 三个答案。剩下两个没答案:**

| 字段 | 情况 |
|---|---|
| **Portfolio** | KSA 的在 Quality 域下。**Spark Lab 若同域,大概率同一个 Portfolio** |
| **Portfolio Owner** | KSA 是 Beatriz Eugenia Gutaqui —— **同域则大概率相同** |

**这两项在工单里问一句确认,比填错强。**

**另外那个走了 3 个月的 DPM(`EAR-AA-29992`,Tribal Knowledge Robot)是另一个应用,不能给 Spark Lab 用** —— 但它的 Portfolio 字段也值得看一眼,作为交叉验证。
