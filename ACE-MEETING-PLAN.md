# 周五会议 —— 30 分钟,只要一个结论

**背景:** 邮件已经停住了(问 Hatem 的那封没回),再发一封大概率还是停住。**开会是对的。**

**但风险很明确:会开完变成"我们回去看看"。** 所以会前把目标写进邀请里,会上按顺序要三个答案。

---

## 邀请正文

**Subject:** ACE integration for Spark Lab — 30 min, one decision

**Body:**

> Hatem, Swayan, Gokulnath,
>
> Rather than another email thread, 30 minutes.
>
> **The objective is one decision, not a briefing.** I need to know whether the portal I am building can
> call ACE, and if not, what it should call instead. I have attached a one-page specification so nobody
> has to prepare.
>
> **Three questions, in this order:**
>
> 1. **Is there a programmatic route to ACE today** — an endpoint that takes text and returns JSON against
>    a schema? If the answer is no, that is fine and it settles it.
> 2. **If not today, is it on the roadmap,** and roughly when? A "not on the roadmap" answer is equally
>    useful.
> 3. **If it is not ACE, which approved model endpoint should a business application use?** I understand
>    Azure OpenAI inside the SLB tenant is the usual pattern, and I would like to know who approves access
>    to it.
>
> **Hatem — could you bring whoever owns the integration roadmap on your side?** I understand from the ACE
> documentation that it sits with DES and D&A in Pune. If they are not in the room, I suspect question 1
> cannot be answered and we will need a second meeting.
>
> For context: the portal works today on a deterministic engine. This is about the quality of the
> structured fields, not about whether the product functions. So there is no urgency — I would rather have
> a clear no than a fast maybe.
>
> Thanks,
> Tang Wei

**加附件:** `ACE-INTERFACE-SPEC.md` 转 PDF

---

## 为什么这么写

**① 标题就写"one decision"**

**这不是修辞。** 有明确目标的会,30 分钟够;没有目标的会,一小时也不够,而且会散。

**② 明确要求带集成的人**

> *"If they are not in the room, I suspect question 1 cannot be answered and we will need a second meeting."*

**这句话把"带人"变成他的责任,而不是你的请求。**

**③ 三个问题按顺序,每给一个"可以是 no"的出口**

*"If the answer is no, that is fine and it settles it."*
*"A 'not on the roadmap' answer is equally useful."*

**对方说 no 的成本降到零,他才愿意说。** 而你要的本来就是一个明确答案,不是一个 yes。

**④ 提前说明"不重要"**

*"I would rather have a clear no than a fast maybe."*

**这句会决定会议的气氛。** 它会让你显得在管理预期,而不是在催进度。

---

## 会上:三个答案各怎么接

| 他说的 | 你的下一句 | 为什么 |
|---|---|---|
| **"有接口"** | *"Can you send me the documentation today, and who owns the credential?"* | **当场要文档和人名** —— 不要让他会后发 |
| **"路线图上有,某季度"** | *"Then I will design toward it and use the deterministic engine until it lands. Who tells me when it ships?"* | **接受等待,但要一个通知渠道** |
| **"不在路线图上"** | *"Understood. Then which approved endpoint should I use — and who approves access to it?"* | **立刻转到第二个问题**,不要停在失望上 |
| **"我们回去看看"** | *"What specifically would you need to know to answer it, and by when?"* | **把"看看"变成一个具体问题和日期** |

**最后一行最重要。** "回去看看"如果没有具体问题和日期,就是拖延 —— **而你可以礼貌地把它变成一个有交付物的动作。**

---

## 会前十分钟准备

**只带三样:**

1. **一页接口说明**(PDF)
2. **门户本身,能跑的那一版** —— 如果有人说"用 Workspaces 就行",现场演示提交一次,人从头到尾没离开表单
3. **一句话讲清为什么不适用 Workspace:** *"The fields have to come back inside the capture request. A workspace needs a person in front of it, and the person is the problem."*

**不要带:** 架构文档、SAQP 材料、整套幻灯片。**这个会不是评审,是定一件事。**

---

## 会后立刻做一件事

**当场记下这三条:**

```
① 有没有接口:__________  ② 若无,谁说何时:__________  ③ 该用什么端点:__________
```

**会后当天发一封总结邮件**,把这三条写回去: *"Confirming what we agreed..."*

**为什么必须当天:** 会议结论不落文字,一周后就会变成"我记得当时说的是……"。**而你已经在服务台那里吃过一次这个亏。**
