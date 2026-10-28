# Entra ID 应用注册 — 现在做什么

**结论:现在做。** 这是整条链上周期最长、且不被那六个问题阻塞的一步。

---

## 一、填什么

**入口:** https://azureapprequest.es.slb.com/

| 字段 | 填 |
|---|---|
| 应用名称 | `Spark Lab - CHG Well Construction` |
| 用途 / 描述 | Internal web application using OIDC single sign-on for CHG Well Construction |
| 权限 | **只申请 `openid` 和 `profile`** |
| Redirect URI | `http://localhost:3002/auth/callback`(见下方说明) |
| Owner | 你 |

**只申请两个权限的原因:**

- `openid` + `profile` 都是 **Delegated** —— **不需要 SAQP 那一道**,也不需要 admin consent 那一道
- `email` 在文档里标为 **optional** —— **Q1 没答之前申请也没用**
- **不要**申请 `User.Read` 或任何 Graph 权限 —— 现在用不到,而且会多一道审批

**Redirect URI 的说明:** 表单如果不接受 `http://localhost`,就**留空**。注册本身不需要它,等 Q4 给出域名再补。留下空比填错好。

---

## 二、等邮件期间(通常 1–3 个工作日)

**收到 `aad-app-reg-email@slb.com` 的邮件后,取这两样:**

| 取什么 | 在哪 |
|---|---|
| **Application (client) ID** | 邮件正文,或 https://entra.microsoft.com → App Registrations → Owned Applications |
| **Tenant ID** | `41ff26dc-250f-4b13-8981-739be8610c21`(文档已给,固定) |

**把它填进这里,然后告诉我:**

```
Application ID: __________________________
```

**从这一刻起我可以开始做:** 用真实 client id 跑 `/auth/login`,只是还缺 secret。

---

## 三、然后才做 secret

**顺序很重要:先有应用,才能建 secret。**

Entra → App Registrations → 你的应用 → **Certificates & Secrets** → New client secret

**注意:值只显示一次。** 立刻复制到安全的地方。

**不要贴在聊天里、不要写进仓库、不要放进邮件。** 本地放到一个 `.env` 文件里,`.gitignore` 里排除。

**这一步等应用注册下来再做,不要提前。**

---

## 四、什么时候需要回去改权限

| 情况 | 要加什么 |
|---|---|
| Q1 答"用 `email`" | 加 `email` 权限 |
| Q2 答"有 groups claim" | 不用改 —— groups 是 token 配置,不是权限 |
| Q2 答"没有 groups" | 可能要加 `User.Read`(查 `/me/memberOf`),**这会多一道审批** |
| 需要读用户照片/资料 | 才需要 `User.Read` —— 我们不需要 |

**最后一行值得记住:加权限会重新触发审批。所以只加真正需要的。**

---

## 五、和六个问题的关系

**注册不依赖任何一个答案。** 具体来说:

| 问题 | 影响注册吗 |
|---|---|
| 1 哪个 claim 是人名 | 否 —— 影响代码,不影响注册 |
| 2 有没有 groups | 否 —— 除非要 Graph,那才加权限 |
| 3 内部团队走哪个入口 | **可能** —— 如果走错入口要重填,但只是重填 |
| 4 发布域名 | 否 —— redirect URI 可以后加 |
| 5 PKCE / secret 轮换 | 否 —— 影响代码 |
| 6 SAQP 分工 | 否 |

**所以现在填表,和发那六个问题,完全不冲突。两件事同时推进。**

---

## 六、给 DGM 一句话的进度

如果被问到进度:

> "The application registration is in the queue with IT, the identity questions are with the directory
> team, and the code is being written against the documented endpoints. None of those three is
> waiting on the others."

**这句话给人的印象是:三件事并行在跑,而不是一条卡住的链。**
