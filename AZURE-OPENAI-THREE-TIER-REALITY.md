# Azure OpenAI 的真实状态 —— 三级路径

**来源:** Copilot,引用了内部页面 *Generative AI - Large Language Models (LLM)*。

---

## 它定死的事

> *"I cannot verify an approved production Azure OpenAI deployment that a normal internal business
> application can call today with allocated quota."*

> *"approval and sandbox access are **only valid for internal POC**. Production/industrialization must
> go through separate SLM/CLM/DLO procedures."*

**所以 Azure OpenAI 在 SLB 不是一项服务,是一条分三级的路径:**

```
① Sandbox           ✅ 存在,需审批,"only valid for internal POC"
   ↓
② SLM / CLM / DLO   ❓ 内容未知 —— 这是产业化的关口
   ↓
③ 生产端点           ❌ 目前没有通用入口
```

**SLB 确实在用 Azure OpenAI** —— sandbox 通过 OpenAI API 调 **STOA** 模型。**技术存在,缺的是"可用的生产服务"。**

---

## 这修正了什么

**我之前的判断是"Azure OpenAI 技术上确定、政策上不确定"。** 现在要改成:

| 阶段 | 状态 |
|---|---|
| **POC / 演示** | ✅ **有明确路径,可申请** |
| **生产** | ❌ **不存在通用服务;要过 SLM/CLM/DLO** |

**"Azure OpenAI 能解决问题"只在 POC 这一层成立。** 生产那一层,它和 ACE 一样要排队。

---

## 但它给了一条现在就能走的路

**Sandbox 是要审批的正式路径:**

```
项目提案 → 法务与技术审批 → Azure OpenAI Sandbox → 内部 POC
```

**审批准入里包含"法务"这一环** —— **这正好是我们一直缺的那个入口**(提示词留存、数据处置)。

**对项目的直接价值:** 门户现在用确定性引擎,写出来是一般化描述。接上 STOA 之后,**DGM 看到的就是真结构化结果** —— 那是唯一还没被证明的部分。

---

## 三个新出现的名字

**SLM / CLM / DLO —— 产业化的关口。**

**具体内容和要求我不知道。** 不猜。

**但可以确定一件事:它们的重量级和 DPM 不同。**

| | 问的问题 |
|---|---|
| **DPM** | "这个应用存不存在、归谁、什么分级" |
| **SLM / CLM / DLO** | "这个东西能不能做成生产服务、谁来运维、怎么退" |

**如果 DGM 期待的是"上线",那这条路的长度不是几个月。**

---

## 为什么这个回答比 ACE 之前的可信

**它做了两件 ACE 那时没做的事:**

1. **给了页面名字** —— *Generative AI - Large Language Models (LLM)*
2. **明确说了边界** —— "only valid for internal POC"

**一个肯说"我只能确认到这个程度"的答案,比一个说得圆满的答案有用。**

**注意:它仍然没有给 URL。** 所以按我们自己的规则,应该找到那个页面读一遍原文 —— 尤其是 SLM/CLM/DLO 那一句的完整上下文。

---

## 现在该做什么

### 一、同时走两条

| 线 | 动作 | 预期 |
|---|---|---|
| **ACE** | 已问:有没有可调用的接口 | 约 2 周 |
| **Azure Sandbox** | **提项目提案 + 法务技术审批** | 未知,但这才是能接真模型的官方路径 |

**两条不冲突。** 一条是产品化路线,一条是 POC 路线。**哪条先通都行。**

### 二、把提案准备好

**我们手上的材料正好够一份提案:**

| 提案需要 | 我们已经有的 |
|---|---|
| 做什么 | 一页接口说明(13 字段 + 枚举 + 验收测试) |
| 为什么 | 124 条登记 / 93 家公司 / 120–180 小时/年 的实测基线 |
| 范围 | POC:把提交的文本结构化成 13 个字段 |
| 数据 | Internal (Private),无客户数据 |
| 不做什么 | 不训练、不记忆、不对话,一次无状态调用 |

**这份提案的强项是"范围极小"** —— 一次调用、一个 schema、没有留存需求。**审批最怕的是说不清边界的东西。**

### 三、问清 SLM/CLM/DLO

**不是为了现在能做,是为了不在一开始就给错预期。**

> 一句话版本:*"If this proves out in the sandbox, what would industrialisation require — what are SLM, CLM and DLO, and who owns them?"*
