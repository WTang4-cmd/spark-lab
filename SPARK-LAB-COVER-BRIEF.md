# Spark Lab —— 封面图需求(给 Copilot)

**用途:** 登录页右侧的主视觉。左边是登录卡片,右边是这张图。

---

# 一、项目是什么(给作画的人看的背景)

**Spark Lab 是 CHG Well Construction 的"创新操作系统"。**

**它管的是这样一件事:** 一线工程师脑子里每天都有改进的想法 —— 某道工序手工做、某个报告要熬夜拼、某个数据要来回问 —— **这些想法以前没有地方去。** Spark Lab 把它们接住,让它们走到有人评、有人投钱、有人真正做出来。

**三个引擎,对应三个阶段:**

| 引擎 | 做什么 |
|---|---|
| **Foundry(铸造)** | 接住想法。把一段大白话变成一份结构化的六要素文档 |
| **Sandbox(试验)** | 试一试。小范围验证,有证据才往下走 |
| **Cognitive(认知)** | 沉淀下来。变成可复用的生产资产 |

**四条业务线:** WCD、WCF、WCM、WCE
**三个优先级:** Half the Cost、Double the Value、Continuous Improvement

**一句话:** **把想法变成可衡量的价值,并且全程留痕。**

---

# 二、视觉规范(硬约束,不能改)

## 颜色

```
主蓝      #0014DC     SLB 品牌蓝,只这一个蓝
白        #FFFFFF     大面积留白
黑        #000000     极少量文字
```

**没有第二种蓝,没有紫,没有青,没有渐变到别的色相。**

## 质感

**玻璃层。** 半透明的面板、轻微模糊、细边缘高光。**参考 Apple Vision Pro 的界面质感,但只用蓝色和白色。**

**不要:** 立体投影、拟物质感、金属反光、霓虹光晕。

## 图形语言

**星形。** Spark Lab 的标记是一颗四角星(SLB 的 spark)。**可以出现在画面里,但不是主体。**

**网格与坐标点。** 允许极淡的网格、细线、数据点 —— **暗示"结构"和"留痕",不要画成科技感背景。**

---

# 三、画面要求

**尺寸:** 1600×1200,横向构图为佳
**风格:** 干净、克制、有秩序感。**宁可少画,不要多画。**

## 要表达的

**从杂乱到有序。** 左边可以是密集的、乱的细线与点(代表今天:手工、分散、靠人记),**向右逐渐收拢成清晰的结构**(代表有了记录、有了判断、有了结果)。

**这个"收拢"是全图唯一的故事。** 不需要别的隐喻。

## 不要画的

```
✗ 齿轮、灯泡、火箭、靶心 —— 任何"创新"的陈词滥调
✗ 人形剪影、握手、团队合影
✗ 上升的箭头、折线图、KPI 仪表盘
✗ 电路板、代码流、二进制雨
✗ 地球、油田、钻机 —— 这是工具,不是钻井宣传
```

**理由:这些都是"看起来像创新"的东西,而它管的是"想法有没有留下痕迹"。**

## 文字

**图上不要放文字。** 标题和说明由页面排版承担。

**如果必须有一处,只能是这一行,极小,右下角:**

```
Spark Lab · CHG Well Construction
```

---

# 四、可以直接给 Copilot 的一段话

> Create a 1600×1200 hero illustration for an internal enterprise software login page. Pure SLB blue (#0014DC) and white only, no other hues. Glassmorphic translucent panels with soft blur and thin light edges, matte and calm, in the spirit of visionOS.
>
> Composition: on the left, a dense tangle of fine lines and scattered points; sweeping to the right, the lines converge and resolve into a clear ordered structure of layered translucent planes. The only idea in the image is that movement from noise to structure.
>
> Avoid entirely: gears, lightbulbs, rockets, target icons, human silhouettes, arrows, charts, circuit boards, code, globes, oilfield equipment.
>
> Lots of white space. Minimal. No text on the image.

---

# 五、一个提醒

**这张图是门面,不是装饰。**

**如果它画成了"又一个科技感背景",它就在说"这里没什么特别的"。** **如果它画出了"乱的东西被收拢了",它和这个系统真正在干的事是一致的。**

**所以评审的时候只问一句:这张图讲的那件事,和 Spark Lab 讲的那件事,是同一件吗?**
