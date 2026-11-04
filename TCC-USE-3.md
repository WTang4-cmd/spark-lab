# TCC — Use 第 11、12 题

## 11. Controls to prevent inappropriate use or distribution

**不要写 N/A。** **你有一个真实存在、可以当场演示的控制。**

```
Access requires the SLB network: the application runs on an SLB-managed server and is not
published to the internet. Writing requires a signed-in SLB Entra ID account, so no content
can be created anonymously or from outside the network. Users are SLB employees and
contractors only; no customer, partner, agent or other third party has access.
```

### 措辞里的一处小心

**写的是 "no content can be created anonymously",不是 "no anonymous access"。**

**因为读是开放的:任何能连到 SLB 网络的人,不登录也能看记录。**

**写"没有匿名访问"会被一句话推翻 —— 而那句话如果站不住,整段话都会失去可信度。**

**而"匿名不能创建内容"是真的,而且同样有力。**

---

## 12. Any other pertinent use or distribution information

```
No customer data, no hydrocarbon data and no controlled technology is involved. The
application contains no cryptographic functionality: it uses platform TLS for transport and
the runtime's standard library for signing. Its only US-origin content is the publicly
available open-source Node.js runtime.

It is not distributed as software. It runs on an SLB-managed server in Azure North Europe
and is accessed over the SLB network.
```

### 为什么第二段要留

**TCC 最容易误解的地方,是把一个网页应用当成一个软件包。**

**"It is not distributed as software" 这一句把区别说清:**

```
不是"我们不打算分发"     ← 那是承诺
是"这个东西不是分发的形态"  ← 那是事实
```

**而事实比承诺好用。**

---

## 一致性检查

| 位置 | 状态 |
|---|---|
| Q7 全球 / 限定区域 | `Global` ✓ |
| 国家列表 | 如果还显示 —— **委内瑞拉要拿掉** |
| Q8 用于禁运国家 | `No` ✓ |
| Q9 被禁运国家使用 | `No` ✓ |
| Q10 转移到禁运国家 | `No` ✓ |
| DPQP Q4 个人所在国家 | **必须和这里同一份列表** |

**最后一行是唯一还没对齐的。** **如果 Q7 改成 Global 之后国家列表不再要求,那 DPQP Q4 也应该改成对应的说法 —— 否则两份表在"覆盖范围"上讲的是两件事。**
