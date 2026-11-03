# 管理员同意 —— 正确的申请入口

**不要发通用 IT 工单。** 有一个专门的表单,而且它自己就会开一张 AD-L3 的工单。

---

## 入口

```
http://azureapirequest.es.slb.com
```

**必须是 `http://`。** 加 `s` 会报证书错误(`ERR_CERT_COMMON_NAME_INVALID`)。

**打开后会跳转到 Power Apps。第一次用会问是否允许 SharePoint 连接器(读写记录)—— 点 `Allow`。**

**页面底部原话:**

> Submitting this form will open ticket to **Active Directory-L3 group** to review the API Consent request.
> If you have any question please send to **ad-domain-admins@slb.com**.

---

## 四个字段这样填

| 字段 | 填什么 |
|---|---|
| **Application (Client) ID** | `4c3cadaf-5c7a-4fc9-8a06-500f86c7bcf2` |
| **API Name** | `Microsoft Graph - openid, profile` |
| **API Type** | `Delegated` |
| **Is the application exposed to external users?** | `No` |

**注意第一栏要的是 Client ID,不是应用名字。** KB 原文:

> Please note don't put Application Name here because Application Name can be changed or duplicated but Application ID is always unique.

---

## API Name 那一栏,为什么这么填

**这个表单是为"你加了哪些 API 权限"设计的。而我们一个都没加。**

**我们只请求了 `openid` 和 `profile`** —— 这是 OIDC 的默认 scope,由 Microsoft Graph 承载,**不是我们手动添加的权限**。

**所以填 `Microsoft Graph - openid, profile` 是准确的**,而且审阅的人一看就明白。

---

## 一个我还不确定的点

**我们遇到的情况可能不是"某个权限需要管理员同意",而是"这个租户禁止用户自行同意,所以所有应用都要管理员批"。**

**这两种情况的处理方式不同:**

| 情况 | 该做什么 |
|---|---|
| 某个权限需要管理员同意 | 这个表单 |
| 租户禁止用户同意 | 需要 AD 团队改策略,或每次都走这个表单批一次 |

**审阅的人会立刻分辨出来。** 如果他们回复"这是策略问题",**那就说明以后每个要登录的应用都得走一遍这个流程** —— 这一点值得记下来,因为它会重复发生。

---

## 如果表单提交不了

**直接发邮件给 `ad-domain-admins@slb.com`。** 这是 KB 里给的地址,而且这个表单本身也是发给他们。

**邮件里说清三件事:**

1. Client ID `4c3cadaf-5c7a-4fc9-8a06-500f86c7bcf2`,应用名 Spark Lab Portal
2. 登录时提示 "Need admin approval"
3. **我们只请求 `openid profile`,没有添加任何 API 权限**

**第 3 点最关键** —— 它把问题从"给我批个权限"变成"为什么连 openid 都要批准",**后一个问题他们会认真回答。**

---

## 背景:为什么不发通用工单

`Create an IT Ticket` 那张表单是三段式:**填 → Next → 知识库推荐 → Proceed with incident creation**。

**`Submit` 在第三段之前一直是灰的**,我在那上面耗了很久,因为看不出原因。

**而它推荐的正是这个专门的 app** —— 系统比我先找到了正确答案。
