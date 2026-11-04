# TCC 第 8 题 Comments

**直接复制下面那段。** **它按 TCC 会问的四件事组织:来源、美国成分、给谁用、干什么用。**

---

```
Spark Lab is an internal web application for capturing, reviewing and governing
innovation ideas within CHG Well Construction. It replaces email threads and
spreadsheets with a single record of what was proposed, how it was assessed, and who
decided. No customer data, no hydrocarbon data and no controlled technology is
involved.

ORIGIN AND TECHNOLOGY
Developed in-house at SLB. One Node.js process using only the runtime's standard
library. No third-party or open-source components are bundled, there is no package
manifest, and no database is used - data is stored in local files on the host.

US CONTENT
The only US-origin content is the runtime itself: Node.js, stewarded by the US-based
OpenJS Foundation, and the V8 engine. Both are publicly available open source. No
proprietary US technology is embedded, no third-party libraries are bundled, and no
custom cryptography is implemented.

ENCRYPTION
Platform TLS for transport, and standard-library HMAC, SHA-256 and RSA for session and
token verification. The application is not a cryptographic product and does not
provide encryption functionality to its users.

RECIPIENTS AND END USE
Internal to SLB only. Users are SLB employees and contractors holding an SLB Entra ID
account. There is no export, no download, no redistribution, and no access by
customers, partners, agents or any third party. The application is used solely for
internal innovation portfolio management.

HOSTING
An SLB-managed virtual machine in Azure North Europe. The hostname is
chg.sparklab.wec.slb.com and is reachable only within the SLB network.

STATUS
The application is built, tested and packaged. Hosting allocation is in progress, so
the expected deployment date of 2026-11-13 is a target rather than a committed date.

ATTACHMENTS
DPM registration EAR-AA-30907; Entra application registration; personal data flow
document.
```

---

## 为什么这么写

**① 美国成分写在最前,而且写"有"**

**那是 TCC 唯一真正会卡的地方。** **写"没有"会被 Node.js 三个字推翻,反而拖时间。**

**准确的答案是"有,但只有公开可得的开源运行时"** —— **而"公开可得"这个词在出口管制里是有分量的。**

**② 主动把 11 月 13 日降级成"目标"**

**九天后的日期配一个还没分配的主机,审查的人一定会问。** **先说了,他就不用问。**

**③ 主动写"不是加密产品"**

**用了 TLS 和签名,会让人以为"这个应用提供加密"。** **说清楚区别,省一轮解释。**

**④ 主动写"没有受制裁方访问"**

**TCC 关心谁在用。** **"SLB 员工和承包商"这个答案,同时回答了"有没有第三方"和"有没有受制裁方"。**

**⑤ 最后列附件**

**有附件的问题通常一次过;没有附件的会被要求补 —— 而补一次就是一天。**
