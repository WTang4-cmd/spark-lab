# 上线检查表

**用途:** 主机和域名到位那天,按这个顺序验。**前四条在一小时内能验完,第五条要等人从外面访问才知道。**

**顺序不是随意的:** **每条都依赖前一条。** **外网不通,后面全白测。**

---

## 0.0 环境变量:三个开关,一个都不许留

**在启动服务之前先看这一条。** **它们不会自己变,但演示期间开过的会一直留着。**

```bash
# 必须是 true,否则任何人打开就是管理员(读得到所有记录,写得了所有记录)
SPARKLAB_REQUIRE_AUTH=1

# 必须是空。开了它,任何人访问 /demo-as?actor=X 就能变成 X,不需要密码。
# 服务端在 OIDC 同时开启时会拒绝启动,只开它则会打一条大警告 —— 但警告不是控制。
SPARKLAB_DEMO_IDENTITY=

# 只有在反向代理已经鉴权时才设置,值是代理的地址
SPARKLAB_TRUSTED_PROXY=
```

**为什么演示开关这么危险:** 它设置的 cookie 优先级**高于**真实登录会话。**如果两者同时开启,一个已登录的人可以以别人的身份操作,而审计里写的是那个人的名字。**

**服务端现在会拒绝这种组合,但不要让"服务端会拒绝"成为你不检查的理由。**

---

## 0. 先确认包里有什么

```bash
unzip -l spark-lab-*.zip | head -20
```

**102 个文件是对的。** **重点确认这几个存在:**

```
server.js  store.js  oidc.js          ← 三个都要,少一个起不来
site/                                  ← 全部页面和资源
data/roles.json                        ← 少了没人能打分
README-DEPLOY.md
```

**`oidc.js` 曾经不在打包列表里**,那个包解压后一启动就死。**现在的脚本打完会自己启动一次来验,所以理论上不会再漏** —— 但你还是看一眼。

---

## 1. 主机出得了外网吗

**这是第一个要测的,因为它是唯一一个"不通就彻底没办法"的。**

```bash
# 在目标主机上
curl -sS -o /dev/null -w "%{http_code}\n" https://login.microsoftonline.com/41ff26dc-250f-4b13-8981-739be8610c21/v2.0/.well-known/openid-configuration
```

**要看到 `200`。**

**不通的话:** 登录永远失败,错误是 `discovery returned ...` 或者干脆超时。**这需要网络团队放行 `login.microsoftonline.com:443`。**

**替代方案:** **如果有企业代理,`https_proxy` 环境变量可以解决** —— 但那个要单独确认能用。

---

## 2. Node 版本够不够

```bash
node -v
```

**要 `v18` 或更高。** 打包和验证用的是 `v24.21.0`。

**太低的话:** 服务端语法会直接抛 `SyntaxError`,**而且报错指向的行号可能和真正的问题无关**,容易查错方向。

---

## 3. 证书和域名对得上吗

```bash
curl -sSI https://chg.portal.wec.slb.com/health | head -3
```

**要看到 `HTTP/2 200`,而且 `curl` 不报证书错误。**

**如果报 `SSL certificate problem`** —— 证书不对,或者主机名不匹配。

**然后最关键的一条:回调地址必须和 Entra 里登记的完全一致。**

```
Entra 里登记:  https://chg.portal.wec.slb.com/auth/callback
环境变量里:    SPARKLAB_OIDC_REDIRECT_URI=https://chg.portal.wec.slb.com/auth/callback
```

**少一个斜杠、`http` 写成 `https`、域名多一个 `-`,都会失败。** **而失败信息是 `AADSTS50011: redirect URI mismatch`** —— 至少它会说清。

---

## 4. 服务起得来吗,而且身份配置对吗

**按 `README-DEPLOY.md` 设好环境变量,启动,然后:**

```bash
curl -sS http://127.0.0.1:3002/whoami
```

**要看到:**

```json
{ "actor": null, "source": "none", "oidc_enabled": true, "require_auth": true }
```

**四个值都要对:**

| 字段 | 期望 | 说明 |
|---|---|---|
| `actor` | `null` | 匿名访问,本来就该是 null |
| `oidc_enabled` | `true` | **false 说明 `SPARKLAB_OIDC=1` 没设上** |
| `require_auth` | `true` | **false 说明 `SPARKLAB_REQUIRE_AUTH=1` 没设上** |

**这两个 false 是最容易犯的错** —— **服务照常跑,页面照常开,但门是开的,而且没人看得出来。**

**再确认角色表读进去了:**

```bash
curl -sS http://127.0.0.1:3002/api/v1/roles | python3 -m json.tool | head -20
```

