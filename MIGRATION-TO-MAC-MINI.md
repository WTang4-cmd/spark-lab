# 迁移到 Mac mini —— 2026-11-20

**结论:代码完整可用,本地服务已跑通。登录在本机未验证成功,留到 Azure VM 上处理。**

---

## 一、文件去哪了

| 内容 | 位置 | 大小 |
|---|---|---|
| 项目(代码、测试、文档、记录库) | `~/spark-lab` | 102 MB |
| 对话存档(`INDEX.md` + Markdown/`jsonl.zstd`) | `~/sparklab-archive/dsh-conversations` | 104 MB |
| 对话里的图片附件 | `~/sparklab-archive/attachments` | 328 MB |

原始 `Downloads/Sparklab/*.tar.gz` 未删除,可作二次备份。

**重要:`data/roles.json` 和 `data/.oidc-secret` 这次是跟着一起过来的。** 打包说明里说它们"不在这份包里、换机器后登录会坏"——实际两个都在,所以 Entra 配置不需要重建。

---

## 二、迁移后的验证结果

| 检查 | 结果 |
|---|---|
| `node tools/smoke.js` | 15/15 |
| `./tools/regression.sh` | 686/686 |
| `bash tools/healthcheck.sh` | 5/5 |
| 记录库 | 9 条记录,`records.json` + `audit.json` 完整 |
| 页面渲染 | 1440 宽度下首页、三层玻璃架构、实时投影正常,无控制台报错 |

### 修掉的一处硬编码

`tools/intake-verify.js` 原先把截图输出目录写死成
`/Users/WTang4/Documents/deepseek-harness/default-workspace/spark-lab/design/shots`,
在新机器上 `ENOENT` 崩溃(回归停在 679 项)。已改为相对项目根:

```js
const OUT = path.join(__dirname, '..', 'design', 'shots');
```

**这曾是全项目唯一影响运行的绝对路径。**

---

## 三、登录:结论与证据

**失败现象**(2026-11-20,本机 Chrome,从 `http://localhost:3002/auth/login` 进入):

> Sign-in failed: the sign-in attempt has expired, or it was started from a different address
> than the callback is registered under. Start again from localhost:3002.

这句话是 `oidc.js:217` 的**自定义文案**,只在一种情况下出现:回调时**读不到或验不过 `sparklab_oidc` 这个临时 cookie**(`oidc.js:208-219`)。它不是 Entra 报的错。

### 已经排除的

| 怀疑点 | 证据 | 结论 |
|---|---|---|
| client ID / 回调地址没登记 | `authorize` 请求返回 45 KB 正常登录页,无 `AADSTS50011` | 已登记 |
| client secret 失效 | 用无效 code 打 token 端点,返回 `invalid_grant`(AADSTS9002313)而非 `invalid_client`/`AADSTS7000215` | **secret 有效**,2027-11-04 到期 |
| 代码里 cookie 没设/设错 | 服务端复现:`/auth/login` 返回 `sparklab_oidc=…`;带上该 cookie 打 `/auth/callback` 能通过验签(只差 state 对应) | **cookie 链路本身正常** |

### 剩下的两个可能

1. **10 分钟窗口过期。** `TRANSIENT_SECONDS = 600`(`oidc.js:31`)。中间切去别的窗口、输密码、过 MFA 都可能超时。这次从发起到报错确实隔了数分钟。
2. **跨主机名。** cookie 不跨 `localhost` / `127.0.0.1`,而回调只登记了 `localhost:3002`。

**不是代码 bug。** 下次复现时只需要一条证据就能定死是哪一个:在回调失败那一刻看 Chrome 的
`sparklab_oidc` cookie 还在不在(DevTools → Application → Cookies → localhost:3002)。

### 想让它更稳(可选,未做)

- `TRANSIENT_SECONDS` 从 600 提到 1200~1800:代价是一个稍长的重放窗口,收益是慢用户不再被踢。
- 回调失败时把"cookie 在不在"写一行到 stderr:下次不用猜。

---

## 四、Azure VM 上的清单

生产回调 **`https://chg.portal.wec.slb.com/auth/callback` 已经在 Entra 登记**(见
`HOSTING-REQUEST.md`),admin consent 已授予(`INC014521938`)。**域名一到位,登录就能用。**

```bash
# 1. 拷贝
scp -r spark-lab/  <vm>:/data/spark-lab/

# 2. 环境变量(放 systemd unit 或 /etc/sparklab.env,不要写进代码)
SPARKLAB_OIDC=1
SPARKLAB_OIDC_ISSUER=https://login.microsoftonline.com/41ff26dc-250f-4b13-8981-739be8610c21/v2.0
SPARKLAB_OIDC_CLIENT_ID=4c3cadaf-5c7a-4fc9-8a06-500f86c7bcf2
SPARKLAB_OIDC_CLIENT_SECRET=<data/.oidc-secret 里的值,或新建>
SPARKLAB_OIDC_REDIRECT_URI=https://chg.portal.wec.slb.com/auth/callback
SPARKLAB_OIDC_SCOPES=openid profile
SPARKLAB_REQUIRE_AUTH=1
PORT=8080
HOST=0.0.0.0

# 3. 启动
node server.js        # 只监听回环,由前面的代理收 HTTPS
```

### 两个必须注意的点

1. **代理要传 `X-Forwarded-Proto: https`。** `oidc.js:176` 用这个头判断是否给 cookie 加
   `Secure`。不传的话,TLS 在代理上终止,应用仍以为自己是 http,session cookie 就不带
   `Secure`——能登录,但不是它该有的安全级别。
2. **`data/.oidc-secret` 是唯一一份可用的 secret 副本**,2027-11-04 到期,而且过了就再也读不出来。
   建议上 VM 时第一件事:在 Entra 里**新建**一个 secret 写进 VM 的环境变量,确认能登录后再删旧的
   (顺序反了会有一段全员登不进的窗口,见 `ENTRA-REGISTRATION.md`)。

### 部署后的验收

```bash
curl -s http://127.0.0.1:8080/health                    # {"status":"ok",...}
curl -s -o /dev/null -w '%{redirect_url}' https://chg.portal.wec.slb.com/auth/login
# 应跳到 login.microsoftonline.com,且带 redirect_uri=https%3A%2F%2Fchg.sparklab...
# 浏览器登进去 → /whoami 应显示 WTang4
```

---

## 五、日常命令

```bash
cd ~/spark-lab
./tools/run-oidc-local.sh      # 带 Entra 登录,http://localhost:3002
PORT=3010 node server.js        # 无鉴权预览,看图用
node tools/smoke.js             # 4 秒,15 项
./tools/regression.sh           # 2.5 分钟,686 项
```
