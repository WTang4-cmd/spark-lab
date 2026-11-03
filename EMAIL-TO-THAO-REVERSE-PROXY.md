# 给 Thao 的邮件 —— 反向代理

**工单:** INC014384827
**目的:** 问清公司有没有"已鉴权的反向代理"这条路。**如果有,SSO 就是零代码;如果没有,我们就走自己写的 OIDC。**

---

## 正文(直接复制)

**Subject:** INC014384827 — Is there an authenticated reverse proxy for internal applications?

> Hi Thao,
>
> One question, and it is about infrastructure rather than about my application.
>
> **Does SLB publish internal web applications behind an authenticated reverse proxy** that passes the signed-in user to the application in a header (for example `X-Remote-User` or `X-Auth-Request-Email`)? Several internal sites appear to sign people in automatically without a password prompt, and I would like to know whether they do that through a proxy or by each writing their own OIDC client.
>
> If a proxy exists and our application could be published behind it, that would be simpler than writing the integration ourselves. **If it does not, or if that is not your team, could you tell me who owns it?**
>
> Thanks,
> Tang Wei
> Spark Lab · CHG Well Construction · WTang4@slb.com

---

## 为什么这么问

**① 问的是"有没有",不是"你们能不能做"**

**上一轮已经明确:他们只负责 Azure 应用注册。** 再问"能不能帮我们接 SSO"只会得到同样的答案,而且显得没听懂。

**问"有没有这种设施"是一个新问题,而且他答得上来** —— 就算答案是"不归我管",他也能说出归谁。

**② 主动给了最后一句出口**

> *"If it does not, or if that is not your team, could you tell me who owns it?"*

**这句话让"不归我"变成一个有用的回答,而不是一个死胡同。** 而我们要的正是下一个人名。

**③ 举了实际观察**

> *"Several internal sites appear to sign people in automatically"*

**这不是猜测** —— Quest、Load Chart、KSA Portal 都是这样。**用事实提问,对方更容易认真回答。**

---

## 三种回答,三种下一步

| 他答 | 意味着 | 下一步 |
|---|---|---|
| **有,而且能挂上去** | SSO **零代码** | 问怎么申请、域名怎么给 |
| **有,但要别的手续** | 还是零代码 | 问流程和时长 |
| **没有 / 不归我** | 走我们自己的 OIDC | **代码已经写好了**,只等托管 |

**注意第三种:不管他怎么答,我们都已经有退路了。** OIDC 那条今天写完并测试通过(25 项),所以这封邮件不是在"求一个方案",是在"确认有没有更省事的路"。

---

## 发出去之后

**别等。** 托管那张工单是另一条线,和这封邮件并行。

**如果一周没回音** —— 那说明这条路走不通,直接按 OIDC 走,不用再追。
