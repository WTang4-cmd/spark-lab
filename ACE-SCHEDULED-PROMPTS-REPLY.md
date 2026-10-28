# ACE 的 Scheduled Prompts —— 判断与回信

**Hatem 的答复:** ACE 正在推 *Scheduled Prompts* —— 定义一段 prompt,设定在未来某个时间跑一次或按周期重复。
问这能否解决"去掉人"的问题,并提出可以给 no-prod 环境试用,约两周后正式上线。

---

## 它解决了什么

**这是我们第一次拿到"无人值守执行是被支持的模式"这个确认。**

在此之前的所有答复都指向"给人用的 UI"。**现在至少有一种不经过人的执行方式存在。** 这是进展,应该说。

| 我们的需求 | Scheduled Prompts |
|---|---|
| 去掉人 | ✅ **解决** |
| 提交那一刻触发 | ❌ 按时间跑,不按事件 |
| 结果返回给调用方 | ❌ 输出到某处,不回传 |
| 每次内容不同 | ❓ 看 prompt 是固定还是可带参 |

**所以它解决的是我们两个障碍里的半个。**

---

## 但有一个值得追问的可能

**"定时"可能只是这个功能的默认值,不是它的本质。**

如果一段已保存的 prompt **可以被按需触发**,那么它就是一个**接口** —— 只是默认挂在时间上。

**这正是三个测试问题里最重要的那个。** 如果答案是"可以",那我们就能这样接:

```
提交 → 把原文写进一个队列 → 触发 prompt → 门户取回结构化结果
```

**那是队列,不是同步调用 —— 能接受,只要知道延迟。** 用户体验上退一步(不是立刻显示,而是几秒后),但人仍然没被拉回循环里。

**如果 prompt 是固定文本、不能带参数,那它就不成立** —— 而这个答案两周内就能知道,比等下去好。

---

## 回信(约 200 词)

> Hi Hatem,
>
> That is a real answer — the first that treats unattended execution as a supported mode. Yes please to
> non-prod access; I would rather test than speculate.
>
> Partly it solves it. It removes the person, which is what I could not do. What is less clear is
> whether it fires on an event and returns a value. My case is: someone presses submit, and thirteen
> structured fields have to come back inside that same request, so they see their own idea structured
> while still on the page.
>
> So the test questions would be:
>
> 1. Is the prompt fixed, or can each run carry different text? Every submission is different.
> 2. Where does the output go, and can something else read it?
> 3. Can a run be triggered on demand rather than waiting for the schedule? If so the schedule is only a
>    default, and this becomes an interface I can build against.
>
> If 3 is yes I can work with a queue instead of a call — I would just need to know the latency. If 1 is
> no, it will not fit, and I would rather learn that now.
>
> What do you need from me for access?
>
> Best regards,
> Tang Wei
> Spark Lab · CHG Well Construction · WTang4@slb.com

---

## 为什么这么回

**① 先肯定它解决了什么**

*"It removes the person, which is what I could not do."*

**这句话是真的,而且他会记住。** 之前的往来里他一直在给替代方案,而这一次的方案确实推进了一件事。

**② 说清障碍的形状,不否定方案**

*"What is less clear is whether it fires on an event and returns a value."*

**不说"这不行",说"这里还有两个未知"。** 前者会终止对话,后者会让对方帮你查。

**③ 三个问题问在功能边界上,不是问"Yes/No"**

**第 3 问是那一把钥匙。** 如果"定时"只是默认,整个方案就从"不适用"变成"可用的队列接口"。

**④ 主动接受退一步的方案**

*"I can work with a queue instead of a call."*

**这句话会让他愿意去查第 3 问** —— 因为他知道问了有结果,不会白费。

**⑤ 给出"如果不成"的出口**

*"If 1 is no, it will not fit, and I would rather learn that now."*

**允许失败答案,才拿得到真答案。**

---

## 顺带一句:两周是一个真实的时间点

**"about 2 weeks" 是他给的第一个日期。** 所以这件事现在有了一个可验证的期限 —— **两周后要么能测,要么他得解释为什么不能。** 这在之前的三个月里从没出现过。
