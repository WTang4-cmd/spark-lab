# VM 申请 —— 最终填写表

**TCC 已通过:`EAR99`,RITM1457283。所以 `TCC Completed` 现在填 `Yes`。**

**开单路径:** ESM → Services → 搜 `Provisioning Virtual Machine` → 走那一项(不是通用 IT 工单)

---

## 应用信息

| 栏位 | 填什么 |
|---|---|
| **SSR / DPM ID** | `EAR-AA-30907` |
| **Application Name** | `Spark Lab` |
| **Contact(s)** | Wei Tang |
| **TCC Completed** | **`Yes`** ← 昨晚只能填 No,今天可以填 Yes |
| **Data Classification** | `Private` |
| **Data Residency Constraints** | `No` |
| **Reason for Request** | 见下 |
| **Additional Comments** | 见下 |

**Reason for Request:**

```
Internally hosted web application for innovation intake and review within CHG Well
Construction. One Node.js process, no database and no third-party dependencies.

TCC classification complete: EAR99 (RITM1457283). The application is currently blocked on
hosting: the DPQP and the TCC questions on data residency both require the server location,
which cannot be stated until a host is allocated.
```

**Additional Comments:**

```
No database is required. The application stores its data in local JSON files and a local
image directory on a 64GB data disk mounted at /data. Only Oracle and SQL are supported by
the hosting team, so this is noted explicitly rather than selecting a technology that would
not be installed.
```

---

## 环境

| 栏位 | 填什么 |
|---|---|
| **Virtual Machine Environment** | `Azure` |
| **Cost Center** | 你的 |
| **Business Unit** | `pm-do (Digital Operations)` |
| **Environment** | `Prod`(如果只能选一个);两个都申请也可以 |
| **Region** | **`North Europe`** |
| **Networking** | VNet + subnet —— 网络团队给 |
| **Domain Name** | `DIR.SLB.COM`(默认) |
| **Storage Account** | 留空(可选项) |

---

## 服务器

| 栏位 | 填什么 |
|---|---|
| **Server Role** | `Application` |
| **Database Technology** | **见 Additional Comments** |
| **Operating System** | **`Linux RedHat 8.x`** |
| **Size of VM** | **`Standard_D2ads_v5`(2 vCores, 8GB)** —— 最小档 |
| **Disks** | OS 64GB + 数据盘 64GB,挂载点 `/data` |
| **AD Admin Group** | 你的运维组 |

---

## 附加

| 栏位 | 填什么 |
|---|---|
| **Backup Requirement** | **`Yes`** |
| **Monitoring Required** | `Yes` |
| **Site ID** | 仅 OnPrem 需要,Azure 不用 |
| **本地基础设施相关(视频监控/门禁)** | `No` |
| **与特定地点相关的活动** | `No` |
| **需要 HA/DR** | `No` |
| **Attachments** | 见下 |

**附件建议:**

```
TCC-Software-Component-Statement.pdf     组件声明
RITM1457283.pdf                          TCC 分类结果(EAR99)
```

---

## 三处必须和其他表一致

```
Region = North Europe      →  和 TCC Use Q5、Technical Design Q16 一致
Data Classification = Private  →  和 DPM 登记一致
TCC Completed = Yes       →  和 RITM1457283 一致
```

**三处对得上,就不会被问。**
