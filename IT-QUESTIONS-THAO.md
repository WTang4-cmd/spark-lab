# 问 Thao 的六个问题

**对象:** Thao Le Dinh Dong — Microsoft Directory Services Engineer, IT
**为什么问他:** OIDC SSO Flow 是他维护的,2026-10-28 更新 —— 他每天做这件事
**发邮件,不要在 Teams 上问** —— 需要书面记录,而且邮件能被转发给别的专家

---

## 给 IT 的任何材料里,不要出现这些

| 不要出现 | 原因 |
|---|---|
| **任何临时部署地址**(域名、IP、端口) | 与审批无关,且会引出"这个跑在哪里"的追问 |
| **"同事的服务器"** | 同上。要说部署形态,只说"SLB 管理的服务器,待批" |
| **内部文件的路径** | 材料只给相关的几页,不要整份仓库 |

**这不是隐瞒,是只给相关的东西。** 如果对方直接问"现在跑在哪",如实回答 —— **但不要主动写进材料里。**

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

4. **What hostname will this application be published under?** I assume internal tools here are
   published as App Proxy hostnames rather than host and port. Is there a naming convention for WEC
   tools, and what would ours be? I will register `https://<that host>/auth/callback`.

   I would also like to register `http://localhost:3002/auth/callback` for local development. Exact
   match is enforced, so I need both from the start.

5. **Is PKCE expected, and is the app a confidential client** with a secret? Roughly how often does the
   secret need rotating — I would rather design for the rotation than retrofit it.

**What comes after**

6. **The page references SAQP, and I expect the product side is mine** — the DPM process already names
   me as product owner of this. What I want to confirm is the split rather than the ownership: **who is
   responsible for the hardened host, the OS and host-level scanning, and the network side** — and who
   presents those during the assessment. I will prepare the application, its documentation and the test
   users; I would rather not assume the platform work is mine as well.

If 1–3 can be answered quickly, that unblocks the code. The rest can follow.

Thanks,
Tang Wei
Spark Lab · CHG Well Construction · WTang4@slb.com
REF: INC014384827

---

## 两条推论的后果

**域名会是发布形态,不是 host:port。**

`redirect_uri` 从环境变量读,所以换域名是改配置,不是改代码。**代码不需要为此调整。**

**SAQP 的分工要一次问清。**

product owner 是应用的责任人,不是服务器管理员。主动认下应用和文档,同时问清主机、系统扫描、网络归谁 —— 这样既显得清楚边界,又不会默默把不属于你的活儿扛下来。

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
| 第 4 条 | 知道正式域名和本地开发 URI —— **两条都要,否则登录进不去** |
| 第 6 条 | 知道 SAQP 的准备工作归谁 |

**第 4 条最容易被忽略,但它最硬:** Entra 的 redirect URI 是**精确匹配**。生产域名和本地开发 URI 必须**在申请时一起注册**,否则你在本地开发时根本登不进去 —— 而报错信息通常含糊得查不出原因。
