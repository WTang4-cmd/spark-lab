# 问 Thao 的六个问题

**对象:** Thao Le Dinh Dong — Microsoft Directory Services Engineer, IT
**为什么问他:** OIDC SSO Flow 是他维护的,2026-10-28 更新 —— 他每天做这件事
**发邮件,不要在 Teams 上问** —— 需要书面记录,而且邮件能被转发给别的专家

---

## 原则

**他在两小时前刚更新了那份文档。所以文档里有的,一个字都不要问。**

**文档已经回答的(不要再问):**

| 已答 | 内容 |
|---|---|
| IdP 与租户 | Entra ID,`41ff26dc-250f-4b13-8981-739be8610c21` |
| 授权/令牌/登出端点 | 全部给了 |
| JWKS 与 userinfo | 从 `.well-known/openid-configuration` 取 |
| Scope | `openid` `profile` `email`(可选) |
| 注册入口 | `azureapprequest.es.slb.com` |
| Secret 怎么建 | Certificates & Secrets,值只显示一次 |
| 谁做 OIDC | 应用自己实现(文档写的是 vendor side) |

**只问下面六个。**

---

## 邮件全文

**Subject:** OIDC SSO for an internal CHG tool — six things the flow page does not cover

Hi Thao,

I read the OIDC SSO Flow page — the version you updated yesterday — and I have everything I need
for the endpoints, the scopes and the secret handling. I am building the client now.

Six things the page does not cover. Short answers are fine; each one blocks a specific piece of work.

**Identity**

1. **Which claim should I treat as the user's identity** — `preferred_username`, `upn`, or `email`?
   The page marks `email` as optional, so I would rather not build against it if it may be absent.

2. **Does the ID token carry a `groups` claim** for the SLB tenant? I need to map a signed-in user to
   a role — TDM, BLM, HRM, Domain SME, Foundry Lead — without maintaining a separate table by hand.
   If groups are not available, what do you recommend instead: app roles, or a Graph lookup on
   `/me/memberOf`?

**The registration itself**

3. **Our tool is internal** — built by a CHG Well Construction team, running on an SLB-managed server.
   The page is written for "Vendor/SAAS side configuration". Do we use the same route
   (`azureapprequest.es.slb.com`), or is there a different one for internal applications?

4. **What are the constraints on the redirect URI?** Ours would be `https://<host>:8888/auth/callback`
   — a non-standard port. Is a port acceptable, and is exact match enforced? And is there a development
   URI convention, such as localhost, that I can use while building before a production URI is assigned?

5. **Is PKCE expected, and is the app a confidential client** with a secret? Roughly how often does the
   secret need rotating — I would rather design for the rotation than retrofit it.

**What comes after**

6. **The page references SAQP.** For an internal tool like this, who is the "product team" that presents
   the system for testing — us, or the IT team that owns the server? I would rather prepare the right
   materials than the wrong ones.

If 1–3 can be answered quickly, that unblocks the code. The rest can follow.

Thanks,
Tang Wei
Spark Lab · CHG Well Construction · WTang4@slb.com
REF: INC014384827

---

## 为什么这样问

**① 开头先证明读过**

*"the version you updated yesterday"* —— **他刚更新,你提到这一点,他知道你不是群发的。**

**② 每个问题都带"为什么"**

| 问题 | 附的理由 |
|---|---|
| 1 | "email 标成 optional,我不想依赖可能缺失的字段" |
| 2 | "需要把用户映射到角色,不想手工维护映射表" |
| 3 | "文档写的是 vendor,我们是内部团队" |
| 4 | "我们的 URL 带非标准端口" |
| 5 | "宁可设计时考虑轮换,也不想事后补" |
| 6 | "宁可准备对的材料,不想准备错的" |

**这些理由让问题变成"具体的技术困境",而不是"我不懂,你教我"。** 对一个每天做这行的人,前者值得回,后者会被转给文档。

**③ 结尾给了一个"先答三个就够"的出口**

*"If 1–3 can be answered quickly, that unblocks the code."*

**六个问题全答是负担;答三个是举手之劳。** 而 1–3 正好是我写代码必须知道的。

**④ 不要在邮件里提"你给的 wiki 我一开始打不开"**

**那件事已经过去了**(是 VPN 的问题),提了只会让对方解释网络策略。**省掉。**

---

## 如果只答了一部分

| 他答了 | 我能做什么 |
|---|---|
| 第 1 条 | 会话里能拿到人名,`created_by` 变真名 |
| 第 1 + 2 条 | **角色权限可以一起做**,不用手工映射表 |
| 第 3 条 | 知道走哪个入口注册 |
| 第 4 条 | 知道 redirect URI 能不能带 `:8888` —— **这条不通就部署不了** |
| 第 6 条 | 知道 SAQP 的准备工作归谁 |

**第 4 条最容易被忽略,但它最硬:** 如果 Entra 不接受非标准端口,你现在的 `spark-lab.netpivot.top:8888` **整个方案就得换端口或换域名**。
