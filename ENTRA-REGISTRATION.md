# Entra 应用注册 —— 已批

**注册日期:** 2026-11-03

```
Name                     Spark Lab Portal
Application (Client) ID   4c3cadaf-5c7a-4fc9-8a06-500f86c7bcf2
Object ID                 e4272702-40ff-4853-b9aa-99a6f4125baa
Directory (tenant) ID     41ff26dc-250f-4b13-8981-739be8610c21
Owners                    WTang4@slb.com
登记的管理页面            azureapprequest.es.slb.com
关联的 DPM 记录           EAR-AA-30907
```

---

## client ID 不是秘密,client secret 是

**`4c3cadaf-...` 可以写进代码和文档** —— 它在 OAuth 流程中是公开的,浏览器地址栏里就会出现。

**`client_secret` 绝不能进 git。** 它的正确位置是**服务器上的环境变量**:

```
SPARKLAB_OIDC=1
SPARKLAB_OIDC_ISSUER=https://login.microsoftonline.com/41ff26dc-250f-4b13-8981-739be8610c21/v2.0
SPARKLAB_OIDC_CLIENT_ID=4c3cadaf-5c7a-4fc9-8a06-500f86c7bcf2
SPARKLAB_OIDC_CLIENT_SECRET=<在 Entra 门户生成,只显示一次>
SPARKLAB_OIDC_REDIRECT_URI=https://chg.sparklab.wec.slb.com/auth/callback
SPARKLAB_OIDC_SCOPES=openid profile
```

**这四个环境变量名在 `server.js` 的 `OIDC` 配置块里已经存在,只是默认关闭。**

---

## client secret —— 已生成

```
生成日期      2026-11-04
到期日期      2027-11-04(365 天,租户上限;18/24 个月是禁用的)
Value         不在本文件里。它在服务器的环境变量 SPARKLAB_OIDC_CLIENT_SECRET 中
```

### 到期那天会发生什么

**不是报错,是所有人都登不进去,而系统看起来完全正常。**

**登录会在 Entra 那一步失败**,用户看到的是一个通用的认证错误,而日志里只有一行 token exchange 失败。**没有"密钥过期了"这种提示。**

**所以它是一个静默失效,而且发生在最不方便的日子。**

### 现在就要做的两件事

**① 日历提醒设 2027-10-04,不是 2027-11-04**

**提前一个月。** 到期当天再处理,已经来不及找人、走流程、重新部署。

**② 换密钥时的顺序**

```
先建新的 secret → 把新 Value 写进 data/.oidc-secret 或环境变量 → 重启服务 → 确认能登录 → 再删旧的
```

**不要先删后建。** 那中间会有一个窗口,所有正在使用系统的人被踢出去。

---

## 还缺一样(已解决):client secret

**邮件里没有它,需要在 Azure 门户里生成:**

```
Entra 门户 → App registrations → Spark Lab Portal
  → Certificates & secrets → New client secret
  → 填描述(例如 "spark-lab-portal-prod")→ 选有效期
  → 复制 Value(只显示一次,离开页面就看不到了)
```

**注意:要复制 `Value`,不是 `Secret ID`。** 这是最常见的错误。

---

## Admin consent:不需要

**我们只用 `openid profile`,两个都是 delegated,不需要管理员同意。**

**所以邮件里说的"如果需要 Admin Consent 就开工单"那条,对我们不适用。**

**这是当初把 scope 定在最小范围换来的** —— 省了一轮流程。

---

## 这条链现在是通的

```
DPM 登记        ✅  EAR-AA-30907(2026-11-03)
Entra 注册      ✅  client ID 已拿到(2026-11-03)
client secret   ⏳  门户里生成,2 分钟
OIDC 代码       ⏳  待写(/auth/login · /auth/callback · /auth/logout)
托管            ⏳  等 IT 给域名和服务器
```

**前两格都通了,而且没有一格里等着别人。**
