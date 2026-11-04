# 托管申请 —— Spark Lab

**一句话:** 应用已经做完了,**只差一台服务器和一个域名。** 这不是"再给我一个平台",是"跑一个进程,把一个名字指过来"。

---

## 一、要什么(就三样)

```
① 一台能跑 Node.js 的主机(或一个已有的应用托管位)
② 一个 DNS 记录:chg.sparklab.wec.slb.com
③ 这个域名的 HTTPS 证书
```

## 二、这个应用有多轻

**这不是客套,是它真的小:**

```
语言           Node.js(只用内置模块,没有任何第三方依赖)
启动           node server.js
外部依赖       无。不连数据库,不连消息队列,不调外部 API
数据           一个 JSON 文件 + 一个图片目录,都在本地磁盘
内存           几十 MB
CPU            几乎空闲(内部工具,几十个用户)
```

**没有数据库,没有缓存层,没有构建步骤,没有容器镜像要维护。** **一次 `scp` + 一个进程,就能起来。**

## 三、已经就绪的部分(不用你们做)

| 项 | 状态 |
|---|---|
| **DPM 登记** | ✅ `EAR-AA-30907`,Tier-3,Internal (Private),Homegrown,Web Based,无客户数据 |
| **Entra 应用注册** | ✅ `Spark Lab Portal`,client ID `4c3cadaf-5c7a-4fc9-8a06-500f86c7bcf2` |
| **管理员同意** | ✅ 已授予(`INC014521938`) |
| **回调地址** | ✅ **已经按 `https://chg.sparklab.wec.slb.com/auth/callback` 登记好了** |
| **单点登录** | ✅ 代码写完并对着真租户验证通过 |

**最后一行是关键:域名一到位,登录就能用,不用改任何配置。**

## 四、两种给法,哪一种都行

### 走法 A:挂到现有的鉴权反向代理后面

**如果 SLB 已经有这样一个代理**(它把登录用户塞进一个 HTTP 头),**这个应用天生就支持:**

```
SPARKLAB_TRUSTED_PROXY=<代理的 IP>
```

**设上这个变量,它就只认那个代理传来的身份,不认别处的。** **不用改代码。**

**这是最省事的一条,而且和"SSO 怎么接"是同一个问题的两个答案。**

### 走法 B:给我一台主机,我自己起

**给我一台能跑 `node server.js` 的机器、一个域名、一张证书。** **我这边所有东西都是现成的。**

## 五、要问的那句话(可以直接转发)

> **Does SLB publish internal web applications behind an authenticated reverse proxy** that passes the
> signed-in user to the application in a header (for example `X-Remote-User` or `X-Auth-Request-Email`)?
> Several internal sites appear to sign people in automatically without a password prompt, and I would
> like to know whether they do that through a proxy or by each writing their own OIDC client.
>
> If such a proxy exists and our application could be published behind it, that is simpler than running
> our own host. **If it does not, or if that is not your team, could you tell me who owns it?**
>
> The application itself is small: one Node.js process with no external dependencies, a local JSON file
> for data, and one hostname - `chg.sparklab.wec.slb.com` - already registered as the redirect URI in
> Entra, with admin consent granted.

## 六、我不知道该问谁 —— 但这件事不该靠猜人名

**ESM 的服务目录里有 `IT & Digital → Hybrid Hosting` 这一类,但我现在登录过期,打不开确认。**

**所以建议的顺序是:**

```
① ESM → Services → 搜 "hosting" 或 "virtual machine"
   → 如果目录里有对应的申请项,就走那个(它会自己路由到对的人)

② 没有的话 → 在现有工单 INC014384827 上直接问
   → 那张单已经在 Thao 手上,而且问的就是同一件事

③ 还不行 → 开一张新单,正文用上面第五节那段
```

**第 ② 条其实最稳:** **那张单没关,而且"SSO 怎么接"和"托管在哪"本来就是一件事。**

---

## 七、为什么这件事值得催

**现在所有东西都在一台笔记本上。**

**代码是好的,登录是通的,权限是落到人的 —— 但它只在一个人打开的终端里活着。** **那个人合上电脑,系统就没了。**

**而域名这一步是**不可并行的**:** **它不给,后面所有事都停着。**

---

## 附:给 IT 的技术摘要(如果他们问)

```
Application    Spark Lab — innovation intake and review portal
Runtime        Node.js (>=18), no third-party dependencies
Start          node server.js  (PORT and HOST from environment)
State          ./data/records.json, ./data/roles.json, ./data/uploads/ (local disk)
Outbound       HTTPS to login.microsoftonline.com only (OIDC token exchange)
Identity       OIDC authorization code + PKCE; session in a signed HttpOnly cookie
Access         Reads open; writes require a signed-in SLB identity
Hostname       chg.sparklab.wec.slb.com
DPM            EAR-AA-30907 (Tier-3, Internal (Private), no customer data)
```


