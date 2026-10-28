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

## 回信(约 130 词 —— 直接问)

> Hi Hatem,
>
> Yes please to the non-prod access.
>
> **One direct question first: does Scheduled Prompts expose an interface I can call — something that takes
> text in and returns JSON out, on demand?** That is the thing I actually need, and everything else follows
> from it.
>
> If it does, the three things I would test are: whether each run can carry different text, where the
> output goes and whether something else can read it, and whether a run can be triggered rather than
> waiting for the schedule.
>
> If it does not, then it does not fit my case — someone presses submit and needs the structured fields
> back inside that request — and I would rather know now than in two weeks.
>
> What do you need for access?
>
> Tang Wei
> Spark Lab · CHG Well Construction · WTang4@slb.com

---

## 为什么第一版绕了,以及为什么那是错的

**第一版把"有没有接口"藏进了三个行为问题里。** 用户的意见是对的:那是在绕。

**绕的原因:** 前面每次直接要接口,都被导向 "you can use Workspaces"。所以第一版改用行为描述,想让他无法绕开。

**但那是防御动作,不是沟通需要。** 而且它有一个真实的代价:

| 直接问 | 绕的问法 |
|---|---|
| 答案只能是"有"或"没有" | 可以答成"这个功能应该能帮上忙" |
| 无法被引导到别的产品 | 容易被引导 |
| 一句话 | 三段话 |

**模糊的问题得到模糊的答案,这才是真正的风险。** 护住对话的代价是把需求问丢了。

**三个子问题不是"问题",是"如果答案是有,我要验什么"** —— 它们应该出现在前提成立之后,而不是替代那一问。

---

## 为什么直接问更好

**① 它不能被答成别的东西**

*"Does Scheduled Prompts expose an interface I can call"* —— **这个问题的答案只能是有或没有。** 没有空间回答"你可以试试 Workspaces"。

**② 它把需求说清楚了,而不是把方案描述清楚了**

**之前几轮我问的是"能不能去掉人",那是需求。** 这个问的是"有没有可调用的东西",那是接口。**两者不是一回事,而后者才是我真正缺的。**

**③ 它给出了失败的条件**

*"If it does not, then it does not fit my case ... and I would rather know now than in two weeks."*

**这一句让"没有"成为一个可接受的答案**,而不是需要回避的结论。

---

## 仍然保留的一句话

*"If it does, the three things I would test are ..."*

**这句留着,但它现在是验收清单,不是问题本身。** 它证明我不是在问一个笼统的问题 —— **我知道自己拿到之后要验什么。**

---

## 两周这个期限仍然成立

**"about 2 weeks" 是这条线上第一个具体日期。** 两周后要么能测,要么他得解释为什么不能。

