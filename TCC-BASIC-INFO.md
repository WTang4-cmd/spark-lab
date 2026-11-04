# TCC / DPM — Basic Info 六题

---

## 1. Software version

```
1.0.0 (initial release)
```

---

## 2. Reason for Classification ← 最重要的那栏

**这一栏把第 5 题和第 6 题的两个 `No` 一起解释掉。** **否则它们会被读成缺口。**

```
Not controlled. An internally developed SLB business application for innovation
portfolio management, with no controlled technology and no cryptographic
functionality.

The application bundles no open-source components: it runs on the Node.js runtime
using only that runtime's standard library, with no package manifest and no
third-party libraries.

Personal data is limited to the names and aliases of employees who submit, score or
decide, with no sensitive categories. A personal data flow document has been produced
and is attached; a formal data privacy review with Legal has not yet been performed.
```

---

## 3. Software revision level

```
Initial release
```

**如果它问的是"这是新版还是修订",填 `Initial`。** **如果问的是版本号级别,填 `Major`。**

---

## 4. Segment

**`Well Construction`**(或 CHG Well Construction)。**下拉里没有就选你的业务部门。**

---

## 5 / 6. Open source — 答案与陈述

**第 5 题:`No`** **第 6 题(OpenSource Review Statement):**

```
No open-source components are included in this application. It runs on the Node.js runtime and uses only that runtime's standard library, with no package manifest, no dependency tree and no third-party or open-source libraries bundled. There is therefore no open-source inclusion for IP Legal to review.
```

---

## 5b. 原答案说明

**因为**没有开源组件可以审**。**

**不是"没审",是"没有东西要审"。** **这两种意思在 Yes/No 上长得一样,所以第 2 题那段话写明了。**

---

## 7 / 8. 数据隐私 — 答案与陈述

**第 7 题:`No`** **第 8 题(Data Privacy Review Statement):**

```
A formal data privacy review with Legal has not been performed. Personal data is limited to names and aliases of employees who submit, score or decide, plus photographs they choose to attach; no sensitive categories or contact details.

A personal data flow analysis and a legitimate interest assessment have been prepared and are attached. DPQP is the vehicle for that review.
```

**若仍超长度,用这段(312 字符):**

```
A formal data privacy review with Legal has not been performed. Personal data is limited to employee names and aliases, plus photographs they choose to attach; no sensitive categories or contact details.

A data flow analysis and a legitimate interest assessment are attached. DPQP is the vehicle for the review.
```

---

## 7b. 原答案说明

**DPQP 还没提交,也没有正式的 Legal review。**

**但这次不一样 —— 有据可依:**

```
PII 流程图            DPQP-PII-Flow-Spark-Lab.pdf
正当利益评估(LIA)     PRIVACY-PII-FLOW-AND-LIA.md
隐私声明               已在页面的欢迎页上,并有测试守着
```

**所以准确的表述是"尚未进行正式 review",不是"没有准备"。** **附件里那两份就是准备。**

---

## 一句话

**六个题里,真正需要判断的只有两个 `No`。**

**而它们的答案都是"没有东西需要审"和"还没走正式流程",不是"我们有问题"。** **区别全在第 2 题那段话里。**
