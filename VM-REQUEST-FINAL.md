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
| **Operating System** | **`Linux RedHat 9.X`** |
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


---

# 补充:云工作区已就绪(2026-11-06)

**这几栏现在有确定的值了,照填。**

## Cloud Work Area Information

| 栏位 | 填什么 |
|---|---|
| **Do you have an existing cloud work area?** | `Yes` |
| **Subscription / Project Name (ID)** | `cn101830-p-wcd-bsys-30907` |
| **Environment** | `Prod (Prod)` |

**订阅 ID:`9594704f-0552-42ac-9500-69a7918e96d0`**

**Owner 角色已分配给 `adm-wtang4@slb.com`。**

**订阅名的每一段:**
```
cn101830     订阅代码
p            生产
wcd-bsys     Well Construction Business Systems
30907        DPM 号 —— 唯一对应 EAR-AA-30907
```

## Management Information

| 栏位 | 填什么 |
|---|---|
| **AD Admin Group** | **`adm-WTang4`** |

**依据:HHO 的说明是"所有权只授予 ADM 账号,申请里必须写明相关 ADM 账号"。**

**所以这一栏填的是那个 ADM 身份,不是某个 AD 组。**

**前置条件:该账号必须已经通过 IAM 同步到云。** **没同步的话,填了也认不出来。**

## Server Information(点 Add 后填)

```
Server Role           Web
Database Technology   -- None --
Operating System      Linux RedHat 9.X
Region                North Europe
Size of the VM        Standard_D2ads_v5 (2 vCores, 8GB)
Disks                 SSD
Disk Size             128
```

## Additional Information

```
Backup Requirement          Yes(默认已开)
Special Backup Retention    留空,用标准
Monitoring Required         Yes(默认已开)
HA/DR                       No
Miscellaneous Resources     空着
```

## 前置条件(不是这张单上的栏位,但决定它能不能用)

```
① adm-WTang4 已通过 IAM 同步到云
② CyberArk 里对该账号点了 resume(否则密码停止轮换,到期自动禁用)
```

**两件都做完,机器到手才真的进得去。**

---

# 2026-11-20 —— 授权死锁,以及它怎么解开的

**这不是预案,是实际发生过的。下次谁接到这台机器,照这条链走。**

## 死锁长什么样

```
云运维(Samritha)说:无法看到订阅 CN101830-P-WCD-BSYS-30907
  → 原因:运维组在订阅上没有任何角色
  → 要修就得给订阅加 RBAC 角色
  → 但订阅 Owner 是 adm-wtang4@slb.com(特权 ADM 账号)
  → 业务侧 WTang4 只有 Reader,且 PIM 里无 Eligible 角色
  → 谁也加不了
```

**一句话:Owner 挂在一个 PAM 托管的账号上,而业务侧的日常账号只有只读。**

## 解开的三步

1. **CyberArk 里把账号弄可用**:`adm-WTang4` 当时状态 `Not compliant` → 点 **Reconcile**
   → 变 `Compliant` → 再 **Copy** 取密码。
   **顺序不能反:先 Reconcile 再 Copy**,否则拿到的是旧密码(第一次登录失败就是这个原因)。
2. **用 `adm-wtang4@slb.com` 登录门户**。该账号在这个订阅上是 **Owner(Active permanent)**,
   **不需要 PIM 激活**。
3. **加三条角色分配**(Role assignments,scope 是订阅本身):

| 角色 | 成员 |
|---|---|
| `Contributor` | `ITCloudPrivileged-OperationAdmins` · `Other - ITCloudPrivileged-OperationAdmins` · `Other - itops-azure-enterprise-network-admins` · `CloudOps-Terraform-Prod-4032` · `Commvault` |
| `Backup Contributor` | `Other - ITCloudBackup_admin 1000019122` |
| `Monitoring Contributor` | `Other - ITCloudMonitoring_Admin 1000024494` |

## 五个容易踩的坑

1. **`Other - X` 是组的真实名字,不是"跨租户"标记。**
   `ITCloudPrivileged-OperationAdmins` 和 `Other - ITCloudPrivileged-OperationAdmins`
   是两个独立组,各有一个 Object ID。七行全部都能加。
2. **`Contributor` 不在 `Job function roles` 页签**,在 **`Privileged administrator roles`**。
3. **备份组和监控组不要给 Contributor**,各给 Backup / Monitoring Contributor——否则是超权。
4. **一次分配可以选多个成员**,五组合成一条,不用分五次。
5. **Description 填工单号**(`SCTASK1844011`),半年后被问"谁为什么加的"时有据可查。

## 之后的状态

加完角色 → 运维能看到订阅 → VM 可以开始建。
密码 **每 24 小时轮换**,所以每次用 ADM 账号都要重新从 CyberArk 签出。
