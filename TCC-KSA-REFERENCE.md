# KSA 的 TCC 结论 —— 对照表

**来源:** `SoftwareDefinition` 和 `ClassificationRequestDefinition`(WEC KSA CI Project Portal,`EAR-AA-30318`)

**价值:** 这是一个**已经通过 TCC** 的同类项目 —— 同类到几乎一样:Web 门户、内部用、Tier 3、全球部署。

---

## 一、KSA 的结论

```
ExportClassification    EAR99
CountryOfOrigin         Saudi Arabia
CountryOfResidence      Netherlands (NL)
USContent               0        (USContentType: Estimated)
ClassificationNotes     the App will be deployed globally

MovementRestrictions    AI/SLBRU: Not for export/distribution to Russia, Belarus and
                        Ukraine Annexed Regions
                        EURUSYS: No new EU hosted Global SLB Group-wide systems to be
                        connected or accessed by Russia.

UseRestrictions         AI/SLBRU: Not to be used in or for the benefit of Russia,
                        Belarus and Ukraine Annexed Regions
                        EURUSYS: (同上)

SupportRestrictions     NA: No support restrictions. Standard personal restrictions
                        apply (e.g: US Person, EU Person restrictions, etc.)
```

**留空的字段:** `SoftwareComponents`、`methodOfDistribution`、`VendorName`、`SoftwareUse`、`SoftwareModels`

---

## 二、我们的答案(按 KSA 校准)

| 字段 | KSA | 我们 |
|---|---|---|
| ExportClassification | `EAR99` | **预期相同** |
| CountryOfOrigin | Saudi Arabia | **`China`** |
| CountryOfResidence | Netherlands | **`Ireland`** |
| USContent | `0` | **`0`** |
| USContentType | Estimated | **`Estimated`** |
| MovementRestrictions | 俄/白/乌被吞并区 | **同样的默认值** |
| UseRestrictions | 同上 | **同上** |
| SupportRestrictions | NA + 标准个人限制 | **同上** |
| ClassificationNotes | deployed globally | **一样** |
| SoftwareComponents | 空 | **空** |
| methodOfDistribution | 空 | **空** |

---

## 三、⚠️ 一条被我改口的答案:USContent

**我之前的建议是:"美国成分 = 仅运行时,不是 0"。**

**KSA 写的是 `0`,而且通过了。所以改口。**

**为什么 `0` 站得住:**

**公开可得的开源软件在出口管制里不属于"受控美国技术"。** Node.js 是公开发布的,
所以不构成"美国成分"。**这是规则本身,不是对规则的乐观解释。**

**而 `USContentType: Estimated` 那个词很关键 —— 它说的是"估算",不是"判定"。**
**KSA 也没有把它当成一个精确事实,而是按可得信息估的。**

**如果后面有说明栏,补一句:**

```
No proprietary US-origin technology is included. The application runs on the
publicly available open-source Node.js runtime, which is published and therefore
not subject to EAR.
```

---

## 四、两个字段的区别(KSA 把这一点演示得很清楚)

```
CountryOfOrigin      在哪开发的      KSA: Saudi Arabia     我们: China
CountryOfResidence   在哪存的        KSA: Netherlands      我们: Ireland
```

**KSA 是沙特开发、荷兰存放 —— 两个不一样,而且这样填是被接受的。**

**我们是同一个结构:中国开发、爱尔兰存放。**

**这也解释了为什么"数据存在爱尔兰"和"软件来自中国"不冲突 —— 它们回答的是两个问题。**

---

## 五、留空是可以的

**KSA 把 `SoftwareComponents`、`methodOfDistribution`、`VendorName` 全留空了。**

**说明"没有"不需要硬填一个值。**

**这对我们是好消息:** **我们的"没有第三方组件"、"不分发"都是真实状态,而真实状态允许留空。**
