# TCC — Use 第 6 题更正 + 第 7-14 题

## ⚠️ 更正:第 6 题应该是 `No`

**我上一条建议 `Yes`,那是错的。**

**因为答 Yes 之后,系统展开了第 7-9 题:**

```
7. 可分发组件的分发方式是什么
8. 该组件是否在软件组件清单上
9. 哪些国家分发这个组件
```

**这三个问题对 cookie 没有意义。** **cookie 没有分发方式,也不进软件组件清单。**

**所以 `Yes` 把表单带进了一个填不下去的分支。**

---

## 它和 DPQP 并不矛盾

**两道题问的不是同一件事:**

```
DPQP Q5   "收集了哪些个人信息字段"
          →  cookie 是个人信息字段,答 Yes

TCC  Q6   "有没有可分发/可下载的组件"
          →  没有,答 No
```

**cookie 由服务器设置、存在浏览器里,它不是被下载、被安装、被分发的东西。**

**"两份表要一致"这个原则没错,但一致的前提是问的是同一件事。** **这里不是。**

---

## 改回 No 之后,第 7-14 题

**如果它们消失了 —— 那就对了,不用管。**

**如果还在,按这个填:**

| 题 | 答案 |
|---|---|
| **7. 分发方式** | 有 `N/A` 选 `N/A` |
| **8. 组件在清单上** | `No distributable components are included in this application.` |
| **9. 分发的国家** | `Ireland`(如果必须填) |
| **10. 全球还是限定区域** | `Limited geography` |
| **11. 用于美国禁运国家** | `No` |
| **12. 被美国禁运国家使用** | `No` |
| **13. 转移到/设于/送往禁运国家** | `No` |
| **14. 防止受限使用的控制措施** | 见下 |

---

## 第 14 题:写真的,不要只写 N/A

**题目说 "N/A if not applicable",但这里有一个**真实存在**的控制:**

```
Access requires an SLB Entra ID account. The application is reachable only within the
SLB network and is not published to the internet. There is no anonymous access and no
external distribution. Users are SLB employees and contractors only.
```

**为什么这比 N/A 好:**

**"N/A" 是一句"我不回答"。** **上面那段是一句"这里没有风险,因为门是关着的"** ——
**而且每一句都能被验证:**

```
需要 Entra 账号      →  可以现场演示
只在 SLB 网络内      →  DNS 记录和 VM 的位置
没有匿名访问         →  /whoami 返回 actor: null
只给员工和承包商      →  角色表里就是这些人
```
