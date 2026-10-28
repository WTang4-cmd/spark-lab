# OIDC — what the process document settles, and what it does not

Source: `OIDC Single Sign-On(Sso) Flow`, Directory Services, Confluence page 497124825.

---

## 一、文档已经回答的(不要再问)

| 项 | 答案 |
|---|---|
| **IdP** | Microsoft Entra ID. Main SLB tenant `41ff26dc-250f-4b13-8981-739be8610c21` (slb001) |
| **谁做 OIDC** | **应用自己实现** —— 文档通篇写的是 "Vendor/SAAS side configuration" 和 "Configure the Vendor Side App" |
| **注册方式** | https://azureapprequest.es.slb.com/ → 邮件到 `aad-app-reg-email@slb.com`,含 Application ID |
| **授权端点** | `https://login.microsoftonline.com/41ff26dc-250f-4b13-8981-739be8610c21/oauth2/v2.0/authorize` |
| **令牌端点** | `https://login.microsoftonline.com/41ff26dc-250f-4b13-8981-739be8610c21/oauth2/v2.0/token` |
| **登出端点** | `https://login.microsoftonline.com/41ff26dc-250f-4b13-8981-739be8610c21/oauth2/v2.0/logout` |
| **Issuer** | `https://login.microsoftonline.com/41ff26dc-250f-4b13-8981-739be8610c21/v2.0` |
| **JWKS / userinfo** | 从 `https://login.microsoftonline.com/41ff26dc-250f-4b13-8981-739be8610c21/v2.0/.well-known/openid-configuration` |
| **Scope** | `openid`, `profile`, `email`(可选), `offline_access`(可选), `User.Read`(可选) |
| **Redirect URI** | 在 Entra 的 Authentication 标签页按应用配置,值由我们提供 |
| **client secret** | Entra > Certificates & Secrets 创建,**值只显示一次** |

**三个关键的流程细节:**

1. **如果有任何权限的 Type 是 `Application`(不是 Delegated)**,需要 **SAQP 团队**批准,联系人 **Pierre Moubarak**
2. **如果有权限的 `Admin consent required = Yes`**,要另外在 http://azureapirequest.es.slb.com 提单,由 **ActiveDirectory-L3** 审
3. **`openid` + `profile` 是 Delegated,不需要 admin consent** —— 所以最小配置可能不需要那两道审批

---

## 二、文档没回答的三件事(这才是要问的)

### ① 我们是内部团队,不是 vendor —— 同一个流程适用吗?

**文档从头到尾写的是 "Vendor/SaaS"。** 我们不是外部供应商,是 CHG Well Construction 内部自建的小工具。

**这决定我们要不要走 `azureapprequest.es.slb.com` 那个面向供应商的入口。** 也许还有一条内部应用的路径,文档没提。

**这是最该问的一条。**

### ② ID token 里到底带哪个字段作为用户标识?

文档把 `email` 标成 **(optional)**。那默认回来的可能是 `preferred_username`、`upn` 或 `oid`。

**我们必须知道拿哪个字段当人名**,否则 `created_by` 会是一串 GUID。

### ③ 能不能拿到 `groups` claim?

**文档完全没提。** 没有它,就**没法自动判断谁是 TDM、谁是 BLM** —— 权限那件事就得手工维护一张映射表。

**这三条不解决,代码写完也接不上。**

---

## 三、工作量修正

**之前我说"半天或一周",现在答案明确了:一周左右。**

因为文档确认是应用实现,所以要做:

```
GET  /auth/login      → 302 到 authorize,带 state + nonce
GET  /auth/callback   → 校验 state,用 code 换 token,验 ID token(jwks + iss + aud + exp + nonce)
                       → 建立签名会话 cookie
GET  /auth/logout     → 清会话,调 end_session
```

**不依赖 PKCE**(有 client secret,是 confidential client),但**必须校验 state 和 nonce**,否则有 CSRF 和重放风险。

**已经做好的部分不用重做:** `resolveActor()` 那个入口就是会话要接的地方,配置块里的五个字段和文档要求完全对应。

---

## 四、给 IT 的回信(短)

**主题:** RE: INC014384827 — read the OIDC process; three things it does not cover

Hello,

I read the OIDC SSO Flow page and I have the endpoints I need. Thank you — that answered most of
it, and I no longer need to ask whether SSO terminates at the proxy: the process expects the
application to implement the OIDC client, so that is what I will do.

Three things the page does not cover, and each one blocks the integration:

**1. We are not a vendor.** The page is written for "Vendor/SAAS side configuration". We are an
internal CHG Well Construction team building an internal tool on an SLB-managed server. Does the
same registration route (azureapprequest.es.slb.com) apply to us, or is there a different one for
internal applications?

**2. Which claim identifies the user?** The permission list marks `email` as optional, so I need to
know which claim is reliably present and should be used as the person's identity — `email`,
`preferred_username`, `upn`, or something else. If none is guaranteed, tell me which one to request.

**3. Can we receive a `groups` claim?** We need it to map a signed-in user to a role (TDM, BLM, HRM,
Domain SME, Foundry Lead) without maintaining a separate mapping table by hand. If groups are not
available as a token claim, what is the recommended alternative?

Only `openid` and `profile` (both delegated) should be needed at minimum, so I expect we can avoid
the SAQP and admin-consent routes — please correct me if that is wrong.

Best regards,
Tang Wei
Spark Lab · CHG Well Construction · WTang4@slb.com
REF: INC014384827

---

## 五、为什么这么写

**不要说"代理还是应用"了** —— 文档答了。再问一次会显得没读。

**第一问最重要,而且措辞很关键:** "We are not a vendor." 这是一个身份问题,不是一个流程问题。对方必须判断你属于哪条路径,而不是让你自己猜。

**第三问要给出后果:** 没有 groups 就要手工维护映射表 —— 让对方知道不解决的代价,而不是只问"有没有"。

**最后主动说"我预计不需要那两道审批"** —— 如果错了他会纠正,对了就省掉两轮往返。

---

## 六、现在就能做的

**文档回答了端点,所以我可以先把代码写完,配置留空。**

写完的效果:`/auth/login` 会跳到微软登录页,回来之后 `/whoami` 显示真实姓名 —— 只差一个 client_id 和 secret。

**要我现在开始写吗?** 大约一天,而且**不阻塞**等他回信:注册应用要时间,代码可以先到位。
