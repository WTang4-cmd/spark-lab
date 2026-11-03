# ESM 工单 —— 管理员同意(Admin Consent)

**用哪条:** `Create an IT Ticket`(通用那条)。不要用 Business Application 那条 —— 它要求先选 CMDB 里的应用,而我们的应用不在里面。

**入口:** `https://esm.slb.com/esc` → Services → 搜 "Create an IT Ticket"

---

## 照抄这四项

```
Urgency:  2 - Medium

Short Description:
Spark Lab Portal - admin consent required for app registration (EAR-AA-30907)

Continue with record creation:  Yes      ← 默认是 No,必须改
```

## Details 粘贴这段

```
Application: Spark Lab Portal
Client ID: 4c3cadaf-5c7a-4fc9-8a06-500f86c7bcf2
DPM record: EAR-AA-30907
Tenant: 41ff26dc-250f-4b13-8981-739be8610c21

Sign-in stops with "Need admin approval" before the user reaches the application.
The app requests only openid and profile - no Graph permissions, no API permissions,
no admin scopes.

Please grant tenant-wide admin consent, or confirm how an application requesting
only openid profile is expected to obtain user consent.
Please assign to the Active Directory-L3 group.

Please also confirm "Allow public client flows" remains OFF - this is a confidential
client with a secret.
```

**然后 Submit。**

**如果 Submit 是灰的:** 页面上会有一个红字或红框指着没填的字段 —— 把那个截图发我。

---

# 以下是背景,不用照着做

## 为什么是通用那条

| 入口 | Submit | 说明 |
|---|---|---|
| **Create an IT Ticket** | 我这边锁死 | **用它**,人工按 |
| **Create an IT Ticket for Business Application** | 可用 | 但必须先选 CMDB 里的应用 |

**业务应用列表 101 项(虚拟滚动)。** 我只看到开头十几个,所以"我们的应用不在里面"是推断 —— 但应用今天才注册,**进 CMDB 通常不是当天的事**。

**要进那个列表,得先走:**

```
Register an Application
Register a new application into Application Portfolio Management
sys_id 125ce63ce4001410f877ce457cda6b55
```

**DPM(`EAR-AA-30907`)和 ESM 的 APM 是两个不同的登记处。** DPM 有了不代表 ESM 资产库里有。

**这件事迟早要办** —— 以后任何关于这个应用的工单,都要先能在 CMDB 里找到它。
