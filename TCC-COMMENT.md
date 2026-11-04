# TCC 第 8 题 Comments

**字段有长度限制,用下面这段(401 字符)。**

---

```
Internal SLB web app, developed in-house. One Node.js process, standard library only; no third-party or open-source components bundled; no database.

US content is the runtime only (Node.js/OpenJS, V8), publicly available open source. No proprietary US technology, no bundled libraries, no custom cryptography.

Internal users only; no export or third-party access. SLB-managed VM, Azure North Europe.
```

---

## 如果还超长度

**删掉第三段,只留前两段(267 字符)。** **但第三段回答的是"给谁用",而 TCC 会问。**

---

# 完整版(放到附件里,或者填在别处)

**这段 1,100 字符左右,不适合放进短字段。** **它包含全文和解释,适合作为附件或者邮件正文。**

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
```

---

## 为什么短版这么写

**① 第一段就答"美国成分",而且答"有"**

**那是 TCC 唯一真正会卡的地方。** **写"没有"会被 Node.js 三个字推翻。** **"公开可得"这个词在出口管制里是有分量的。**

**② 主动写"不是加密产品"**

**用了 TLS 和签名会让人以为"这个应用提供加密"。** **说清区别,省一轮解释。**

**③ 第三段同时回答"给谁用"和"有没有第三方"**

**"Internal users only" 一句顶两句。**

**④ 短版没有日期**

**因为日期会引起"主机在哪"的追问。** **日期填在第 7 题就够了,不用在说明里再提一次。**