**`panel` 里应该有你那几个人的 alias,`placeholders: 0`。**

**如果是空的** —— `data/roles.json` 没在包里,或者 `SPARKLAB_DATA_DIR` 指错了地方。**后果是:所有人都不能打分、不能推进阶段,而错误信息会说"你没有任何角色"。**

---

## 4.5 保留期任务装上了吗(DPQP 那条整改)

**DPQP 的整改任务要求"自动化删除",而这条依赖 timer 被装上并真的跑过一次。**

```bash
systemctl list-timers --all | grep sparklab-retention
tail -5 /data/spark-lab/data/retention.log
node tools/retention.js          # 不带 --apply:只报告,不删
```

| 看什么 | 期望 |
|---|---|
| timer 出现在列表里,`NEXT` 是明天 02:30 | 装上了 |
| `retention.log` 存在 | 至少跑过一次 |
| dry run 的 `records_removed` | 0(新部署没有三年以上的记录) |

**`install.sh` 会装它**,但只有真的跑过一次,你才能对审计说"在运行",而不是"应该会运行"。

## 5. 绑地址和代理 —— 这条决定那个信任是不是漏洞

```bash
# 看它在监听什么
ss -ltnp 2>/dev/null | grep 3002 || netstat -an | grep 3002
```

**关键判断:**

```
绑 127.0.0.1  →  只有本机能连  →  前面的反向代理可信  ✅
绑 0.0.0.0    →  谁都能连      →  必须设 SPARKLAB_TRUSTED_PROXY  ⚠️
```

**为什么重要:** 代码里 **`127.0.0.1` 是无条件信任的**,因为同机的代理从那里连进来。

**如果服务绑在 `0.0.0.0` 而前面没有代理**,那么**任何能连到这个端口的人,加一个 `x-sparklab-actor: DGM` 头,就能以 DGM 的身份做任何事。**

**这种情况必须做两件事之一:**

1. **绑回 `127.0.0.1`**,让代理转发
2. **设 `SPARKLAB_TRUSTED_PROXY=<代理的实际 IP>`** —— 但注意 **`127.0.0.1` 仍然被信任**,所以绑 `0.0.0.0` 的方案仍然不安全

**结论:绑 `127.0.0.1`,让代理转发。** **没有例外。**

---

## 6. 第一次真实登录(必须是人做)

```bash
# 从外面用浏览器访问
https://chg.portal.wec.slb.com/auth/login
```

**应该看到的顺序:**

```
① 微软登录页(或者浏览器已有会话,直接通过)
② 跳回 /auth/callback
③ 落在门户首页
④ 顶部没有"你还没登录"那条横幅
```

**然后:**

```bash
curl -sS https://chg.portal.wec.slb.com/whoami
# 需要带浏览器里的 cookie,所以这一步在浏览器里做:
# 打开 https://chg.portal.wec.slb.com/whoami
```

**要看到:**

```json
{ "actor": "WTang4", "source": "oidc-session", "email": "WTang4@slb.com" }
```

**`source` 必须是 `oidc-session`。** **如果是 `proxy-header`,说明有人从受信代理访问,走的是另一条路 —— 也要能解释。**

---

## 7. 五条里最容易在最后一刻才发现的

**防火墙:用户 → 主机。**

**前面六条你都从主机上或者从你的机器上测的。** **第七条是:一个不在你旁边的人,能不能打开这个网址。**

**所以第七步必须是一条真实的、从别人电脑发起的访问。**

**建议找一个不参与这个项目的人** —— **他对"应该看到什么"没有预期,所以他看到的才是真的。**

---

## 出问题时的对照表

| 症状 | 大概原因 | 查哪里 |
|---|---|---|
| 502 / 打不开 | 服务没起,或代理没指对 | 服务日志有没有 `Spark Lab — Innovation Operating System` |
| 登录后跳回首页但没身份 | cookie 没设上 | `/whoami`;回调地址是否 https 且域名一致 |
| `AADSTS50011` | 回调地址不匹配 | Entra 里那条 URI 和环境变量逐字符对 |
| `AADSTS7000215` | secret 不是 Value | 重新生成一个,复制 **Value** |
| `sign-in attempt has expired` | 从 `127.0.0.1` 开始登录,但回调是 `localhost` | 用同一个主机名开始 |
| 能登录但一提交就 401 | 会话没到浏览器 | cookie 是否 `Secure` 且 https |
| 能登录但不能打分 | 角色表没读到 | `/api/v1/roles` 里的 `panel` |
| 页面正常但按钮全灰 | 前端缓存了旧版本 | 硬刷新;检查包里的 `site/` 是否最新 |
