# ESM 工单 —— 管理员同意(Admin Consent)

**为什么开这张单:** 真实登录卡在 Entra 的 "Need admin approval"。**这是唯一挡住真实登录的东西。**

**路径:** ESM → Global Service Desk → 分配给 **Active Directory-L3** 组

---

## 怎么提交(含一个坑)

**用 `esm.slb.com`,不要用 `slb.service-now.com`。**

```
https://esm.slb.com/esc
→ Services → 搜 "Create an IT Ticket"
→ sys_id 779528c31ba0b81078d5a713604bcbd4
```

**两个域名是同一个实例,`esm.slb.com` 会跳到 `slb.service-now.com`。但在后者上 `Submit` 是锁死的** —— 它能显示表单,但下单上下文不对。**必须从员工门户进。**

**表单只有五个字段,只有两个必填:**

```
Impacted user     自动填你
Urgency           2 - Medium
Short Description 必填,见下面
Details           必填,见下面
Continue with record creation   ← 设成 Yes
```

**然后 Submit。**

---

## 短描述

```
Admin consent for application registration — Spark Lab Portal
```

## 详细描述(直接复制)

> **Application:** Spark Lab Portal
> **Client ID:** 4c3cadaf-5c7a-4fc9-8a06-500f86c7bcf2
> **Tenant:** 41ff26dc-250f-4b13-8981-739be8610c21
> **DPM record:** EAR-AA-30907
> **Registered on:** 3 November 2026 via azureapprequest.es.slb.com
>
> **What happens:** signing in through Entra ID stops before the user reaches the application, with
> *"Spark Lab Portal needs permission to access resources in your organization that only an admin can
> grant."*
>
> **What the application requests:** only `openid profile` — two delegated scopes. There are no
> Microsoft Graph permissions, no API permissions, no admin-level scopes, and no client credentials
> requested. The authorization request in full asks for `scope=openid profile`.
>
> **What I am asking for:** tenant-wide admin consent for this application, or, if that is not the
> policy, confirmation of how an application that requests only `openid profile` is expected to obtain
> user consent.
>
> **Registered redirect URIs:**
> - `https://chg.sparklab.wec.slb.com/auth/callback` (production host, once hosting is allocated)
> - `http://localhost:3002/auth/callback` (development only; will be removed before production)
>
> No customer data. SLB Data Classification: Internal (Private).

---

## 为什么这张单和上一张不一样

**上一张(INC014384827)问的是"SSO 怎么做"** —— 回答是"应用注册归我们,其余归开发"。

**这一张是一个具体的技术动作** —— 授予管理员同意。**它不需要讨论,只需要一个有权的人点一下。**

**所以描述里不要问"能不能帮我们接 SSO"** —— **只问"请给这个 app 授管理员同意"。**

---

## 如果他们的回答是"用户同意被策略关闭,必须管理员同意"

**那就是我们要的答案** —— 意思是:

```
以后任何要登录的东西,都要单独开一张这样的单
包括:测试环境、生产环境(如果 client ID 不同)
```

**这一点值得记下来,因为它会重复发生。**

---

## 另外一件顺手要问的

**"Allow public client flows" 现在应该是什么状态?**

我们是**机密客户端**(有 secret)。**那个开关必须是关的。** 如果 AD-L3 在操作时顺手打开了,等于允许无密钥登录 —— **那是安全降级,而且不明显。**

**可以在同一张单里问一句,不费他们的事。**
