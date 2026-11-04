# TCC — Support 五题

| 题 | 答案 |
|---|---|
| 1. Primarily responsible for support | **`Schlumberger`**(或 `Internally supported` / `Application Owner`) |
| 2. SLB sites involved in support | **`Shanghai, China`** —— 与开发同一站点 |
| 3. 3rd party sites involved in support | **`No`** |
| 4. Controls preventing inappropriate support | 见下 |
| 5. Other pertinent support info | 见下 |

---

## 4. Controls

```
Support is provided exclusively by SLB staff to SLB users through internal SLB channels.
The application has no external users and no external support path; no customer, partner,
agent or other third party is supported. Access requires an SLB Entra ID account, so a user
in a restricted location could not obtain support without first obtaining an SLB account,
which is governed separately.
```

**最后一句是整段的力量所在。**

**控制点不在"我们会不会去支持",在"没有 SLB 账号就进不来"。** **而账号是另一个受管流程,不归这个应用。**

---

## 5. Other

```
The application is supported by its application owner on a best-effort basis, with no
third-party support agreement and no external service dependency. No vendor or third party
is involved in either the software or its support.
```

**为什么写 best-effort:**

**因为这是真的。** **一个内部工具没有 24/7 SLA,写一个有 SLA 的答案会被追问"谁值班、怎么升级、响应时限是多少"** ——
**而那三个问题你答不上来,因为你确实没有。**

**写"best effort, single owner"是准确的,而且它立刻关闭了那三个追问。**
