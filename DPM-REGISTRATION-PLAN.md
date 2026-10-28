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

## 五、一个可以省的选项

**那个走了 3 个月的 DPM(`EAR-AA-29992`,Tribal Knowledge Robot)是另一个应用,不能给 Spark Lab 用。**

**但如果它的 Portfolio / ValueStream 已经确定,那三项可以直接沿用** —— 省掉最难填的部分。

**值得去看一眼它的详情页,把那三个字段抄下来。**
