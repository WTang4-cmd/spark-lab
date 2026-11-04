# VM 申请 —— 逐项填写(KB0071977)

**来源:** ESM KB `IT - ESM Request Submission Guidelines for Provisioning Virtual Machine`
**路径:** IT (Knowledge Base) › Digital Operation - Cloud Services - Hybrid Hosting - Hosting Services

---

## 一、先记住三件事

**① TCC 问在 VM 之前**

表格里有一栏 **`TCC Completed`**,说明写的是 "Please specify if you completed the TCC assessment **before** requesting the VM"。示例填的是 `No`。

**所以官方顺序是 TCC 先、VM 后。** 不是硬拦,但填 `No` 会被问一句。

**② 最小的机器就够**

Azure 最小档 **`Standard_D2ads_v5`(2 vCores / 8GB)**。**对一个 Node 进程,这已经是过剩了。** 在申请里说清这一点,它就是一个"顺手"的请求。

**③ 备份必须选 Yes**

**这个应用的全部数据在一个本地目录里,而且没有别的地方有副本。** 不选备份,一次磁盘故障就是全部丢失。

---

## 二、逐项答案

### 应用信息

| 栏位 | 填什么 |
|---|---|
| **SSR / DPM ID** | `EAR-AA-30907` |
| **Application Name** | `Spark Lab` |
| **Contact(s)** | Wei Tang(应用所有者) |
| **TCC Completed** | `No`(如果你先做完 TCC,填 `Yes`) |
| **Data Classification** | **`Private`** —— 与 DPM 登记一致(Internal (Private)) |
| **Data Residency Constraints** | `No` |
| **Reason for Request** | 见下方建议措辞 |
| **Additional Comments** | `None` |

**Reason 建议措辞:**

```
Internally hosted web application for innovation intake and review within CHG Well
Construction. One Node.js process, no database, no third-party dependencies. Currently
blocked: two compliance questionnaires (DPQP and TCC) both require the hosting location,
which cannot be stated until a host is allocated.
```

### 环境

| 栏位 | 填什么 |
|---|---|
| **Virtual Machine Environment** | **`Azure`**(如果有 OnPrem 的现成资源,也可以,但 Azure 选项最完整) |
| **Cost Center** | **你的** |
| **Business Unit** | `pm-do (Digital Operations)` |
| **Environment** | 先 `NonProd (Dev)`,验证通过后再申请 `Prod` —— **或者一次申请 Prod**(见下方建议) |
| **Region** | **`North Europe`** ← **已定(2026-11-04)** |
| **Networking** | VNet + subnet —— **需要网络团队给** |
| **Domain Name** | `DIR.SLB.COM`(默认) |

**关于 Environment:** 一次申请 Prod 更省事,但没有验证环境就上 Prod 有风险。**如果只能选一个,选 `Prod`,并在本地先跑通(已经跑通了)。** 如果两个都申请,成本翻倍而收益不大。

### 关于 Region —— 已定 North Europe,但有一个后果要确认

**选定:`North Europe`(Azure 爱尔兰)。**

**这个选择同时决定了三件事:**

```
DPQP Q7   服务器物理位置 = Ireland (Azure North Europe)
TCC       数据驻留 = EU
延迟      中国用户到爱尔兰约 200–250ms,内部工具可接受
```

**⚠️ 但它带来一个需要确认的合规问题:**

**CHG WC 的使用者大部分在中国。他们的姓名、评分、照片会从中国传输到爱尔兰存储。**

**这可能触发中国《个人信息保护法》的跨境传输要求**(通常需要标准合同备案、认证或安全评估之一)。

**这正是 TCC 和 DPQP 会关心的事。** **所以在填 VM 申请之前,值得向 TCC/Legal 确认一句。**

**如果结论是"不可以跨境",还有一条路:VM 表单里的 `Virtual Machine Environment` 选 `OnPrem`,然后 `Site ID` 填一个中国的站点。** **那样数据不出境,但申请周期通常更长。**

**这个判断不该由我做,也不该由代码决定。**

### 服务器

| 栏位 | 填什么 |
|---|---|
| **Server Role** | `Application` |
| **Database Technology** | **⚠️ 见下方 —— 我们没有数据库** |
| **Operating System** | **`Linux RedHat 8.x`** —— **不要选 Windows,Node.js 在 Linux 上是常态** |
| **Size of VM** | **`Standard_D2ads_v5`(2 vCores, 8GB)** —— 最小档 |
| **Disks** | OS 64GB + 数据盘 64GB,挂载点 **`/data`** |
| **AD Admin Group** | **你的** —— 谁管这台机器 |

**⚠️ Database Technology 这一栏是个真问题。**

**指南写着"Only Oracle and SQL database technologies are supported by HHO teams"。** **而我们没有数据库 —— 数据是一个 JSON 文件加一个图片目录。**

**三种可能:**

1. **下拉里有 `None`** → 选它
2. **下拉强制选一个** → **在 Additional Comments 里写明"no database required, local file storage only"**
3. **被问起** → 那是一个说清"这个应用有多轻"的机会,不是问题

**不要为了让它过而随便选一个 Oracle —— 那会让后面所有人以为你要一个数据库。**

### 附加信息

| 栏位 | 填什么 |
|---|---|
| **Backup Requirement** | **`Yes`** —— 见上文 |
| **Monitoring Required** | `Yes` |
| **Site ID** | 仅 OnPrem 时需要 |
| **本地基础设施相关(视频监控/门禁)?** | `No` |
| **与特定地点相关的活动?** | `No` |
| **需要 HA/DR?** | `No`(首次部署不需要) |
| **Attachments** | 可以附 DPM 编号和相关文档 |

---

## 三、关于反向代理 —— 读完了,不需要

**那一篇 `Azure AD App Proxy` 指南(KB0010147)是给移动设备用的**,不是在讲怎么发布一个应用:

> 路径:`Digital Operation - Mobility - Mobile Network Access`
> 描述:access approved internal websites **on your mobile device when away from the office**
> 允许清单只有四个:InTouch、LoadChart、MyStatements、eJourney

**关键:App Proxy 发布的是一个已经在内部跑着的地址。它不提供主机。**

**所以它永远不替代 VM,它只替代"网外访问"那一段。**

**而我们的用户在公司网络里。** **办公室电脑只要能解析这个域名,就能打开这个应用 —— 不需要代理。**

**所以路径是:**

```
① VM(Hybrid Hosting)
② 内部 DNS 记录:chg.sparklab.wec.slb.com
③ 证书
④ 完
```

**什么时候才需要 App Proxy:** **要让手机或在家的人访问的时候。** **那时的申请路径是 `https://apps.slb.com/` → 找到 app owner → 按 `Onboarding Legacy App for Remote Access - App Owner Guide` 走。**

**现在不需要。**

---

## 四、还差的两件

**① 内部 DNS 记录**

**VM 申请里的 `Domain Name` 是 `DIR.SLB.COM` —— 那是服务器加域的域,不是网站的域名。**

**`chg.sparklab.wec.slb.com` 是 `slb.com` 下的一个子域。** **这个记录要单独要。**

**② 证书**

**ESM 里有专门的知识库:`Requesting Microsoft Private Internal & DigiCert Public External Certificate`。**

**内部应用通常是 Microsoft Private Internal 那一种。**

---

## 五、一句话总结

**这不是一个"给我一台服务器"的请求。**

**这是"跑一个进程、挂一个 64G 的盘、放在北欧洲、给一个内部域名" —— 而最小档的机器它还用不满。**
