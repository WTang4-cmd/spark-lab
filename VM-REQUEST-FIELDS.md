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
| **Region** | **`North Europe`** / `West Europe` / `South Central US` —— **三选一,而这个选择就是 DPQP Q7 的答案** |
| **Networking** | VNet + subnet —— **需要网络团队给** |
| **Domain Name** | `DIR.SLB.COM`(默认) |

**关于 Environment:** 一次申请 Prod 更省事,但没有验证环境就上 Prod 有风险。**如果只能选一个,选 `Prod`,并在本地先跑通(已经跑通了)。** 如果两个都申请,成本翻倍而收益不大。

**关于 Region:** **这一栏值得想一分钟。** 它同时决定:

```
DPQP Q7   服务器物理位置
TCC       数据驻留
延迟      中国用户访问欧洲会慢,但内部工具能接受
```

**`North Europe`(爱尔兰)或 `West Europe`(荷兰)是常规选择。** **`South Central US` 对亚洲用户更远。**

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

## 三、这份指南没回答的两件事

**① 域名 `chg.sparklab.wec.slb.com` 从哪来**

**指南里的 Domain Name 是 `DIR.SLB.COM` —— 那是服务器加域的域,不是网站的域名。**

**而我们的回调地址已经登记成 `https://chg.sparklab.wec.slb.com/auth/callback`。**

**所以还需要:一个 DNS 记录 + 一张证书。** **而这两件事在 ESM 里有各自的知识库:**

```
Requesting Microsoft Private Internal & DigiCert Public External Certificate
    ← 证书走这个
```

**② 反向代理那条路还在不在**

**`Access Internal SLB Websites on Managed Mobile Devices using Azure AD App Proxy Guide`** —— **Azure AD Application Proxy 确实存在,而且有 SLB 的指南。**

**它可能让你根本不需要一个面向用户的域名和证书** —— 但**它主要是给移动设备用的**,是不是适合内部桌面访问,要读那份指南才知道。

**值得在读之前先花两分钟看一眼。** **如果适用,这是最省事的一条。**

---

## 四、一句话总结

**这不是一个"给我一台服务器"的请求。**

**这是一个"跑一个进程、挂一个 64G 的盘、放在北欧洲"的请求 —— 而最小档的机器它还用不满。**
