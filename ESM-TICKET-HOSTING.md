# ESM 工单 —— 托管与域名

**为什么单开一张:** 原来那张 `INC014384827` 的主题是 "SSO integration",归身份团队。**托管归另一队。** 在那张单上等,等于等一次转派。

**开单路径:** ESM → Services → 搜 `hosting` 或 `virtual machine` → 如果目录里有 Hosting 类申请项就走那个;没有就用 **Create an IT Ticket**。

---

## Short Description(160 字符以内)

```
Host and hostname for an internal web application (DPM EAR-AA-30907) - two compliance questionnaires are blocked on this
```

---

## Details(直接复制)

```
APPLICATION: Spark Lab
DPM record: EAR-AA-30907 (Tier-3, Internal (Private), Homegrown, Web Based, no customer data)
Entra app: client ID 4c3cadaf-5c7a-4fc9-8a06-500f86c7bcf2 (registered, admin consent granted, INC014521938)

WHAT IS NEEDED - three things:
  1. A host able to run one Node.js process
  2. A DNS record: chg.sparklab.wec.slb.com
  3. A TLS certificate for that hostname

WHY THIS IS BLOCKING, IN CONCRETE TERMS:
Two compliance questionnaires cannot be completed because they both ask a question
we cannot answer - where the server is located:
  - DPQP question 7: "Where is located the physical format of the server which is
    storing PII data?"
  - TCC: server location and data residency
Neither can be answered until a host is allocated.

HOW SMALL THE APPLICATION IS:
  - One Node.js process, standard library only
  - No third-party dependencies, no package manifest
  - No database: a local JSON file and a local image directory
  - No message queue, no cache, no container image, no build step
  - Tens of MB of memory, effectively no CPU (internal tool, tens of users)
  - The only outbound connection is HTTPS to login.microsoftonline.com

ALREADY DONE ON OUR SIDE:
  - DPM registration
  - Entra app registration, with admin consent granted
  - The redirect URI is ALREADY registered against
    https://chg.sparklab.wec.slb.com/auth/callback
    - so once the hostname exists, sign-in works with no configuration change
  - The application is built, tested (585 automated checks) and packaged

A QUESTION THAT MAY MAKE THIS SIMPLER:
Does SLB publish internal web applications behind an authenticated reverse proxy that
passes the signed-in user to the application in a header (for example X-Remote-User or
X-Auth-Request-Email)? Several internal sites appear to sign people in automatically
without a password prompt. If such a proxy exists and our application could be published
behind it, that would give us the hostname and the identity at once.
If it does not exist, or if it is not your team, could you tell me who owns it?

If a host is the only option, the three items above are all we need.
```

---

## 为什么这段里放了两件事

**托管(要什么)和反向代理(有没有现成的)看起来是两个问题。**

**但对我方来说是同一件事:让那个域名活起来,并且知道是谁在用。**

**放在一张单里,答复的人可以选他方便的那条路。** **分成两张,他会说"这不是我的范围"。**

## 发出去之后

**短期没有答复是正常的。** **但有两件事因此有了明确的说法:**

```
DPQP Q7     "主机尚未分配,这一栏我们答不了"
TCC 服务器位置  同上
```

**这比"我们还在等"具体得多 —— 它把"等待"变成了"一个已知的、有单号的依赖"。**
