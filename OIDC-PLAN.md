# OIDC 落地计划

**状态**:IT 已给出流程文档(内网 Confluence,我无法访问)。**下一步是从文档里取回下面 10 项。**

---

## 一、先确定一件决定工作量的事

**认证应该发生在代理层,还是应用里?**

| 方案 | 谁做 OIDC | 我们改什么 | 工作量 |
|---|---|---|---|
| **A · 代理做 SSO** | 反向代理 / SSO 网关 | **几乎不用改代码** —— 代理认证后,把用户名放进 `X-SparkLab-Actor` 头 | **半天** |
| **B · 应用做 OIDC** | 我们的 Node 服务 | 完整的授权码流程、会话、令牌校验 | **3–5 天** |

**你现在的部署是 A 的雏形** —— 代理上有 Basic 认证,只是**没把用户名传给应用**,所以记录里全是 `null`。

**如果 IT 的 OIDC 流程是给代理/网关用的,那我们只需要让代理把 `remote_user` 传过来。**
**如果是给应用用的,就要写完整流程。**

**判断方法:文档里如果出现 `client_id`、`client_secret`、`redirect_uri`,是 B。如果出现"网关"、"代理"、"header 透传",是 A。**

---

## 二、从文档里取回这 10 项

| # | 要问的 | 填在这里 |
|---|---|---|
| 1 | IdP 是哪家?(Entra ID / Okta / 其他) | ____________ |
| 2 | 是 A(代理)还是 B(应用)? | ____________ |
| 3 | **Redirect URI 必须精确匹配吗?** 允许 `https://spark-lab.netpivot.top:8888/auth/callback` 吗? | ____________ |
| 4 | 授权端点(authorization endpoint) | ____________ |
| 5 | 令牌端点(token endpoint) | ____________ |
| 6 | JWKS 公钥地址(校验 ID token 签名用) | ____________ |
| 7 | 申请的 scope(需要 `openid profile email` 吗?) | ____________ |
| 8 | **返回哪些 claim?** 有 `email` 吗?有 `groups` / `roles` 吗? | ____________ |
| 9 | 是否要求 PKCE?client_secret 怎么保管、多久轮换? | ____________ |
| 10 | 申请表单 / 审批人 / 预计周期? | ____________ |

**第 3 和第 8 最容易被忽略,也最容易卡住:**

- **第 3**:redirect URI 差一个斜杠就登录失败,而且报错通常很含糊
- **第 8**:没有 `groups` claim,就**没法自动判断谁是 TDM、谁是 BLM** —— 那就得另外维护一张映射表

---

## 三、拿到答案后,我要写的东西

**如果是方案 B(应用做 OIDC):**

```
GET  /auth/login      → 302 到 IdP,带 state + nonce(+ PKCE)
GET  /auth/callback   → 校验 state、换令牌、验 ID token 签名与声明、建立会话
GET  /auth/logout     → 清会话,可选地调 IdP 的 end_session
```

**会话用签名的 HttpOnly cookie**(HMAC),不需要服务端存储 —— 和现有零依赖的风格一致。

**然后替换掉现在这个临时做法:**

```js
// 现在:谁都能伪造
const actor = req.headers['x-sparklab-actor'] || basicUser || null;

// 之后:来自签名会话
const actor = sessionFromCookie(req) || null;
```

**这个替换一完成,三件事同时成立:**

1. `created_by` 自动是提交人
2. `decided_by` 自动是决策人
3. **权限可以按角色判断** —— Move to Sandbox 只给 Foundry Lead

---

## 四、拿到答案前,我能先做的

**不用等,现在就能做两件事:**

**① 配置骨架** —— `OIDC = { issuer, client_id, client_secret, redirect_uri, scopes }`,默认关闭

**② 会话与 actor 解析** —— 签名 cookie 的读写,把 `actor` 从请求头改成会话

**这两件不依赖 IT 的任何回答。** 做完之后,填配置就能通。

---

## 五、回复 IT 时建议加一句

> "Before I follow the process: is the SSO expected to terminate at our reverse proxy and pass the
> authenticated user through a header, or is the application expected to implement the OIDC client
> itself? That single answer decides whether this is half a day or a week of work on our side."

**这句话会让对方给一个明确答复** —— 而不是让你读完三页文档还不确定该做哪一种。

**如果他们答"代理做"**,那这件事今天就可能完成:**你现在的代理已经在做认证了,只是没告诉我们。**
